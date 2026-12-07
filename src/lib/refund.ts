import "server-only";
import { prisma } from "@/lib/prisma";
import { rupiah } from "@/lib/format";
import { sendWa } from "@/lib/wa";
import { normalizePhone } from "@/lib/string-finder/phone";
import { BANK, EWALLET } from "@/lib/refund-opsi";
import { uploadPrivat } from "@/lib/storage";
import { MIDTRANS_REFUNDABLE, checkMidtransStatus, refundMidtrans } from "@/lib/midtrans";

// Refund pesanan web (lihat model Refund). Semua perubahan status lewat sini.
// Uang hanya bergerak di setujui() (Midtrans) atau oleh admin di luar sistem (manual) — keduanya setelah bos ACC.

export const BUKA_HARI = 3;
const BISA_DIBUKA = ["PAID", "SHIPPED", "DELIVERED"];

type Hasil = { ok: true } | { ok: false; error: string };
const gagal = (error: string): Hasil => ({ ok: false, error });

/** Admin Tirtonichub menyalakan tombol refund untuk pesanan ini (3 hari). Pengajuan ditolak/kedaluwarsa boleh dibuka lagi. */
export async function bukaRefund(invoice: string, oleh: string): Promise<Hasil> {
  const o = await prisma.order.findUnique({ where: { invoice }, include: { refund: true } });
  if (!o) return gagal("Pesanan tidak ditemukan.");
  if (!BISA_DIBUKA.includes(o.status)) return gagal("Hanya pesanan yang sudah dibayar yang bisa direfund.");
  if (o.refund && !["DIBUKA", "DITOLAK"].includes(o.refund.status)) return gagal("Refund pesanan ini sedang/sudah diproses.");
  const data = {
    status: "DIBUKA", bukaSampai: new Date(Date.now() + BUKA_HARI * 86_400_000), dibukaOleh: oleh,
    otomatis: MIDTRANS_REFUNDABLE.includes(o.metodeBayar ?? ""), metode: o.metodeBayar, jumlah: o.total,
    alasan: null, tujuanJenis: null, tujuanNama: null, tujuanNomor: null, tujuanPemilik: null,
    diajukanAt: null, diputusOleh: null, diputusAt: null, catatan: null,
  };
  await prisma.refund.upsert({ where: { orderId: o.id }, create: { orderId: o.id, ...data }, update: data });
  return { ok: true };
}

export async function tutupRefund(invoice: string): Promise<Hasil> {
  const o = await prisma.order.findUnique({ where: { invoice }, select: { id: true } });
  if (!o) return gagal("Pesanan tidak ditemukan.");
  await prisma.refund.deleteMany({ where: { orderId: o.id, status: "DIBUKA" } });
  return { ok: true };
}

/** Pembeli mengajukan dari /riwayat/[phone]. Diverifikasi nomor HP + tombol masih aktif. */
export async function ajukanRefund(input: { orderId: string; phone: string; alasan: string; jenis?: string; nama?: string; nomor?: string; pemilik?: string }): Promise<Hasil> {
  const o = await prisma.order.findUnique({ where: { id: input.orderId }, include: { refund: true } });
  if (!o || normalizePhone(o.telepon) !== input.phone) return gagal("Pesanan tidak ditemukan untuk nomor ini.");
  const r = o.refund;
  if (!r || r.status !== "DIBUKA" || r.bukaSampai < new Date()) return gagal("Refund untuk pesanan ini belum dibuka atau sudah lewat batas waktu. Hubungi admin kami.");
  const alasan = input.alasan.trim().slice(0, 1000);
  if (alasan.length < 5) return gagal("Tuliskan alasan refund.");

  let tujuan = {};
  if (!r.otomatis) {
    const jenis = input.jenis === "EWALLET" ? "EWALLET" : input.jenis === "BANK" ? "BANK" : null;
    const nama = (input.nama ?? "").trim();
    const nomor = (input.nomor ?? "").replace(/[^\d]/g, "");
    const pemilik = (input.pemilik ?? "").trim().slice(0, 100);
    if (!jenis) return gagal("Pilih tujuan dana: bank atau e-wallet.");
    if (!(jenis === "BANK" ? BANK : EWALLET).includes(nama)) return gagal(`Pilih ${jenis === "BANK" ? "bank" : "e-wallet"}.`);
    if (nomor.length < 6 || nomor.length > 20) return gagal(jenis === "BANK" ? "Nomor rekening tidak valid." : "Nomor e-wallet tidak valid.");
    if (pemilik.length < 3) return gagal("Isi nama pemilik rekening / akun.");
    tujuan = { tujuanJenis: jenis, tujuanNama: nama, tujuanNomor: nomor, tujuanPemilik: pemilik };
  }

  const n = await prisma.refund.updateMany({ where: { id: r.id, status: "DIBUKA" }, data: { status: "DIAJUKAN", alasan, diajukanAt: new Date(), ...tujuan } });
  if (!n.count) return gagal("Refund sudah diajukan.");
  void kabariBos(o.invoice, o.nama, o.total);
  return { ok: true };
}

// Notifikasi ke bos di Tirtonichub (lonceng). Gagal → diam: bos tetap melihatnya di halaman Refund.
async function kabariBos(invoice: string, nama: string, total: number) {
  const base = process.env.TIRTONICHUB_POINTS_URL;
  const secret = process.env.POINTS_API_SECRET;
  if (!base || !secret) return;
  try {
    await fetch(`${new URL(base).origin}/api/web/refund`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-points-secret": secret },
      body: JSON.stringify({ invoice, nama, total }),
      signal: AbortSignal.timeout(5000),
    });
  } catch {}
}

/** Bos ACC. Otomatis → refund Midtrans sekarang; manual → status TRANSFER (admin transfer lalu tandai selesai). */
export async function setujuiRefund(id: string, oleh: string): Promise<Hasil> {
  // Kunci dulu (DIAJUKAN/GAGAL → PROSES) supaya klik ganda tidak memicu dua refund.
  const n = await prisma.refund.updateMany({ where: { id, status: { in: ["DIAJUKAN", "GAGAL"] } }, data: { status: "PROSES", diputusOleh: oleh, diputusAt: new Date() } });
  if (!n.count) return gagal("Refund tidak dalam status menunggu ACC.");
  const r = await prisma.refund.findUniqueOrThrow({ where: { id }, include: { order: true } });

  if (!r.otomatis) {
    await prisma.refund.update({ where: { id }, data: { status: "TRANSFER" } });
    return { ok: true };
  }
  // refund_key tetap per refund → retry (setelah GAGAL) tidak mengembalikan dana dua kali.
  const m = await refundMidtrans(r.order.invoice, `RF-${r.id}`, r.jumlah, r.alasan ?? "Refund pesanan");
  // Jawaban hilang (timeout) / "Duplicate refund ID" saat retry: cek status — mungkin dana sudah dikembalikan.
  if (!m.ok && (await checkMidtransStatus(r.order.invoice)) === "REFUND") m.ok = true;
  if (!m.ok) {
    await prisma.refund.update({ where: { id }, data: { status: "GAGAL", catatan: `Midtrans: ${m.message}`, midtrans: (m.data ?? undefined) as object | undefined } });
    return gagal(`Midtrans menolak refund: ${m.message}`);
  }
  await selesaikan(id, `Refund Midtrans ke ${r.metode ?? "metode bayar"}`, m.data);
  return { ok: true };
}

export async function tolakRefund(id: string, oleh: string, catatan: string): Promise<Hasil> {
  if (catatan.trim().length < 3) return gagal("Tulis alasan penolakan.");
  const n = await prisma.refund.updateMany({ where: { id, status: { in: ["DIAJUKAN", "GAGAL"] } }, data: { status: "DITOLAK", diputusOleh: oleh, diputusAt: new Date(), catatan: catatan.trim().slice(0, 500) } });
  if (!n.count) return gagal("Refund tidak dalam status menunggu ACC.");
  const r = await prisma.refund.findUniqueOrThrow({ where: { id }, include: { order: true } });
  await sendWa(r.order.telepon, `Halo ${r.order.nama}, pengajuan refund pesanan ${r.order.invoice} belum dapat kami setujui.\nAlasan: ${r.catatan}\n\nSilakan balas pesan ini bila ada pertanyaan.\n\nTirtonic Tennis Store`).catch(() => null);
  return { ok: true };
}

/** Bos/admin sudah transfer manual (refund VA/DOKU) — wajib unggah bukti transfer. */
export async function selesaiManual(id: string, catatan: string, bukti: File | null): Promise<Hasil> {
  if (!bukti || !bukti.size) return gagal("Unggah bukti transfer.");
  if (!/^image\/|^application\/pdf$/.test(bukti.type)) return gagal("Bukti harus foto/screenshot atau PDF.");
  if (bukti.size > 4 * 1024 * 1024) return gagal("Bukti maksimal 4 MB.");
  const r = await prisma.refund.findUnique({ where: { id } });
  if (!r || r.status !== "TRANSFER") return gagal("Refund tidak dalam status menunggu transfer.");
  const path = await uploadPrivat(bukti, "refund");
  await prisma.refund.update({ where: { id }, data: { bukti: path } });
  await selesaikan(id, catatan.trim().slice(0, 500) || "Transfer manual", null);
  return { ok: true };
}

// Refund selesai: pesanan Batal + stok kembali (kebalikan markOrderPaid) + WA ke pembeli.
async function selesaikan(id: string, catatan: string, midtrans: unknown) {
  const r = await prisma.refund.findUniqueOrThrow({ where: { id }, include: { order: { include: { items: true } } } });
  const o = r.order;
  await prisma.$transaction([
    prisma.refund.update({ where: { id }, data: { status: "SELESAI", selesaiAt: new Date(), catatan, ...(midtrans ? { midtrans: midtrans as object } : {}) } }),
    prisma.order.update({ where: { id: o.id }, data: { status: "CANCELLED" } }),
    ...o.items.filter((i) => i.variantId).map((i) => prisma.productVariant.updateMany({ where: { id: i.variantId! }, data: { stok: { increment: i.qty } } })),
    ...o.items.filter((i) => !i.variantId && i.productId).map((i) => prisma.product.updateMany({ where: { id: i.productId!, stok: { not: null } }, data: { stok: { increment: i.qty } } })),
  ]);
  const ke = r.otomatis ? `metode pembayaran yang Anda gunakan (${r.metode ?? "-"})` : `${r.tujuanNama} ${r.tujuanNomor} a.n. ${r.tujuanPemilik}`;
  await sendWa(o.telepon, `Halo ${o.nama}, refund pesanan ${o.invoice} sebesar ${rupiah(r.jumlah)} telah kami proses ke ${ke}.\n\nWaktu dana masuk mengikuti bank / penyedia pembayaran. Terima kasih.\n\nTirtonic Tennis Store`).catch(() => null);
}
