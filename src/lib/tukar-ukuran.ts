import "server-only";
import { prisma } from "@/lib/prisma";
import { effHarga, resolveLines } from "@/lib/orders";
import { createPayment, checkPaymentStatus } from "@/lib/payment";
import { normalizePhone } from "@/lib/string-finder/phone";
import { sendWa } from "@/lib/wa";
import { rupiah } from "@/lib/format";
import { AKTIF, TUKAR_HARI, hitungSelisih, masihBoleh } from "@/lib/tukar-hitung";

const ADMIN_WA = "6285163215511"; // sama dgn lib/format.ts & settle-payment

type Cek = { ok: true; order: NonNullable<Awaited<ReturnType<typeof ambilOrder>>>; item: { id: string; productId: string | null; variantId: string | null; nama: string; varian: string | null; harga: number; gambar: string | null }; kategori: string } | { ok: false; error: string };

const ambilOrder = (orderId: string) => prisma.order.findUnique({ where: { id: orderId }, include: { items: true, tukar: true } });

/** Verifikasi publik (tanpa login, sama dgn penilaian): order milik nomor itu, Diterima ≤3 hari, item belum ditukar. */
async function cek(orderId: string, itemId: string, phoneRaw: string): Promise<Cek> {
  const phone = normalizePhone(phoneRaw);
  const order = await ambilOrder(orderId);
  if (!order || !phone || normalizePhone(order.telepon) !== phone) return { ok: false, error: "Pesanan tidak ditemukan untuk nomor ini." };
  if (!masihBoleh(order)) return { ok: false, error: `Tukar hanya bisa ≤${TUKAR_HARI} hari setelah pesanan diterima.` };
  const item = order.items.find((i) => i.id === itemId);
  if (!item?.productId) return { ok: false, error: "Produk ini tidak bisa ditukar." };
  if (order.tukar.some((t) => t.orderItemId === itemId && AKTIF.includes(t.status))) return { ok: false, error: "Produk ini sudah diajukan tukar." };
  const p = await prisma.product.findUnique({ where: { id: item.productId }, select: { kategori: true } });
  if (!p) return { ok: false, error: "Produk asal sudah tidak ada, hubungi admin." };
  return { ok: true, order, item, kategori: p.kategori };
}

export type Opsi = { id: string; nama: string; gambar: string | null; varian: { id: string | null; label: string; harga: number; stok: number | null }[] };

/** Produk sekategori yang ready (varian berstok). */
export async function opsiTukar(orderId: string, itemId: string, phone: string): Promise<{ ok: true; lamaHarga: number; kategori: string; opsi: Opsi[] } | { ok: false; error: string }> {
  const c = await cek(orderId, itemId, phone);
  if (!c.ok) return c;
  const ps = await prisma.product.findMany({
    where: { kategori: c.kategori, status: "READY" },
    include: { variants: { where: { stok: { gt: 0 } }, orderBy: { urutan: "asc" } } },
    orderBy: { nama: "asc" },
  });
  const opsi = ps
    .map((p) => ({
      id: p.id,
      nama: p.nama,
      gambar: p.gambar[0] ?? null,
      varian: p.variants.length
        ? p.variants.filter((v) => v.id !== c.item.variantId).map((v) => ({ id: v.id, label: `${v.warna}${v.ukuran ? " / " + v.ukuran : ""}`, harga: effHarga(v.harga, v.hargaDiskon), stok: v.stok }))
        : p.id !== c.item.productId && (p.stok == null || p.stok > 0)
          ? [{ id: null, label: "", harga: effHarga(p.harga, p.hargaDiskon), stok: p.stok }]
          : [],
    }))
    .filter((p) => p.varian.length);
  return { ok: true, lamaHarga: c.item.harga, kategori: c.kategori, opsi };
}

/** Ajukan tukar. Selisih > 0 → buat pembayaran, kembalikan URL bayar. */
export async function ajukanTukar(input: { orderId: string; itemId: string; phone: string; productId: string; variantId: string | null; alasan?: string }): Promise<{ ok: true; paymentUrl: string | null } | { ok: false; error: string }> {
  const c = await cek(input.orderId, input.itemId, input.phone);
  if (!c.ok) return c;
  const p = await prisma.product.findUnique({ where: { id: input.productId }, select: { kategori: true } });
  if (p?.kategori !== c.kategori) return { ok: false, error: `Barang pengganti harus kategori ${c.kategori}.` };
  if (input.productId === c.item.productId && (input.variantId ?? null) === (c.item.variantId ?? null)) return { ok: false, error: "Pilih ukuran/produk yang berbeda." };
  const r = await resolveLines([{ productId: input.productId, variantId: input.variantId, qty: 1 }]);
  if (!r.ok) return { ok: false, error: r.error };
  const baru = r.lines[0];
  const { selisih, hangus } = hitungSelisih(c.item.harga, baru.harga);
  const o = c.order;
  const t = await prisma.tukarUkuran.create({
    data: {
      orderId: o.id, orderItemId: c.item.id,
      lamaNama: c.item.nama, lamaVarian: c.item.varian, lamaHarga: c.item.harga, lamaGambar: c.item.gambar,
      productId: baru.productId, variantId: baru.variantId, baruNama: baru.nama, baruVarian: baru.varian, baruHarga: baru.harga, baruGambar: baru.gambar,
      selisih, hangus, alasan: input.alasan?.trim().slice(0, 300) || null,
      status: selisih > 0 ? "BAYAR" : "DIAJUKAN",
      invoice: selisih > 0 ? `TKR-${o.invoice.replace(/^TIRT-/, "")}-${Math.floor(100 + Math.random() * 900)}` : null,
    },
  });
  if (selisih > 0) {
    const url = await createPayment({ id: t.id, invoice: t.invoice!, total: selisih, nama: o.nama, email: o.email, telepon: o.telepon, callbackPath: `/riwayat/${normalizePhone(o.telepon)}`, dueMinutes: 60 });
    if (!url) {
      await prisma.tukarUkuran.update({ where: { id: t.id }, data: { status: "BATAL", catatan: "Gerbang bayar gagal" } });
      return { ok: false, error: "Pembayaran belum bisa dibuat. Coba lagi atau hubungi admin." };
    }
    await prisma.tukarUkuran.update({ where: { id: t.id }, data: { paymentUrl: url } });
    return { ok: true, paymentUrl: url };
  }
  await kabariDiajukan(t.id);
  return { ok: true, paymentUrl: null };
}

async function kabariDiajukan(id: string) {
  const t = await prisma.tukarUkuran.findUnique({ where: { id }, include: { order: true } });
  if (!t) return;
  const ganti = `${t.lamaNama}${t.lamaVarian ? ` (${t.lamaVarian})` : ""} → ${t.baruNama}${t.baruVarian ? ` (${t.baruVarian})` : ""}`;
  await sendWa(ADMIN_WA, `🔁 Pengajuan tukar ukuran ${t.order.invoice}\n${t.order.nama} (${t.order.telepon})\n${ganti}${t.selisih ? `\nSelisih dibayar: ${rupiah(t.selisih)}` : ""}${t.hangus ? `\nSisa hangus: ${rupiah(t.hangus)}` : ""}${t.alasan ? `\nAlasan: ${t.alasan}` : ""}\nCek dashboard → Tukar Ukuran.`).catch(() => false);
  await sendWa(t.order.telepon, `Pengajuan tukar ${t.order.invoice} kami terima:\n${ganti}\n\nSilakan kirim barang lama (kondisi baru, lengkap dengan box & tag) ke toko Tirtonic. Admin akan menghubungi untuk alamat pengiriman. Barang pengganti kami kirim gratis ongkir setelah barang lama sampai.`).catch(() => false);
}

/** Selisih lunas (webhook gerbang bayar / cek status). Idempoten. */
export async function markTukarPaid(invoice: string): Promise<boolean> {
  const r = await prisma.tukarUkuran.updateMany({ where: { invoice, status: { in: ["BAYAR", "BATAL"] }, paidAt: null }, data: { status: "DIAJUKAN", paidAt: new Date() } });
  const t = await prisma.tukarUkuran.findUnique({ where: { invoice }, select: { id: true } });
  if (r.count && t) await kabariDiajukan(t.id);
  return !!t;
}

/** Notif gerbang bayar bisa telat → cek status saat riwayat dibuka. */
export async function cekBayarTukar(ts: { invoice: string | null; status: string }[]) {
  for (const t of ts) if (t.status === "BAYAR" && t.invoice && (await checkPaymentStatus(t.invoice)) === "SUCCESS") await markTukarPaid(t.invoice);
}

export async function batalTukar(id: string, phone: string): Promise<boolean> {
  const t = await prisma.tukarUkuran.findUnique({ where: { id }, include: { order: { select: { telepon: true } } } });
  if (!t || normalizePhone(t.order.telepon) !== normalizePhone(phone) || t.status !== "BAYAR") return false;
  await prisma.tukarUkuran.update({ where: { id }, data: { status: "BATAL" } });
  return true;
}

// --- Admin (dashboard) ---

/** Barang lama sudah sampai di toko → stok barang lama kembali. */
export async function terimaBarangLama(id: string): Promise<string | null> {
  const t = await prisma.tukarUkuran.findUnique({ where: { id }, include: { order: { include: { items: true } } } });
  if (t?.status !== "DIAJUKAN") return "Status sudah berubah.";
  const it = t.order.items.find((i) => i.id === t.orderItemId);
  await prisma.$transaction([
    prisma.tukarUkuran.update({ where: { id }, data: { status: "DITERIMA", diterimaAt: new Date() } }),
    ...(it?.variantId ? [prisma.productVariant.updateMany({ where: { id: it.variantId }, data: { stok: { increment: 1 } } })] : []),
    ...(it && !it.variantId && it.productId ? [prisma.product.updateMany({ where: { id: it.productId, stok: { not: null } }, data: { stok: { increment: 1 } } })] : []),
  ]);
  return null;
}

/** Kirim barang pengganti (resi) → stok pengganti dipotong, WA ke pembeli. */
export async function kirimPengganti(id: string, resi: string, kurir: string): Promise<string | null> {
  if (!resi.trim()) return "Isi nomor resi.";
  const t = await prisma.tukarUkuran.findUnique({ where: { id }, include: { order: true } });
  if (t?.status !== "DITERIMA") return "Terima barang lama dulu.";
  await prisma.$transaction([
    prisma.tukarUkuran.update({ where: { id }, data: { status: "DIKIRIM", resi: resi.trim(), kurir: kurir.trim() || null, dikirimAt: new Date() } }),
    t.variantId
      ? prisma.productVariant.updateMany({ where: { id: t.variantId }, data: { stok: { decrement: 1 } } })
      : prisma.product.updateMany({ where: { id: t.productId, stok: { not: null } }, data: { stok: { decrement: 1 } } }),
  ]);
  await sendWa(t.order.telepon, `Barang pengganti ${t.order.invoice} sudah dikirim: ${t.baruNama}${t.baruVarian ? ` (${t.baruVarian})` : ""}\nKurir: ${kurir || "-"}\nResi: ${resi.trim()}`).catch(() => false);
  return null;
}

export async function tolakTukar(id: string, alasan: string): Promise<string | null> {
  const t = await prisma.tukarUkuran.findUnique({ where: { id }, include: { order: true } });
  if (!t || !["BAYAR", "DIAJUKAN"].includes(t.status)) return "Hanya pengajuan yang belum diproses bisa ditolak.";
  await prisma.tukarUkuran.update({ where: { id }, data: { status: "DITOLAK", catatan: alasan.trim().slice(0, 300) || null } });
  await sendWa(t.order.telepon, `Maaf, pengajuan tukar ${t.order.invoice} (${t.lamaNama}) tidak dapat diproses.${alasan.trim() ? `\nAlasan: ${alasan.trim()}` : ""}${t.paidAt ? `\nSelisih ${rupiah(t.selisih)} akan dikembalikan admin.` : ""}`).catch(() => false);
  return null;
}
