import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { jalur, tesUntuk } from "@/lib/karier";
import { posisiBySlug, DURASI_MENIT } from "@/lib/karier-info";
import Tes from "./Tes";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Assessment — Carrier Tirtonic", robots: { index: false } };

export default async function TesPage({ params }: { params: { id: string } }) {
  const p = await prisma.pelamar.findUnique({ where: { id: params.id } });
  const j = p && jalur(p.posisi);
  if (!p || !j) notFound();
  if (p.selesaiAt) redirect("/karier/terkirim");

  // Waktu mulai dicatat saat soal pertama kali dibuka (reload tidak mengulang timer).
  const mulai = p.mulaiAt ?? (await prisma.pelamar.update({ where: { id: p.id }, data: { mulaiAt: new Date() } })).mulaiAt!;

  return (
    <Tes
      id={p.id}
      nama={p.nama.split(" ")[0]}
      posisi={posisiBySlug(j)!.judul}
      soal={tesUntuk(j, p.id)}
      batas={mulai.getTime() + DURASI_MENIT * 60_000}
    />
  );
}
