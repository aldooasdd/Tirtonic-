import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { CABANG, DURASI_MENIT } from "@/lib/karier-info";
import { lowonganBySlug, penuh } from "@/lib/lowongan";
import FormLamar from "./FormLamar";

export const metadata: Metadata = { title: "Lamar — Career Tirtonic", robots: { index: false } };

export default async function LamarPage({ params }: { params: { posisi: string } }) {
  const talent = params.posisi === "talent";
  const p = talent ? null : await lowonganBySlug(params.posisi);
  if (!talent && !p) notFound();
  if (p && penuh(p)) redirect(`/career/${p.slug}`);

  return (
    <div className="min-h-screen bg-neutral-50 px-4 pb-24 pt-10">
      <div className="mx-auto max-w-xl">
        <Link href="/career#lowongan" className="inline-flex items-center gap-1 text-sm text-neutral-500 hover:text-neutral-900">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m15 18-6-6 6-6" /></svg>
          Career
        </Link>
        <h1 className="mt-4 text-3xl font-[700] tracking-tight text-neutral-950">{talent ? "Kirim CV ke talent pool" : `Lamar ${p!.judul}`}</h1>
        <p className="mt-2 text-sm text-neutral-600">
          {talent
            ? "Kami simpan CV Anda dan menghubungi saat ada posisi yang sesuai."
            : `Langkah 1 dari 2. Setelah formulir ini, Anda langsung mengerjakan assessment online sekitar ${DURASI_MENIT} menit. Siapkan waktu tanpa gangguan.`}
        </p>
        <FormLamar posisi={params.posisi} cabang={[...(p?.cabang ?? CABANG)]} portofolio={!!p?.portofolio} />
      </div>
    </div>
  );
}
