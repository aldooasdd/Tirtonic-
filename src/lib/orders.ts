import { poAktif } from "@/lib/po-produk";
import "server-only";
import { isB1G1, b1g1Free, b1g1OngkirQty } from "@/lib/b1g1";
import { prisma } from "@/lib/prisma";
import { createPayment, checkPaymentStatus, paymentLabel } from "@/lib/payment";
import { notifyN8N } from "@/lib/notify";
import { sendWa } from "@/lib/wa";
import { computeCoupon, computeMemberVoucher } from "@/lib/coupons";
import { readFirstTouch, readGa, readMeta, readSalesRef } from "@/lib/first-touch";
import { capiPurchase } from "@/lib/meta-capi";
import { trackResi } from "@/lib/tracking";
import { ongkirConfigured, getRates, type RateOption } from "@/lib/ongkir";
import { FREE_ONGKIR_MIN } from "@/lib/constants";

// Fallback kalau Binderbyte belum dikonfigurasi / tak ada tarif untuk kode pos itu.
const FLAT_OPTIONS: RateOption[] = [{ id: "flat::reguler", label: "Reguler (2-4 hari)", cost: 20000, etd: null }];

export type CartLine = { productId: string; variantId?: string | null; qty: number; gift?: boolean };
export type CheckoutInput = {
  nama: string;
  email: string;
  telepon: string;
  alamat: string;
  kota: string;
  provinsi: string;
  kodePos?: string;
  lokasiId?: string; // id lokasi Binderbyte dari pencarian kelurahan/kecamatan
  catatan?: string;
  kupon?: string;
  salesRef?: string; // kode ref sales (isian checkout; kosong → cookie tt_ref dari link ?ref=)
  pickup?: boolean; // ambil di toko → ongkir 0
  shippingCourier?: string; // id opsi ongkir (dari shippingOptions), wajib kalau kirim
  items: CartLine[];
};

// Baris keranjang final: harga satuan sudah diverifikasi dari DB, plus flag
// wasDiscounted (produk sedang diskon → tak kena kupon). wasDiscounted TIDAK
// ikut disimpan ke OrderItem — hanya dipakai untuk hitung kupon.
export type ResolvedLine = {
  productId: string; variantId: string | null; nama: string; varian: string | null;
  harga: number; qty: number; gambar: string | null; wasDiscounted: boolean;
  b1g1: boolean; // promo Buy 1 Get 1 (diskon ≥50% → harga normal, termurah tiap pasang gratis)
  gift: boolean; // bonus merchandise produk rak: harga 0
};

type ProductWithVariants = { id: string; nama: string; berat: number; harga: number; hargaDiskon: number | null; status: string; stok: number | null; gambar: string[]; variants: { id: string; warna: string; ukuran: string; harga: number; hargaDiskon: number | null; stok: number; gambar: string | null }[] };

export type CreateOrderResult =
  | { ok: true; orderId: string; invoice: string; paymentUrl: string | null }
  | { ok: false; error: string };

function genInvoice(): string {
  const d = new Date();
  const ymd = `${String(d.getFullYear()).slice(2)}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `TIRT-${ymd}-${rand}`;
}

// Diskon ≥50% → promo B1G1: harga normal (diskonnya hilang), potongan dihitung per pasang.
export const effHarga = (harga: number, hargaDiskon: number | null) =>
  hargaDiskon != null && hargaDiskon < harga && !isB1G1(harga, hargaDiskon) ? hargaDiskon : harga;

const wasDiscounted = (harga: number, hargaDiskon: number | null) => hargaDiskon != null && hargaDiskon < harga && !isB1G1(harga, hargaDiskon);

/** Potongan B1G1 dari baris final. */
export const b1g1Of = (lines: ResolvedLine[]) =>
  b1g1Free(lines.map((l) => ({ key: `${l.productId}::${l.variantId ?? ""}`, harga: l.harga, qty: l.qty, b1g1: l.b1g1 })));
/** Baris yang boleh kena kupon/voucher (B1G1 tidak bisa digabung). */
export const couponLines = (lines: ResolvedLine[]) =>
  lines.filter((l) => !l.b1g1 && !l.gift).map((l) => ({ productId: l.productId, harga: l.harga, qty: l.qty, wasDiscounted: l.wasDiscounted }));

/** Verifikasi tiap item keranjang dari DB → baris final (harga, varian, stok).
 *  Dipakai createOrder dan preview kupon di checkout. */
export async function resolveLines(items: CartLine[]): Promise<{ ok: true; lines: ResolvedLine[] } | { ok: false; error: string }> {
  if (!items?.length) return { ok: false, error: "Keranjang kosong." };

  const products = (await prisma.product.findMany({
    where: { id: { in: items.map((i) => i.productId) } },
    include: { variants: true, preorder: { select: { isActive: true, variants: { select: { stok: true } } } } },
  })) as unknown as (ProductWithVariants & { preorder: { isActive: boolean; variants: { stok: number }[] } | null })[];

  const lines: ResolvedLine[] = [];
  for (const it of items) {
    const qty = Math.max(1, Math.floor(it.qty || 1));
    const p = products.find((x) => x.id === it.productId);
    if (!p) return { ok: false, error: "Ada produk yang sudah tidak tersedia." };
    if (poAktif(p.preorder)) return { ok: false, error: `${p.nama} sedang Pre-Order — pesan lewat halaman pre-order.` };

    if (p.variants.length > 0) {
      if (!it.variantId) return { ok: false, error: `Pilih varian untuk ${p.nama}.` };
      const v = p.variants.find((x) => x.id === it.variantId);
      if (!v) return { ok: false, error: `Varian ${p.nama} tidak ditemukan.` };
      if (v.stok < qty) return { ok: false, error: `Stok ${p.nama} (${v.warna}${v.ukuran ? " / " + v.ukuran : ""}) tinggal ${v.stok}.` };
      lines.push({
        productId: p.id, variantId: v.id, nama: p.nama,
        varian: `${v.warna}${v.ukuran ? " / " + v.ukuran : ""}`,
        harga: effHarga(v.harga, v.hargaDiskon), qty,
        gambar: v.gambar ?? p.gambar[0] ?? null,
        wasDiscounted: wasDiscounted(v.harga, v.hargaDiskon),
        b1g1: isB1G1(v.harga, v.hargaDiskon),
        gift: !!it.gift,
      });
    } else {
      if (p.status === "SOLD" || (p.stok != null && p.stok <= 0)) return { ok: false, error: `${p.nama} sedang habis.` };
      if (p.stok != null && p.stok < qty) return { ok: false, error: `Stok ${p.nama} tinggal ${p.stok}.` };
      lines.push({
        productId: p.id, variantId: null, nama: p.nama, varian: null,
        harga: effHarga(p.harga, p.hargaDiskon), qty,
        gambar: p.gambar[0] ?? null,
        wasDiscounted: wasDiscounted(p.harga, p.hargaDiskon),
        b1g1: isB1G1(p.harga, p.hargaDiskon),
        gift: !!it.gift,
      });
    }
  }

  // Bonus merchandise: hanya barang yang didaftarkan di dashboard, maksimal 1 per unit produk rak yang dibeli.
  const gifts = lines.filter((l) => l.gift);
  if (gifts.length) {
    const [boleh, rak] = await Promise.all([
      prisma.merchandise.findMany({ where: { productId: { in: gifts.map((l) => l.productId) } }, select: { productId: true } }),
      prisma.racketRail.findMany({ where: { productId: { in: lines.filter((l) => !l.gift).map((l) => l.productId) } }, select: { productId: true } }),
    ]);
    for (const g of gifts)
      if (!boleh.some((b) => b.productId === g.productId)) return { ok: false, error: `Bonus ${g.nama} sudah tidak tersedia. Hapus dari keranjang dulu.` };
    const berhak = lines.reduce((n, l) => n + (!l.gift && rak.some((r) => r.productId === l.productId) ? l.qty : 0), 0);
    if (gifts.reduce((n, g) => n + g.qty, 0) > berhak) return { ok: false, error: "Bonus merchandise melebihi jumlah produk yang mendapat bonus. Hapus bonusnya dari keranjang dulu." };
    // barang yang sama dibeli sekaligus jadi bonus → stoknya dijumlah
    for (const g of gifts) {
      const p = products.find((x) => x.id === g.productId)!;
      const stok = g.variantId ? p.variants.find((v) => v.id === g.variantId)!.stok : p.stok;
      const perlu = lines.reduce((n, l) => n + (l.productId === g.productId && l.variantId === g.variantId ? l.qty : 0), 0);
      if (stok != null && stok < perlu) return { ok: false, error: `Stok bonus ${g.nama} tidak cukup. Hapus dari keranjang dulu.` };
      g.harga = 0; g.wasDiscounted = false; g.b1g1 = false; g.nama = `[BONUS] ${g.nama}`;
    }
  }
  return { ok: true, lines };
}

/** Opsi ongkir ke kode pos tujuan: Binderbyte (berat dari produk), fallback flat. */
export async function shippingOptions(dest: string, lines: ResolvedLine[]): Promise<RateOption[]> {
  if (ongkirConfigured) {
    const products = await prisma.product.findMany({ where: { id: { in: lines.map((l) => l.productId) } }, select: { id: true, berat: true } });
    const opts = await getRates(dest, lines.map((l) => ({
      quantity: l.qty,
      weight: products.find((p) => p.id === l.productId)?.berat || 500,
    })));
    if (opts.length) return opts.sort((a, b) => a.cost - b.cost);
  }
  return FLAT_OPTIONS;
}

/** Buat order dari keranjang. Harga/varian/stok SELALU diverifikasi ulang dari DB
 *  (harga dari client tidak dipercaya). Stok dipotong nanti saat LUNAS, bukan di sini. */
export async function createOrder(input: CheckoutInput): Promise<CreateOrderResult> {
  const nama = input.nama?.trim();
  const email = input.email?.trim();
  const telepon = input.telepon?.trim();
  const alamat = input.alamat?.trim();
  const kota = input.kota?.trim();
  const provinsi = input.provinsi?.trim();
  if (!nama || !telepon || !alamat || !kota || !provinsi)
    return { ok: false, error: "Lengkapi data pengiriman dulu." };
  if (email && !/^\S+@\S+\.\S+$/.test(email)) return { ok: false, error: "Email tidak valid." };

  const resolved = await resolveLines(input.items);
  if (!resolved.ok) return { ok: false, error: resolved.error };
  const lines = resolved.lines;

  const subtotal = lines.reduce((s, l) => s + l.harga * l.qty, 0);

  // Kupon (kalau ada): divalidasi ulang di server — kode dari client tak dipercaya.
  // Buy 1 Get 1 dulu (termurah tiap pasang gratis); kupon & voucher hanya untuk barang non-B1G1.
  const b1 = b1g1Of(lines).total;
  let diskon = b1;
  let kupon: string | null = b1 ? "B1G1" : null;
  const cl = couponLines(lines);
  if (input.kupon?.trim()) {
    const cr = await computeCoupon(input.kupon, cl);
    if (!cr.ok) return { ok: false, error: cr.error };
    diskon += cr.diskon;
    kupon = kupon ? `${kupon} + ${cr.code}` : cr.code;
  }
  // Voucher demo milik nomor HP pembeli → otomatis, bisa digabung dengan kupon. Total potongan ≤ subtotal.
  const voucher = await computeMemberVoucher(telepon, cl);
  if (voucher) {
    diskon = Math.min(subtotal, diskon + voucher.diskon);
    kupon = kupon ? `${kupon} + ${voucher.code}` : voucher.code;
  }

  // Ongkir dihitung ULANG di server (biaya dari client tak dipercaya).
  let ongkir = 0;
  let kurir = "Ambil di toko";
  if (!input.pickup) {
    const kodePos = (input.kodePos || "").replace(/\D/g, "");
    const dest = kodePos.length === 5 ? kodePos : input.lokasiId?.trim() || kodePos; // sama dengan checkout
    if (!input.lokasiId && kodePos.length !== 5) return { ok: false, error: "Pilih kelurahan / kecamatan tujuan dulu." };
    const ship = (await shippingOptions(dest, lines)).find((o) => o.id === input.shippingCourier);
    if (!ship) return { ok: false, error: "Pilih lokasi tujuan & kurir dulu." };
    // B1G1: tanpa gratis ongkir; ongkir × jumlah unit B1G1 hanya untuk tarif flat (tarif kurir sudah per total berat).
    const mult = ship.id.startsWith("flat::") ? b1g1OngkirQty(lines) : 1;
    const free = !lines.some((l) => l.b1g1) && subtotal - diskon >= FREE_ONGKIR_MIN;
    ongkir = free ? 0 : ship.cost * mult;
    kurir = free ? `${ship.label} (Gratis Ongkir)` : ship.label;
  }
  const total = Math.max(0, subtotal - diskon + ongkir);

  const order = await prisma.order.create({
    data: {
      invoice: genInvoice(),
      nama,
      email: email || "",
      telepon,
      alamat,
      kota,
      provinsi,
      kodePos: input.kodePos?.trim() || null,
      catatan: input.catatan?.trim() || null,
      kurir,
      ongkir,
      subtotal,
      diskon,
      kupon,
      voucherId: voucher?.id ?? null,
      ...(() => { const ft = readFirstTouch(); return { landingPage: ft.page, landingSource: ft.source }; })(),
      ...readGa(),
      metaAtribusi: { ...readMeta(), salesRef: readSalesRef(input.salesRef) },
      total,
      items: { create: lines.map(({ wasDiscounted: _w, b1g1: _b, gift: _g, ...l }) => l) }, // flag hitung saja, bukan kolom OrderItem
    },
  });

  // Kalau DOKU sudah dikonfigurasi → dapatkan URL halaman bayar. Kalau belum → null
  // (order tetap PENDING, bisa dikonfirmasi manual oleh admin).
  const paymentUrl = await createPayment({
    id: order.id,
    invoice: order.invoice,
    total: order.total,
    nama: order.nama,
    email: order.email,
    telepon: order.telepon,
  });
  // Simpan link bayar (paymentRef diganti referensi transaksi saat lunas) → tombol "Bayar" di halaman pesanan.
  if (paymentUrl) await prisma.order.update({ where: { id: order.id }, data: { paymentRef: paymentUrl } }).catch((e) => console.error("simpan link bayar gagal:", e));

  return { ok: true, orderId: order.id, invoice: order.invoice, paymentUrl };
}

/** Link bayar pesanan PENDING yang masih dalam waktu bayar: pakai link tersimpan, atau buat baru. null = tak bisa dibayar. */
export async function paymentLinkFor(orderId: string): Promise<string | null> {
  const o = await prisma.order.findUnique({ where: { id: orderId } });
  if (!o || o.status !== "PENDING") return null;
  const left = Math.floor((o.createdAt.getTime() + PAY_WINDOW_MIN * 60_000 - Date.now()) / 60_000);
  if (left < 1) return null;
  if (o.paymentRef?.startsWith("https://")) return o.paymentRef;
  const url = await createPayment({ id: o.id, invoice: o.invoice, total: o.total, nama: o.nama, email: o.email, telepon: o.telepon, dueMinutes: left });
  if (url) await prisma.order.updateMany({ where: { id: o.id, status: "PENDING" }, data: { paymentRef: url } });
  return url;
}

/** Transisi ke LUNAS: potong stok varian + kirim event ke n8n. Idempoten (aman
 *  dipanggil berulang oleh webhook DOKU). */
export async function markOrderPaid(orderId: string, info?: { metodeBayar?: string; paymentRef?: string }): Promise<boolean> {
  const order = await prisma.order.findUnique({ where: { id: orderId }, include: { items: true } });
  if (!order) return false;
  // Batal karena kadaluarsa tapi ternyata lunas (notif DOKU telat) → tetap diproses jadi PAID.
  const expiredUnpaid = order.status === "CANCELLED" && !order.paidAt;
  if (order.status !== "PENDING" && !expiredUnpaid) return true; // sudah diproses, jangan dobel
  // Pesanan chat: stok sudah dicadangkan saat link dibuat, WA ke pelanggan dikirim Tirtonichub lewat Inbox.
  const chat = order.sumber === "CHAT";

  await prisma.$transaction([
    prisma.order.update({
      where: { id: orderId },
      data: { status: "PAID", paidAt: new Date(), metodeBayar: info?.metodeBayar ?? order.metodeBayar, paymentRef: info?.paymentRef ?? order.paymentRef },
    }),
    ...(order.voucherId ? [prisma.memberVoucher.updateMany({ where: { id: order.voucherId, status: "active" }, data: { status: "used", usedAt: new Date() } })] : []),
    // ponytail: potong stok — varian pakai stok per-varian, non-varian pakai Product.stok.
    // Produk non-varian tanpa batas stok (stok null) → decrement null tetap null, aman.
    // Race antar-pesanan bisa bikin minus — tambah lock/stok reservasi kalau volume tinggi.
    ...order.items
      .filter((i) => i.variantId && !chat)
      .map((i) => prisma.productVariant.update({ where: { id: i.variantId! }, data: { stok: { decrement: i.qty } } })),
    ...order.items
      .filter((i) => !i.variantId && i.productId && !chat)
      .map((i) => prisma.product.update({ where: { id: i.productId! }, data: { stok: { decrement: i.qty } } })),
  ]);

  const fresh = await prisma.order.findUnique({ where: { id: orderId }, include: { items: true } });
  if (fresh && !chat) await notifyN8N("paid", fresh);
  if (fresh && !chat) await capiPurchase(fresh); // pesanan chat: Purchase dikirim Tirtonichub (atribusi iklan WA)
  // Pesanan berisi Buy 1 Get 1 → WA konfirmasi tambahan soal kondisi stok akhir.
  if (fresh && /\bB1G1\b/.test(fresh.kupon ?? "")) {
    await sendWa(
      fresh.telepon,
      `Terima kasih atas pesanan Anda (${fresh.invoice}). Sebagai pengingat, produk Buy 1 Get 1 merupakan stok akhir dengan kemungkinan ketidaksempurnaan kosmetik (seperti yellowing) yang tidak memengaruhi fungsi, dan tidak dapat ditukar atau dikembalikan.`,
    );
  }

  // Ambil di toko → tidak ada pengiriman, langsung DELIVERED (tanpa klik admin).
  // Pesanan chat tetap PAID (= siap diambil) sampai kasir klik Serahkan di POS Tirtonichub.
  if (/^AMBIL DI TOKO/i.test(order.alamat) && !chat) {
    await prisma.order.update({ where: { id: orderId }, data: { status: "DELIVERED", deliveredAt: new Date() } });
  }
  return true;
}

/** Isi nomor resi → status DIKIRIM → kirim event ke n8n (WA resi ke customer). */
export async function markOrderShipped(orderId: string, resi: string, kurir?: string): Promise<boolean> {
  const r = resi.trim();
  if (!r) return false;
  const order = await prisma.order.update({
    where: { id: orderId },
    data: { status: "SHIPPED", resi: r, shippedAt: new Date(), ...(kurir ? { kurir } : {}) },
    include: { items: true },
  });
  if (order.sumber !== "CHAT") await notifyN8N("shipped", order); // chat: WA resi dari Tirtonichub (Inbox)
  return true;
}

// Jendela bayar pesanan PENDING. Countdown ke customer = PAY_WINDOW_MIN.
// Hapus baru dilakukan setelah +GRACE_MIN, memberi waktu webhook DOKU yang telat
// (bayar di menit terakhir) supaya pembayaran tak hilang karena order keburu terhapus.
export const PAY_WINDOW_MIN = 60;
const GRACE_MIN = 10;

/** Hapus PENDING yang lewat jendela bayar + grace. Dipanggil lazy saat halaman
 *  pesanan dibaca (tanpa cron). PENDING tak pernah potong stok, jadi aman dihapus. */
export async function expirePendingOrders(): Promise<void> {
  const cutoff = new Date(Date.now() - (PAY_WINDOW_MIN + GRACE_MIN) * 60_000);
  // JANGAN dihapus: notif lunas DOKU bisa telat/diulang — kalau dihapus, pesanan lunas hilang.
  // Cek status ke DOKU dulu: lunas → PAID, selain itu → CANCELLED (tetap tercatat di tab Batal).
  try {
    // Pesanan chat (transfer, 24 jam) diurus tickChat — bukan DOKU.
    const expired = await prisma.order.findMany({ where: { status: "PENDING", sumber: "WEB", createdAt: { lt: cutoff } }, select: { id: true, invoice: true } });
    for (const o of expired) {
      const st = await checkPaymentStatus(o.invoice);
      if (st === "SUCCESS" || st === "PAID") await markOrderPaid(o.id, { metodeBayar: paymentLabel() });
      else if (st === null) continue; // cek ke gerbang gagal → jangan batalkan, coba lagi nanti
      else await prisma.order.update({ where: { id: o.id }, data: { status: "CANCELLED" } });
    }
  } catch {
    /* jangan gagalkan render halaman kalau cleanup error */
  }
}

/** Tandai pesanan sudah diterima customer → status DELIVERED (boleh dinilai). */
/** Cron: cek resi order SHIPPED (≤14 hari) → auto DELIVERED kalau lacakan sudah terkirim.
 *  Hemat kredit Binderbyte: cuma order SHIPPED, dibatasi. */
export async function autoDeliverShipped(): Promise<number> {
  const since = new Date(Date.now() - 14 * 86_400_000);
  const orders = await prisma.order.findMany({
    where: { status: "SHIPPED", resi: { not: null }, shippedAt: { gt: since } },
    select: { id: true, kurir: true, resi: true }, take: 200,
  });
  let n = 0;
  for (const o of orders) {
    const r = await trackResi(o.kurir, o.resi!);
    if (r && /deliver|terkirim|diterima|selesai/i.test(r.status)) {
      if (await markOrderDelivered(o.id)) n++;
    }
  }
  return n;
}

export async function markOrderDelivered(orderId: string): Promise<boolean> {
  const order = await prisma.order.findUnique({ where: { id: orderId }, select: { status: true } });
  if (!order || (order.status !== "SHIPPED" && order.status !== "PAID")) return false; // dari SHIPPED (kirim) / PAID (ambil di toko)
  await prisma.order.update({ where: { id: orderId }, data: { status: "DELIVERED", deliveredAt: new Date() } });
  return true;
}

export async function cancelOrder(orderId: string): Promise<boolean> {
  const order = await prisma.order.findUnique({ where: { id: orderId } });
  if (!order || order.status === "SHIPPED") return false;
  if (order.sumber === "CHAT" && order.status === "PENDING") {
    const { batalChat } = await import("@/lib/chat-order"); // stok cadangan dikembalikan
    await batalChat(orderId);
    return true;
  }
  await prisma.order.update({ where: { id: orderId }, data: { status: "CANCELLED" } });
  return true;
}
