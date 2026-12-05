"use client";

import Link from "next/link";
import { useState } from "react";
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

export default function Lowongan({ posisi }: { posisi: Posisi[] }) {
  const [cabang, setCabang] = useState("");
  const [divisi, setDivisi] = useState("");
  const tampil = posisi.filter((p) => (!cabang || p.cabang.includes(cabang)) && (!divisi || p.divisi === divisi));

  return (
    <>
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Chips semua="Semua cabang" opsi={[...CABANG]} on={cabang} set={setCabang} />
        <Chips semua="Semua divisi" opsi={[...new Set(posisi.map((p) => p.divisi))]} on={divisi} set={setDivisi} />
      </div>

      <div className="space-y-3">
        {tampil.map((p) => (
          <details key={p.slug} className="group rounded-2xl border border-black/[0.08] bg-white transition-colors open:border-black/[0.16]">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 p-5 sm:p-6 [&::-webkit-details-marker]:hidden">
              <div className="min-w-0">
                <h3 className="text-lg font-[600] text-neutral-950">{p.judul}</h3>
                <p className="mt-1 text-sm text-neutral-500">{p.divisi} · {p.cabang.join(", ")} · {p.tipe}</p>
              </div>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 text-neutral-400 transition-transform duration-200 group-open:rotate-180" aria-hidden><path d="m6 9 6 6 6-6" /></svg>
            </summary>
            <div className="space-y-5 border-t border-black/[0.06] px-5 pb-6 pt-5 sm:px-6">
              <p>{p.intro}</p>
              <div className="grid gap-5 sm:grid-cols-2">
                <Daftar judul="Tanggung jawab" isi={p.tugas} />
                <div className="space-y-5">
                  <Daftar judul="Kualifikasi" isi={p.syarat} />
                  <Daftar judul="Nilai tambah" isi={p.plus} />
                </div>
              </div>
              <Link href={`/career/lamar/${p.slug}`} className="inline-flex rounded-full bg-neutral-950 px-6 py-3 text-sm font-[600] text-white transition-[background-color,transform] duration-150 hover:bg-neutral-800 active:scale-[0.97]">
                Lamar sekarang
              </Link>
            </div>
          </details>
        ))}
        {!tampil.length && <p className="rounded-2xl bg-neutral-50 p-8 text-center text-sm text-neutral-500">Belum ada lowongan untuk filter ini.</p>}
      </div>
    </>
  );
}
