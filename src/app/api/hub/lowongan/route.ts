import { type NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { hubAuthed } from "@/lib/hub-auth";
import { CABANG } from "@/lib/karier-info";
import { jalur } from "@/lib/karier";
import { semuaLowongan } from "@/lib/lowongan";

export const dynamic = "force-dynamic";

// Lowongan /career untuk Tirtonichub (HR → Rekrutmen → Lowongan). Kunci: x-hub-secret.
// GET  → semua lowongan (termasuk nonaktif)
// POST {slug?, jalur, judul, divisi, tipe, cabang[], intro, tugas[], syarat[], plus[], portofolio, batas, aktif, urut}
//      kuota (angka, kosong = tanpa batas). Tanpa slug = lowongan baru (slug dari judul). Lowongan tidak dihapus, cukup nonaktif (pelamar lama tetap merujuk slug).

const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });
const teks = (v: unknown, max = 200) => String(v ?? "").trim().slice(0, max);
const daftar = (v: unknown) => (Array.isArray(v) ? v.map((x) => teks(x, 300)).filter(Boolean).slice(0, 20) : []);

export async function GET(req: NextRequest) {
  if (!hubAuthed(req)) return bad("unauthorized", 401);
  return NextResponse.json({ lowongan: await semuaLowongan() });
}

export async function POST(req: NextRequest) {
  if (!hubAuthed(req)) return bad("unauthorized", 401);
  const b = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!b) return bad("body kosong");
  const j = jalur(teks(b.jalur));
  const judul = teks(b.judul, 100);
  const cabang = daftar(b.cabang).filter((c) => (CABANG as readonly string[]).includes(c));
  const batas = teks(b.batas, 10);
  if (!j) return bad("Pilih jenis assessment.");
  if (judul.length < 3) return bad("Isi judul posisi.");
  if (!cabang.length) return bad("Pilih minimal satu cabang.");
  if (batas && !/^\d{4}-\d{2}-\d{2}$/.test(batas)) return bad("Format batas lamar tidak valid.");
  const data = {
    jalur: j, judul, divisi: teks(b.divisi, 60) || "Umum", tipe: teks(b.tipe, 60) || "Penuh waktu", cabang,
    intro: teks(b.intro, 1000), tugas: daftar(b.tugas), syarat: daftar(b.syarat), plus: daftar(b.plus),
    portofolio: !!b.portofolio, batas: batas || null, kuota: Number(b.kuota) > 0 ? Math.min(10_000, Math.round(Number(b.kuota))) : null, aktif: b.aktif !== false, urut: Math.round(Number(b.urut) || 0),
  };
  if (!data.intro || !data.tugas.length || !data.syarat.length) return bad("Isi deskripsi, tugas, dan persyaratan.");

  await semuaLowongan(); // pastikan data bawaan sudah masuk sebelum menambah
  let slug = teks(b.slug, 60);
  if (slug) {
    const n = await prisma.lowongan.updateMany({ where: { slug }, data });
    if (!n.count) return bad("Lowongan tidak ditemukan.", 404);
  } else {
    const dasar = judul.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 50) || "lowongan";
    slug = dasar;
    for (let i = 2; (await prisma.lowongan.findUnique({ where: { slug } })) || ["lamar", "terkirim", "tes", "talent"].includes(slug); i++) slug = `${dasar}-${i}`;
    await prisma.lowongan.create({ data: { slug, ...data } });
  }
  revalidatePath("/career");
  revalidatePath(`/career/${slug}`);
  return NextResponse.json({ ok: true, slug });
}
