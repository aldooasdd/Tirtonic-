import { type NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { hubAuthed } from "@/lib/hub-auth";
import { urlPrivat } from "@/lib/storage";
import { bukaRefund, tutupRefund, setujuiRefund, tolakRefund, selesaiManual } from "@/lib/refund";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Refund pesanan web untuk Tirtonichub (Channel → Refund Website). Kunci: x-hub-secret.
// GET          → semua refund (aktif + 60 hari terakhir)
// GET ?q=      → cari pesanan lunas (invoice / nama / nomor) untuk dibuka tombol refund-nya
// POST {action: buka|tutup (invoice) | setujui|tolak|selesai (id), oleh, catatan}
//      selesai dikirim multipart (field + file "bukti").
// Peran (siapa boleh ACC) dicek di Tirtonichub.

const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });
const ORDER = { select: { invoice: true, nama: true, telepon: true, total: true, status: true, metodeBayar: true, paidAt: true, createdAt: true } };

export async function GET(req: NextRequest) {
  if (!hubAuthed(req)) return bad("unauthorized", 401);
  const q = req.nextUrl.searchParams.get("q")?.trim();
  if (q) {
    const digits = q.replace(/\D/g, "");
    const orders = await prisma.order.findMany({
      where: {
        status: { in: ["PAID", "SHIPPED", "DELIVERED"] },
        OR: [
          { invoice: { contains: q, mode: "insensitive" } },
          { nama: { contains: q, mode: "insensitive" } },
          ...(digits.length >= 4 ? [{ telepon: { contains: digits.slice(-9) } }] : []),
        ],
      },
      orderBy: { createdAt: "desc" },
      take: 30,
      select: { ...ORDER.select, refund: { select: { status: true } } },
    });
    return NextResponse.json({ orders });
  }
  const refunds = await prisma.refund.findMany({
    where: { OR: [{ status: { notIn: ["SELESAI", "DITOLAK"] } }, { updatedAt: { gte: new Date(Date.now() - 60 * 86_400_000) } }] },
    orderBy: { updatedAt: "desc" },
    take: 300,
    include: { order: ORDER },
  });
  // Link bukti transfer berlaku 1 jam (halaman hub dimuat ulang tiap dibuka).
  return NextResponse.json({ refunds: await Promise.all(refunds.map(async (r) => ({ ...r, buktiUrl: r.bukti ? await urlPrivat(r.bukti) : null }))) });
}

export async function POST(req: NextRequest) {
  if (!hubAuthed(req)) return bad("unauthorized", 401);
  const multipart = req.headers.get("content-type")?.includes("multipart/form-data");
  const b = (multipart ? Object.fromEntries(await req.formData()) : await req.json().catch(() => null)) as
    { action?: string; invoice?: string; id?: string; oleh?: string; catatan?: string; bukti?: File } | null;
  if (!b?.action) return bad("action wajib");
  const oleh = (b.oleh ?? "Tirtonichub").slice(0, 100);
  const r =
    b.action === "buka" ? await bukaRefund(b.invoice ?? "", oleh)
    : b.action === "tutup" ? await tutupRefund(b.invoice ?? "")
    : b.action === "setujui" ? await setujuiRefund(b.id ?? "", oleh)
    : b.action === "tolak" ? await tolakRefund(b.id ?? "", oleh, b.catatan ?? "")
    : b.action === "selesai" ? await selesaiManual(b.id ?? "", b.catatan ?? "", b.bukti instanceof File ? b.bukti : null)
    : { ok: false as const, error: "action tidak dikenal" };
  return r.ok ? NextResponse.json({ ok: true }) : bad(r.error);
}
