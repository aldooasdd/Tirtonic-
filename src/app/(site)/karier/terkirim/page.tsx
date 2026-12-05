import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Lamaran terkirim — Carrier Tirtonic", robots: { index: false } };

export default function TerkirimPage() {
  return (
    <div className="flex min-h-[70vh] items-center justify-center bg-neutral-50 px-4 py-16">
      <div className="max-w-md text-center">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-lime-300 text-neutral-950">
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M20 6 9 17l-5-5" /></svg>
        </span>
        <h1 className="mt-6 text-2xl font-[700] tracking-tight text-neutral-950">Lamaran Anda sudah kami terima</h1>
        <p className="mt-3 text-sm leading-relaxed text-neutral-600">Terima kasih. Tim HR akan meninjau lamaran Anda dan menghubungi melalui WhatsApp atau email. Tirtonic tidak pernah memungut biaya apa pun dalam proses rekrutmen.</p>
        <Link href="/karier" className="mt-8 inline-flex rounded-full bg-neutral-950 px-6 py-3 text-sm font-[600] text-white transition hover:bg-neutral-800">Kembali ke Carrier</Link>
      </div>
    </div>
  );
}
