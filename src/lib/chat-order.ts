import "server-only";
import { randomBytes } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { resolveLines, shippingOptions, markOrderPaid, type CartLine } from "@/lib/orders";
import { FREE_ONGKIR_MIN } from "@/lib/constants";
import { uploadPrivat, urlPrivat } from "@/lib/storage";
import { CHAT_BERLAKU_JAM, cocokMutasi, hitungTotal, jatuhTempo, kodeLink, pilihKodeUnik } from "@/lib/chat-order-logic";

// Pesanan dari chat (Inbox Tirtonichub): pakai mesin order web yang sama (Order/OrderItem, riwayat, poin, refund).
// Beda dengan checkout web: stok dicadangkan saat link dibuat (bukan saat lunas), bayar transfer + kode unik,
// dilunasi oleh Finance (Cek Transfer di Tirtonichub) atau webhook mutasi rekening.

const SITE = (process.env.NEXT_PUBLIC_SITE_URL || "https://tirtonic.com").replace(/\/$/, "");
export const linkPesanan = (kode: string) => `${SITE}/o/${kode}`;

type Gagal = { ok: false; error: string };

function genInvoice(): string {
  const d = new Date(Date.now() + 7 * 3_600_000);
  const ymd = `${String(d.getUTCFullYear()).slice(2)}${String(d.getUTCMonth() + 1).padStart(2, "0")}${String(d.getUTCDate()).padStart(2, "0")}`;
  return `TIRT-${ymd}-${Math.floor(1000 + Math.random() * 9000)}`;
}

/** Cadangkan stok (kurangi) — gagal kalau stok kurang. Dipanggil di dalam transaksi. */
async function cadangkan(tx: typeof prisma, items: { productId: string | null; variantId: string | null; qty: number }[], arah: 1 | -1) {
  for (const i of items) {
    if (i.variantId) {
      if (arah === -1) {
        const r = await tx.productVariant.updateMany({ where: { id: i.variantId, stok: { gte: i.qty } }, data: { stok: { decrement: i.qty } } });
        if (!r.count) throw new Error("STOK");
      } else await tx.productVariant.update({ where: { id: i.variantId }, data: { stok: { increment: i.qty } } });
    } else if (i.productId) {
      // stok null = tak terbatas → tidak dicadangkan
      if (arah === -1) {
        const r = await tx.product.updateMany({ where: { id: i.productId, OR: [{ stok: null }, { stok: { gte: i.qty } }] }, data: { stok: { decrement: i.qty } } });
        if (!r.count) throw new Error("STOK");
      } else await tx.product.updateMany({ where: { id: i.productId, stok: { not: null } }, data: { stok: { increment: i.qty } } });
    }
  }
}

/** Dari Inbox Tirtonichub: buat draf pesanan (harga dari DB, tanpa diskon), cadangkan stok 24 jam. */
export async function buatChatOrder(input: {
  nama: string; telepon: string; hubThread?: string | null; catatan?: string | null;
  items: (CartLine & { catatanSenar?: string | null })[];
}): Promise<{ ok: true; kode: string; invoice: string; url: string; subtotal: number } | Gagal> {
  const nama = input.nama?.trim();
  const telepon = input.telepon?.replace(/[^\d+]/g, "") ?? "";
  if (!nama || telepon.length < 8) return { ok: false, error: "Nama & nomor HP pelanggan wajib." };
  const r = await resolveLines(input.items.map(({ productId, variantId, qty }) => ({ productId, variantId, qty })));
  if (!r.ok) return r;
  // ponytail: B1G1 & bonus tidak dihitung di pesanan chat (harga satuan apa adanya, tanpa diskon admin).
  const lines = r.lines;
  const subtotal = lines.reduce((s, l) => s + l.harga * l.qty, 0);
  const senar = input.items.map((i, n) => (i.catatanSenar?.trim() ? `${lines[n]?.nama}: ${i.catatanSenar.trim()}` : "")).filter(Boolean);
  const catatan = [input.catatan?.trim(), senar.length ? `Pasang senar — ${senar.join("; ")}` : ""].filter(Boolean).join("\n") || null;
  const kode = kodeLink(randomBytes(8));
  try {
    const o = await prisma.$transaction(async (tx) => {
      await cadangkan(tx as typeof prisma, lines, -1);
      return tx.order.create({
        data: {
          invoice: genInvoice(), kode, sumber: "CHAT", nama, email: "", telepon, alamat: "", kota: "", provinsi: "",
          catatan, kurir: "", ongkir: 0, subtotal, total: subtotal, hubThread: input.hubThread ?? null,
          expiresAt: new Date(Date.now() + CHAT_BERLAKU_JAM * 3_600_000),
          items: { create: lines.map((l) => ({ productId: l.productId, variantId: l.variantId, nama: l.nama, varian: l.varian, harga: l.harga, qty: l.qty, gambar: l.gambar })) },
        },
      });
    });
    return { ok: true, kode, invoice: o.invoice, url: linkPesanan(kode), subtotal };
  } catch (e) {
    if (e instanceof Error && e.message === "STOK") return { ok: false, error: "Stok tidak cukup untuk salah satu barang." };
    throw e;
  }
}

export const ambilChat = (kode: string) =>
  prisma.order.findFirst({ where: { kode, sumber: "CHAT" }, include: { items: true } });

const menungguBayar = (o: { status: string; expiresAt: Date | null }) => o.status === "PENDING" && !!o.expiresAt && o.expiresAt > new Date();

/** Pelanggan isi penerima + pengiriman di /o/{kode} → ongkir dihitung ulang di server, kode unik dipilih. */
export async function isiPengiriman(kode: string, d: {
  nama: string; telepon: string; alamat: string; kota: string; provinsi: string; kodePos: string; lokasiId?: string;
  pickup?: string | null; kurirId?: string | null;
}): Promise<{ ok: true } | Gagal> {
  const o = await ambilChat(kode);
  if (!o || !menungguBayar(o)) return { ok: false, error: "Pesanan tidak bisa diubah (sudah dibayar / kedaluwarsa)." };
  const nama = d.nama?.trim(), telepon = d.telepon?.trim();
  if (!nama || !telepon) return { ok: false, error: "Nama & nomor HP wajib." };
  let ongkirKotor = 0, kurir = "", alamat = "", kota = "", provinsi = "", kodePos: string | null = null;
  if (d.pickup) {
    if (!["Jogja", "Solo", "Semarang"].includes(d.pickup)) return { ok: false, error: "Pilih cabang." };
    alamat = `AMBIL DI TOKO - Cabang ${d.pickup}`; kota = d.pickup; provinsi = "-"; kurir = "Ambil di toko";
  } else {
    alamat = d.alamat?.trim(); kota = d.kota?.trim(); provinsi = d.provinsi?.trim();
    kodePos = (d.kodePos || "").replace(/\D/g, "");
    if (!alamat || !kota || !provinsi) return { ok: false, error: "Lengkapi alamat." };
    if (kodePos.length !== 5) return { ok: false, error: "Kode pos 5 angka wajib (untuk kurir)." };
    const lines = o.items.map((i) => ({ productId: i.productId!, variantId: i.variantId, qty: i.qty, nama: i.nama, varian: i.varian, harga: i.harga, gambar: i.gambar, wasDiscounted: false, b1g1: false, gift: false }));
    const ship = (await shippingOptions(d.lokasiId?.trim() || kodePos, lines)).find((x) => x.id === d.kurirId);
    if (!ship) return { ok: false, error: "Pilih kurir dulu." };
    ongkirKotor = ship.cost; kurir = ship.label;
  }
  const dipakai = new Set(
    (await prisma.order.findMany({ where: { sumber: "CHAT", status: "PENDING", kodeUnik: { gt: 0 }, NOT: { id: o.id } }, select: { kodeUnik: true } })).map((x) => x.kodeUnik),
  );
  const kodeUnik = o.kodeUnik || pilihKodeUnik(dipakai) || 0;
  const t = hitungTotal(o.subtotal, ongkirKotor, kodeUnik, FREE_ONGKIR_MIN);
  await prisma.order.update({
    where: { id: o.id },
    data: { nama, telepon, alamat, kota, provinsi, kodePos, kurir: t.gratis ? `${kurir} (Gratis Ongkir)` : kurir, ongkir: t.ongkir, kodeUnik, total: t.total },
  });
  return { ok: true };
}

/** Pelanggan unggah bukti transfer (opsional) → antrean Cek Transfer. */
export async function unggahBukti(kode: string, file: File): Promise<{ ok: true } | Gagal> {
  const o = await ambilChat(kode);
  if (!o || !menungguBayar(o) || !o.kurir) return { ok: false, error: "Isi pengiriman dulu / pesanan sudah tidak menunggu bayar." };
  if (!/^image\/|^application\/pdf$/.test(file.type)) return { ok: false, error: "Bukti harus foto/screenshot atau PDF." };
  if (file.size > 4 * 1024 * 1024) return { ok: false, error: "Bukti maksimal 4 MB." };
  const path = await uploadPrivat(file, "bukti-transfer");
  await prisma.order.update({ where: { id: o.id }, data: { buktiKey: path, statusCek: "PERLU_CEK", catatanCek: null } });
  return { ok: true };
}

/** Finance (Tirtonichub) setujui transfer → LUNAS (stok sudah dicadangkan, tak dipotong lagi). */
export async function setujuiTransfer(kode: string, metode?: string): Promise<{ ok: true } | Gagal> {
  const o = await ambilChat(kode);
  if (!o) return { ok: false, error: "Pesanan tidak ditemukan." };
  if (o.status !== "PENDING") return o.paidAt ? { ok: true } : { ok: false, error: "Pesanan sudah dibatalkan / kedaluwarsa." };
  if (!o.kurir) return { ok: false, error: "Pelanggan belum isi pengiriman." };
  await prisma.order.update({ where: { id: o.id }, data: { statusCek: null } });
  await markOrderPaid(o.id, { metodeBayar: metode?.trim() || "Transfer bank" });
  return { ok: true };
}

export async function tolakTransfer(kode: string, alasan: string): Promise<{ ok: true } | Gagal> {
  const o = await ambilChat(kode);
  if (!o || o.status !== "PENDING") return { ok: false, error: "Pesanan tidak menunggu bayar." };
  await prisma.order.update({ where: { id: o.id }, data: { statusCek: "DITOLAK", catatanCek: alasan.trim().slice(0, 300) || "Transfer tidak ditemukan." } });
  return { ok: true };
}

/** Batalkan pesanan chat yang lewat 24 jam: CANCELLED + stok kembali. Idempoten. */
async function kedaluwarsakan(id: string) {
  await prisma.$transaction(async (tx) => {
    const r = await tx.order.updateMany({ where: { id, status: "PENDING", sumber: "CHAT" }, data: { status: "CANCELLED", statusCek: null } });
    if (!r.count) return;
    const items = await tx.orderItem.findMany({ where: { orderId: id }, select: { productId: true, variantId: true, qty: true } });
    await cadangkan(tx as typeof prisma, items, 1);
  });
}

export const batalChat = kedaluwarsakan;

/** Dipanggil Tirtonichub tiap beberapa menit: kedaluwarsakan yang lewat 24 jam, kembalikan status semua pesanan chat aktif
 *  (Hub yang menentukan pesan otomatis apa yang perlu dikirim & menyimpan penandanya). */
export async function tickChat(now = new Date()) {
  const aktif = await prisma.order.findMany({
    where: { sumber: "CHAT", OR: [{ status: "PENDING" }, { updatedAt: { gte: new Date(now.getTime() - 10 * 86_400_000) } }] },
    orderBy: { createdAt: "desc" },
    take: 500,
  });
  for (const o of aktif) if (o.status === "PENDING" && jatuhTempo(o.createdAt, now).includes("kedaluwarsa")) { await kedaluwarsakan(o.id); o.status = "CANCELLED"; }
  return Promise.all(aktif.map(async (o) => ({
    kode: o.kode, invoice: o.invoice, status: o.status, statusCek: o.statusCek, catatanCek: o.catatanCek,
    nama: o.nama, telepon: o.telepon, hubThread: o.hubThread, alamat: o.alamat, kurir: o.kurir, resi: o.resi,
    subtotal: o.subtotal, ongkir: o.ongkir, kodeUnik: o.kodeUnik, total: o.total,
    createdAt: o.createdAt, expiresAt: o.expiresAt, paidAt: o.paidAt, shippedAt: o.shippedAt, deliveredAt: o.deliveredAt,
    ingat: o.status === "PENDING" ? jatuhTempo(o.createdAt, now) : [],
    bukti: o.buktiKey && o.status === "PENDING" ? await urlPrivat(o.buktiKey, 3600) : null,
    url: o.kode ? linkPesanan(o.kode) : null,
  })));
}

/** Webhook mutasi rekening (Moota-ready). Nominal persis ke 1 pesanan → LUNAS; ambigu → PERLU_CEK. Idempoten via mutasiId. */
export async function terimaMutasi(list: { id: string; nominal: number; bank?: string }[]): Promise<{ lunas: number; cek: number }> {
  let lunas = 0, cek = 0;
  for (const m of list) {
    if (!m.id || !(m.nominal > 0)) continue;
    if (await prisma.order.findUnique({ where: { mutasiId: m.id }, select: { id: true } })) continue; // sudah diproses
    const tunggu = await prisma.order.findMany({ where: { sumber: "CHAT", status: "PENDING", kurir: { not: "" } }, select: { id: true, total: true } });
    const { cocok, kandidat } = cocokMutasi(m.nominal, tunggu);
    if (cocok) {
      await prisma.order.update({ where: { id: cocok.id }, data: { mutasiId: m.id, statusCek: null } });
      await markOrderPaid(cocok.id, { metodeBayar: `Transfer ${m.bank ?? "bank"}`, paymentRef: m.id });
      lunas++;
    } else if (kandidat.length) {
      await prisma.order.updateMany({ where: { id: { in: kandidat.map((k) => k.id) } }, data: { statusCek: "PERLU_CEK" } });
      cek++;
    }
  }
  return { lunas, cek };
}
