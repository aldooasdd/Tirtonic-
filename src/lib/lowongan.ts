import "server-only";
import { prisma } from "@/lib/prisma";
import { POSISI, type Posisi } from "@/lib/karier-info";
export { penuh } from "@/lib/kuota";
import { jalur as cekJalur, type Jalur } from "@/lib/karier";

// Lowongan /career dari DB (diubah HR lewat Tirtonichub, /api/hub/lowongan).
// Pertama kali tabel kosong → diisi dari POSISI bawaan (slug lama = jalur).

export type Lowongan = Posisi & { jalur: Jalur; aktif: boolean; urut: number };

async function semua(): Promise<Lowongan[]> {
  let rows = await prisma.lowongan.findMany({ orderBy: [{ urut: "asc" }, { createdAt: "asc" }] });
  if (!rows.length) {
    await prisma.lowongan.createMany({
      data: POSISI.map((p, i) => ({ ...p, cabang: [...p.cabang], jalur: p.slug, urut: i, portofolio: !!p.portofolio, batas: p.batas ?? null })),
      skipDuplicates: true,
    });
    rows = await prisma.lowongan.findMany({ orderBy: [{ urut: "asc" }, { createdAt: "asc" }] });
  }
  const n = await prisma.pelamar.groupBy({ by: ["posisi"], _count: true }).catch(() => []);
  const hitung = Object.fromEntries(n.map((x) => [x.posisi, x._count]));
  return rows.map((r) => ({ ...r, jalur: cekJalur(r.jalur) ?? "sales", batas: r.batas ?? undefined, pelamar: hitung[r.slug] ?? 0 }));
}

export const semuaLowongan = semua;
export const lowonganAktif = async () => (await semua()).filter((l) => l.aktif);
export const lowonganBySlug = async (slug: string) => (await semua()).find((l) => l.slug === slug && l.aktif) ?? null;
