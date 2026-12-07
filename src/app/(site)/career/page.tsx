import type { Metadata } from "next";
import Link from "next/link";
import Footer from "@/components/Footer";
import Lowongan from "./Lowongan";
import { BENEFIT, DURASI_MENIT } from "@/lib/karier-info";
import { lowonganAktif } from "@/lib/lowongan";

export const revalidate = 300; // + revalidatePath saat HR simpan lowongan

export const metadata: Metadata = {
  title: "Career — Tirtonic Tennis Store",
  description: "Lowongan kerja Tirtonic Tennis Store di Jogja, Solo, dan Semarang. Lamar online dan ikuti assessment singkat.",
};

const ALASAN = [
  ["Belajar dari ahlinya", "Pelatihan product knowledge dari brand ternama dan pelatihan stringing bersama stringer berpengalaman."],
  ["Dekat dengan komunitas", "Terlibat langsung dalam Demo Day, event komunitas, dan peluncuran produk eksklusif."],
  ["Jenjang karier yang jelas", "Kesempatan berkembang ke posisi senior, Kepala Cabang, atau pindah ke divisi lain sesuai minat."],
];

const ik = { width: 18, height: 18, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.5, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };
const IKON: Record<string, React.ReactNode> = {
  gaji: <svg {...ik}><rect x="2" y="6" width="20" height="12" rx="2" /><circle cx="12" cy="12" r="2.5" /><path d="M6 12h.01M18 12h.01" /></svg>,
  tunjangan: <svg {...ik}><path d="M12 5v14M5 12h14" /><rect x="3" y="3" width="18" height="18" rx="4" /></svg>,
  bonus: <svg {...ik}><path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4Z" /><path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3" /></svg>,
  thr: <svg {...ik}><rect x="3" y="8" width="18" height="13" rx="2" /><path d="M12 8v13M3 12h18M7.5 8a2.5 2.5 0 1 1 4.5-1.5A2.5 2.5 0 1 1 16.5 8" /></svg>,
  libur: <svg {...ik}><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>,
  diskon: <svg {...ik}><path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8Z" /><circle cx="7.5" cy="7.5" r="1.5" /></svg>,
};

const PROSES = [
  ["Kirim lamaran", "Isi formulir dan unggah CV"],
  ["Assessment online", `Tes singkat sekitar ${DURASI_MENIT} menit`],
  ["Interview", "Bersama HR dan Kepala Cabang"],
  ["Tes praktik", "Khusus posisi tertentu, misalnya stringing atau simulasi pelayanan"],
  ["Penawaran kerja", "Selamat bergabung"],
];

function Judul({ kicker, children }: { kicker: string; children: React.ReactNode }) {
  return (
    <div className="mb-8">
      <p className="text-sm text-neutral-500">{kicker}</p>
      <h2 className="mt-1 text-2xl font-[600] tracking-tight text-neutral-950 sm:text-3xl">{children}</h2>
    </div>
  );
}

export default async function KarierPage() {
  return (
    <>
      <section className="relative overflow-hidden bg-gradient-to-br from-emerald-950 via-neutral-950 to-lime-950 px-4 pb-20 pt-16 text-white sm:pt-24">
        {/* garis lapangan */}
        <svg aria-hidden viewBox="0 0 400 200" className="pointer-events-none absolute -right-24 bottom-0 w-[640px] text-white/[0.06]" fill="none" stroke="currentColor" strokeWidth="2">
          <rect x="10" y="10" width="380" height="180" /><path d="M10 40h380M10 160h380M200 10v180M90 40v120M310 40v120M90 100h220" />
        </svg>
        <div className="relative mx-auto max-w-5xl">
          <p className="text-xs font-[600] uppercase tracking-widest text-lime-300">Career di Tirtonic</p>
          <h1 className="mt-3 max-w-2xl text-4xl font-[700] leading-[1.05] tracking-tight sm:text-6xl">Tumbuh bersama Tirtonic Tennis Store</h1>
          <p className="mt-5 max-w-xl text-[15px] leading-relaxed text-neutral-300">
            Bergabunglah bersama Tirtonic Tennis Store dan bantu para pemain di Jogja, Solo, dan Semarang menemukan perlengkapan terbaik untuk permainan mereka.
          </p>
          <a href="#lowongan" className="mt-8 inline-flex items-center gap-2 rounded-full bg-lime-300 px-6 py-3 text-sm font-[700] text-neutral-950 transition hover:bg-lime-200 active:scale-95">
            Lihat lowongan
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M12 5v14M5 12l7 7 7-7" /></svg>
          </a>
        </div>
      </section>

      <div className="mx-auto max-w-5xl space-y-24 px-4 py-20 text-[15px] leading-relaxed text-neutral-700">
        <section className="grid gap-6 sm:grid-cols-[1fr_1.2fr] sm:gap-12">
          <Judul kicker="Tentang kami">Lebih dari toko perlengkapan tenis</Judul>
          <div className="space-y-4">
            <p>Tirtonic adalah tempat para pemain mencari raket yang tepat, memasang senar dengan presisi, dan bertemu komunitas yang sama-sama mencintai tenis.</p>
            <p>Kami mencari orang yang senang melayani, teliti dalam bekerja, dan mau terus belajar. Anda tidak harus mahir bermain tenis. Yang terpenting adalah semangat dan kemauan untuk berkembang.</p>
          </div>
        </section>

        <section>
          <Judul kicker="Kenapa Tirtonic">Alasan bergabung dengan kami</Judul>
          <div className="grid border-t border-black/[0.08] sm:grid-cols-3">
            {ALASAN.map(([t, d], i) => (
              <div key={t} className="border-b border-black/[0.08] py-6 sm:border-b-0 sm:border-l sm:px-6 sm:first:border-l-0 sm:first:pl-0">
                <span className="font-mono text-xs tabular-nums text-neutral-400">0{i + 1}</span>
                <h3 className="mt-3 font-[600] text-neutral-950">{t}</h3>
                <p className="mt-1 text-sm text-neutral-600">{d}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="grid gap-8 rounded-2xl bg-neutral-100/70 p-6 sm:grid-cols-[1fr_1.6fr] sm:gap-12 sm:p-10">
          <div>
            <p className="text-sm text-neutral-500">Benefit karyawan</p>
            <h2 className="mt-1 text-2xl font-[600] tracking-tight text-neutral-950 sm:text-3xl">Kerja Anda dihargai, bukan hanya di lapangan</h2>
          </div>
          <ul className="grid gap-x-8 sm:grid-cols-2">
            {BENEFIT.map((b) => (
              <li key={b.judul} className="flex gap-3 border-b border-black/[0.08] py-4">
                <span className="mt-0.5 text-neutral-500">{IKON[b.ikon]}</span>
                <div>
                  <h3 className="font-[600] text-neutral-950">{b.judul}</h3>
                  <p className="mt-0.5 text-sm text-neutral-600">{b.isi}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section>
          <Judul kicker="Proses rekrutmen">Dari lamaran sampai bergabung</Judul>
          {/* garis baseline lapangan menghubungkan tiap tahap */}
          <ol className="relative grid gap-8 pl-8 sm:grid-cols-5 sm:gap-6 sm:pl-0 sm:pt-10">
            <span aria-hidden className="absolute bottom-2 left-[11px] top-2 w-0.5 bg-neutral-200 sm:bottom-auto sm:left-0 sm:right-0 sm:top-[11px] sm:h-0.5 sm:w-auto" />
            {PROSES.map(([t, d], i) => (
              <li key={t} className="relative">
                <span className="absolute -left-8 top-0 flex h-6 w-6 items-center justify-center rounded-full border-2 border-neutral-200 bg-white font-mono text-xs tabular-nums text-neutral-700 sm:-top-10 sm:left-0">{i + 1}</span>
                <h3 className="text-sm font-[600] text-neutral-950">{t}</h3>
                <p className="mt-1 text-sm text-neutral-500">{d}</p>
              </li>
            ))}
          </ol>
          <p className="mt-8 text-sm text-neutral-500">Kami akan menghubungi setiap pelamar melalui WhatsApp atau email.</p>
        </section>

        <section id="lowongan" className="scroll-mt-24">
          <Judul kicker="Lowongan tersedia">Posisi yang sedang dibuka</Judul>
          <Lowongan posisi={await lowonganAktif()} />
        </section>

        <section className="flex flex-col items-start justify-between gap-6 border-y border-black/[0.08] py-8 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-xl font-[600] text-neutral-950">Belum ada posisi yang cocok?</h2>
            <p className="mt-1 text-sm text-neutral-600">Kirimkan CV Anda ke talent pool kami. Kami akan menghubungi Anda saat ada posisi yang sesuai.</p>
          </div>
          <Link href="/career/lamar/talent" className="shrink-0 rounded-full bg-neutral-950 px-6 py-3 text-sm font-[600] text-white transition-[background-color,transform] duration-150 hover:bg-neutral-800 active:scale-[0.97]">Kirim CV</Link>
        </section>

        <section className="flex gap-3 rounded-2xl border border-amber-200/70 bg-amber-50/70 p-6 text-sm text-amber-900">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="mt-0.5 shrink-0" aria-hidden><path d="M12 9v4M12 17h.01" /><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" /></svg>
          <div>
            <h2 className="font-[600]">Waspada penipuan</h2>
            <p className="mt-1 leading-relaxed">Tirtonic tidak pernah memungut biaya apa pun dalam proses rekrutmen, termasuk biaya pelatihan, seragam, atau transportasi. Informasi resmi hanya dikirim melalui WhatsApp resmi Tirtonic. Jika menerima tawaran yang mencurigakan, segera hubungi kami.</p>
          </div>
        </section>
      </div>
      <Footer />
    </>
  );
}
