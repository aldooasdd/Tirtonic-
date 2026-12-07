"use client";

import Image from "next/image";
import Link from "next/link";
import { useRef, useState } from "react";
import { CABANG, type Posisi } from "@/lib/karier-info";

function Chips({ semua, opsi, on, set }: { semua: string; opsi: string[]; on: string; set: (v: string) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {["", ...opsi].map((o) => (
        <button
          key={o}
          type="button"
          onClick={() => set(o)}
          aria-pressed={on === o}
          className={`rounded-full px-4 py-2 text-sm transition-colors ${on === o ? "bg-neutral-950 text-white" : "bg-neutral-100 text-neutral-700 hover:bg-neutral-200"}`}
        >
          {o || semua}
        </button>
      ))}
    </div>
  );
}

const Daftar = ({ judul, isi }: { judul: string; isi: string[] }) => (
  <div>
    <h4 className="text-sm font-[600] text-neutral-950">{judul}</h4>
    <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">{isi.map((x) => <li key={x}>{x}</li>)}</ul>
  </div>
);

const tglBatas = (b?: string) =>
  b ? new Date(b + "T00:00:00+07:00").toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Jakarta" }) : "sampai posisi terisi";

const Ikon = ({ d }: { d: string }) => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 text-neutral-400" aria-hidden>
    <path d={d} />
  </svg>
);
const KOPER = "M4 8h16v11H4zM9 8V5h6v3M4 13h16";
const JAM = "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2";
const PIN = "M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11zM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z";

async function bagikan(p: Posisi) {
  const url = `${location.origin}/career#${p.slug}`;
  try {
    if (navigator.share) await navigator.share({ title: `${p.judul} — Tirtonic`, url });
    else {
      await navigator.clipboard.writeText(url);
      alert("Link lowongan disalin.");
    }
  } catch {
    /* dibatalkan */
  }
}

export default function Lowongan({ posisi }: { posisi: Posisi[] }) {
  const [cabang, setCabang] = useState("");
  const [divisi, setDivisi] = useState("");
  const [detail, setDetail] = useState<Posisi | null>(null);
  const dlg = useRef<HTMLDialogElement>(null);
  const tampil = posisi.filter((p) => (!cabang || p.cabang.includes(cabang)) && (!divisi || p.divisi === divisi));
  const buka = (p: Posisi) => {
    setDetail(p);
    dlg.current?.showModal();
  };

  return (
    <>
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Chips semua="Semua cabang" opsi={[...CABANG]} on={cabang} set={setCabang} />
        <Chips semua="Semua divisi" opsi={[...new Set(posisi.map((p) => p.divisi))]} on={divisi} set={setDivisi} />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {tampil.map((p) => (
          <article key={p.slug} id={p.slug} className="flex scroll-mt-24 flex-col rounded-3xl border border-black/[0.08] bg-white p-6 transition-colors hover:border-black/[0.16]">
            <div className="flex items-center justify-between">
              <Image src="/logo-wordmark.png" alt="Tirtonic" width={110} height={28} className="h-6 w-auto" />
              <button type="button" onClick={() => bagikan(p)} aria-label={`Bagikan lowongan ${p.judul}`} className="rounded-full p-2 text-neutral-500 transition-colors hover:bg-neutral-100 hover:text-neutral-900">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <circle cx="18" cy="5" r="2.5" /><circle cx="6" cy="12" r="2.5" /><circle cx="18" cy="19" r="2.5" /><path d="m8.2 10.8 7.6-4.4M8.2 13.2l7.6 4.4" />
                </svg>
              </button>
            </div>

            <h3 className="mt-8 text-xl font-[650] leading-snug text-neutral-950">{p.judul}</h3>
            <p className="mt-1 text-sm font-[500] text-lime-700">Tirtonic Tennis Store</p>

            <ul className="mb-6 mt-5 space-y-2.5 text-sm text-neutral-600">
              <li className="flex items-center gap-2.5">
                <Ikon d={KOPER} />
                <span>{p.divisi}</span>
                <span className="size-1.5 rounded-full bg-neutral-300" aria-hidden />
                <span>{p.tipe}</span>
              </li>
              <li className="flex items-center gap-2.5"><Ikon d={PIN} />{p.cabang.join(", ")}</li>
              <li className="flex items-center gap-2.5"><Ikon d={JAM} />Batas lamar: {tglBatas(p.batas)}</li>
            </ul>

            <div className="mt-auto grid grid-cols-2 gap-3 border-t border-black/[0.06] pt-5">
              <button type="button" onClick={() => buka(p)} className="rounded-full px-4 py-3 text-sm font-[600] text-neutral-950 transition-colors hover:bg-neutral-100">
                Lihat detail
              </button>
              <Link href={`/career/lamar/${p.slug}`} className="rounded-full bg-neutral-950 px-4 py-3 text-center text-sm font-[600] text-white transition-[background-color,transform] duration-150 hover:bg-neutral-800 active:scale-[0.97]">
                Lamar
              </Link>
            </div>
          </article>
        ))}
        {!tampil.length && <p className="rounded-2xl bg-neutral-50 p-8 text-center text-sm text-neutral-500 sm:col-span-2 lg:col-span-3">Belum ada lowongan untuk filter ini.</p>}
      </div>

      <dialog
        ref={dlg}
        onClick={(e) => e.target === dlg.current && dlg.current?.close()}
        className="m-auto w-[min(640px,calc(100vw-32px))] rounded-3xl p-0 backdrop:bg-black/40"
      >
        {detail && (
          <div className="max-h-[85dvh] space-y-5 overflow-y-auto p-6 sm:p-8">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="text-xl font-[650] text-neutral-950">{detail.judul}</h3>
                <p className="mt-1 text-sm text-neutral-500">{detail.divisi} · {detail.cabang.join(", ")} · {detail.tipe}</p>
              </div>
              <button type="button" onClick={() => dlg.current?.close()} aria-label="Tutup" className="rounded-full p-2 text-neutral-500 hover:bg-neutral-100">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden><path d="M6 6l12 12M18 6 6 18" /></svg>
              </button>
            </div>
            <p className="text-sm">{detail.intro}</p>
            <Daftar judul="Tanggung jawab" isi={detail.tugas} />
            <Daftar judul="Kualifikasi" isi={detail.syarat} />
            {detail.plus.length > 0 && <Daftar judul="Nilai tambah" isi={detail.plus} />}
            <Link href={`/career/lamar/${detail.slug}`} className="inline-flex rounded-full bg-neutral-950 px-6 py-3 text-sm font-[600] text-white hover:bg-neutral-800">
              Lamar sekarang
            </Link>
          </div>
        )}
      </dialog>
    </>
  );
}
