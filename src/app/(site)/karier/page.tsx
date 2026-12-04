import type { Metadata } from "next";
import Link from "next/link";
import Footer from "@/components/Footer";
import Lowongan from "./Lowongan";
import { BENEFIT, POSISI, DURASI_MENIT } from "@/lib/karier-info";

export const metadata: Metadata = {
  title: "Karier — Tirtonic Tennis Store",
  description: "Lowongan kerja Tirtonic Tennis Store di Jogja, Solo, dan Semarang. Lamar online dan ikuti assessment singkat.",
};

const ALASAN = [
  ["Belajar dari ahlinya", "Pelatihan product knowledge dari brand ternama dan pelatihan stringing bersama stringer berpengalaman."],
  ["Dekat dengan komunitas", "Terlibat langsung dalam Demo Day, event komunitas, dan peluncuran produk eksklusif."],
  ["Jenjang karier yang jelas", "Kesempatan berkembang ke posisi senior, Kepala Cabang, atau pindah ke divisi lain sesuai minat."],
];

const PROSES = [
  ["Kirim lamaran", "Isi formulir dan unggah CV"],
  ["Assessment online", `Tes singkat sekitar ${DURASI_MENIT} menit`],
  ["Interview", "Bersama HR dan Kepala Cabang"],
  ["Tes praktik", "Khusus posisi tertentu, misalnya simulasi pelayanan"],
  ["Penawaran kerja", "Selamat bergabung"],
];

function Judul({ kicker, children }: { kicker: string; children: React.ReactNode }) {
  return (
    <div className="mb-6">
      <div className="mb-1.5 flex items-center gap-2">
        <span className="inline-block h-2 w-2 rounded-full bg-lime-400 ring-4 ring-lime-400/20" />
        <span className="text-xs font-[600] uppercase tracking-wider text-neutral-500">{kicker}</span>
      </div>
      <h2 className="text-2xl font-[600] tracking-tight text-neutral-950 sm:text-3xl">{children}</h2>
    </div>
  );
}

export default function KarierPage() {
  return (
    <>
      <section className="relative overflow-hidden bg-gradient-to-br from-emerald-950 via-neutral-950 to-lime-950 px-4 pb-20 pt-16 text-white sm:pt-24">
        {/* garis lapangan */}
        <svg aria-hidden viewBox="0 0 400 200" className="pointer-events-none absolute -right-24 bottom-0 w-[640px] text-white/[0.06]" fill="none" stroke="currentColor" strokeWidth="2">
          <rect x="10" y="10" width="380" height="180" /><path d="M10 40h380M10 160h380M200 10v180M90 40v120M310 40v120M90 100h220" />
        </svg>
        <div className="relative mx-auto max-w-5xl">
          <p className="text-xs font-[600] uppercase tracking-widest text-lime-300">Karier di Tirtonic</p>
          <h1 className="mt-3 max-w-2xl text-4xl font-[700] leading-[1.05] tracking-tight sm:text-6xl">Bawa passion tenis Anda ke tempat kerja</h1>
          <p className="mt-5 max-w-xl text-[15px] leading-relaxed text-neutral-300">
            Bergabunglah bersama Tirtonic Tennis Store dan bantu para pemain di Jogja, Solo, dan Semarang menemukan perlengkapan terbaik untuk permainan mereka.
          </p>
          <a href="#lowongan" className="mt-8 inline-flex items-center gap-2 rounded-full bg-lime-300 px-6 py-3 text-sm font-[700] text-neutral-950 transition hover:bg-lime-200 active:scale-95">
            Lihat lowongan
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M12 5v14M5 12l7 7 7-7" /></svg>
          </a>
        </div>
      </section>

      <div className="mx-auto max-w-5xl space-y-20 px-4 py-16 text-[15px] leading-relaxed text-neutral-700">
        <section className="grid gap-8 sm:grid-cols-[1fr_1.2fr]">
          <Judul kicker="Tentang kami">Lebih dari toko perlengkapan tenis</Judul>
          <div className="space-y-4">
            <p>Tirtonic adalah tempat para pemain mencari raket yang tepat, memasang senar dengan presisi, dan bertemu komunitas yang sama-sama mencintai tenis.</p>
            <p>Kami mencari orang yang senang melayani, teliti dalam bekerja, dan mau terus belajar. Anda tidak harus mahir bermain tenis. Yang terpenting adalah semangat dan kemauan untuk berkembang.</p>
          </div>
        </section>

        <section>
          <Judul kicker="Kenapa Tirtonic">Tumbuh bersama kami</Judul>
          <div className="grid gap-4 sm:grid-cols-3">
            {ALASAN.map(([t, d], i) => (
              <div key={t} className="rounded-2xl border border-black/[0.07] bg-white p-6">
                <span className="font-mono text-xs text-neutral-400">0{i + 1}</span>
                <h3 className="mt-3 font-[600] text-neutral-950">{t}</h3>
                <p className="mt-1.5 text-sm text-neutral-600">{d}</p>
              </div>
            ))}
          </div>
          <div className="mt-4 rounded-2xl bg-neutral-950 p-6 text-neutral-300">
            <h3 className="font-[600] text-white">Benefit karyawan</h3>
            <ul className="mt-3 grid gap-2 sm:grid-cols-2">
              {BENEFIT.map((b) => (
                <li key={b} className="flex gap-2.5 text-sm">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mt-0.5 shrink-0 text-lime-300" aria-hidden><path d="M20 6 9 17l-5-5" /></svg>
                  {b}
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section>
          <Judul kicker="Proses rekrutmen">Dari lamaran sampai bergabung</Judul>
          <ol className="grid gap-3 sm:grid-cols-5">
            {PROSES.map(([t, d], i) => (
              <li key={t} className="relative rounded-2xl border border-black/[0.07] p-5">
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-neutral-950 text-xs font-[700] tabular-nums text-lime-300">{i + 1}</span>
                <h3 className="mt-3 text-sm font-[600] text-neutral-950">{t}</h3>
                <p className="mt-1 text-xs text-neutral-500">{d}</p>
              </li>
            ))}
          </ol>
          <p className="mt-4 text-sm text-neutral-500">Kami akan menghubungi setiap pelamar melalui WhatsApp atau email.</p>
        </section>

        <section id="lowongan" className="scroll-mt-24">
          <Judul kicker="Lowongan tersedia">Posisi yang sedang dibuka</Judul>
          <Lowongan posisi={POSISI} />
        </section>

        <section className="flex flex-col items-start justify-between gap-5 rounded-3xl border border-black/[0.07] bg-neutral-50 p-8 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-xl font-[600] text-neutral-950">Belum ada posisi yang cocok?</h2>
            <p className="mt-1 text-sm text-neutral-600">Kirimkan CV Anda ke talent pool kami. Kami akan menghubungi Anda saat ada posisi yang sesuai.</p>
          </div>
          <Link href="/karier/lamar/talent" className="shrink-0 rounded-full bg-neutral-950 px-6 py-3 text-sm font-[600] text-white transition hover:bg-neutral-800 active:scale-95">Kirim CV</Link>
        </section>

        <section className="flex gap-4 rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-900">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="shrink-0" aria-hidden><path d="M12 9v4M12 17h.01" /><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" /></svg>
          <div>
            <h2 className="font-[700]">Waspada penipuan</h2>
            <p className="mt-1 leading-relaxed">Tirtonic tidak pernah memungut biaya apa pun dalam proses rekrutmen, termasuk biaya pelatihan, seragam, atau transportasi. Informasi resmi hanya dikirim melalui email @tirtonic.com dan WhatsApp resmi Tirtonic. Jika menerima tawaran yang mencurigakan, segera hubungi kami.</p>
          </div>
        </section>
      </div>
      <Footer />
    </>
  );
}
