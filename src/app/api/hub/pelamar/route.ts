import { type NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { hubAuthed } from "@/lib/hub-auth";
import { hapusPrivat, urlPrivat } from "@/lib/storage";
import { semuaLowongan } from "@/lib/lowongan";
import { isKarakter, rincianKarakter } from "@/lib/karakter";
import { jalur, persen, rincian, type Jawaban, type Skor } from "@/lib/karier";

export const dynamic = "force-dynamic";

// Pelamar /career untuk Tirtonichub (HR → Rekrutmen). Kunci: x-hub-secret.
// GET            → daftar pelamar + skor ringkas
// GET ?id=       → detail + rincian jawaban (dengan kunci) + link CV 1 jam
// POST {id, status?, catatan?, nilaiIsian?, ai?, interview?} → ubah (ai = analisis karakter AI hub, interview = jadwal terkirim); POST {id, hapus:true} → hapus data + CV (permintaan pelamar, UU PDP)

const STATUS = ["BARU", "DISELEKSI", "INTERVIEW", "DITERIMA", "DITOLAK"];
const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });

type Row = Awaited<ReturnType<typeof prisma.pelamar.findFirstOrThrow>>;
function ringkas(p: Row) {
  const skor = p.skor as Skor | null;
  const ni = p.nilaiIsian as Record<string, number> | null;
  return {
    id: p.id, posisi: p.posisi, nama: p.nama, telepon: p.telepon, email: p.email, cabang: p.cabang,
    portofolio: p.portofolio, pesan: p.pesan, status: p.status, catatan: p.catatan,
    createdAt: p.createdAt, mulaiAt: p.mulaiAt, selesaiAt: p.selesaiAt,
    tesSelesai: p.posisi === "talent" ? null : !!p.jawaban,
    skor: skor ? { ...persen(skor, ni), tenis: skor.tenis, gaya: skor.gaya, isian: skor.isian } : null,
    nilaiIsian: ni,
    ai: p.ai, interview: p.interview, karakter: isKarakter(p.jawaban),
  };
}

export async function GET(req: NextRequest) {
  if (!hubAuthed(req)) return bad("unauthorized", 401);
  const id = req.nextUrl.searchParams.get("id");
  if (!id) {
    const rows = await prisma.pelamar.findMany({ orderBy: { createdAt: "desc" }, take: 500 });
    const judul = Object.fromEntries((await semuaLowongan()).map((l) => [l.slug, l.judul]));
    return NextResponse.json({ pelamar: rows.map((r) => ({ ...ringkas(r), judul: judul[r.posisi] ?? null })) });
  }
  const p = await prisma.pelamar.findUnique({ where: { id } });
  if (!p) return bad("tidak ditemukan", 404);
  const j = jalur(p.jalur ?? p.posisi);
  // portofolio: PDF di bucket privat → link 1 jam (data lama berupa URL dikirim apa adanya)
  const porto = p.portofolio ? (/^https?:\/\//.test(p.portofolio) ? p.portofolio : await urlPrivat(p.portofolio)) : null;
  return NextResponse.json({
    pelamar: { ...ringkas(p), portofolio: porto, judul: (await semuaLowongan()).find((l) => l.slug === p.posisi)?.judul ?? null },
    cvUrl: p.cvPath ? await urlPrivat(p.cvPath) : null,
    karakter: j && isKarakter(p.jawaban) ? rincianKarakter(j, p.jawaban as Record<string, unknown>) : null,
    jalur: j,
    rincian: j && p.jawaban && !isKarakter(p.jawaban) ? rincian(j, p.jawaban as Jawaban, p.portofolio ? "PDF terlampir (tombol Portofolio)" : null) : null,
  });
}

export async function POST(req: NextRequest) {
  if (!hubAuthed(req)) return bad("unauthorized", 401);
  const b = (await req.json().catch(() => null)) as { id?: string; status?: string; catatan?: string | null; nilaiIsian?: Record<string, number>; hapus?: boolean; ai?: object; interview?: object } | null;
  if (!b?.id) return bad("id wajib");
  const p = await prisma.pelamar.findUnique({ where: { id: b.id } });
  if (!p) return bad("tidak ditemukan", 404);

  if (b.hapus) {
    for (const f of [p.cvPath, p.portofolio]) if (f && !/^https?:\/\//.test(f)) await hapusPrivat(f).catch(() => null);
    await prisma.pelamar.delete({ where: { id: p.id } });
    return NextResponse.json({ ok: true });
  }
  if (b.status != null && !STATUS.includes(b.status)) return bad("status tidak valid");
  let nilaiIsian: Record<string, number> | undefined;
  if (b.nilaiIsian) {
    const boleh = (p.skor as Skor | null)?.isian ?? [];
    nilaiIsian = { ...((p.nilaiIsian as Record<string, number> | null) ?? {}) };
    for (const [k, v] of Object.entries(b.nilaiIsian)) if (boleh.includes(k)) nilaiIsian[k] = Math.max(0, Math.min(3, Math.round(Number(v) || 0)));
  }
  const u = await prisma.pelamar.update({
    where: { id: p.id },
    data: { ...(b.status ? { status: b.status } : {}), ...(b.catatan !== undefined ? { catatan: b.catatan?.slice(0, 2000) || null } : {}), ...(nilaiIsian ? { nilaiIsian } : {}), ...(b.ai ? { ai: b.ai } : {}), ...(b.interview ? { interview: b.interview } : {}) },
  });
  return NextResponse.json({ pelamar: ringkas(u) });
}
