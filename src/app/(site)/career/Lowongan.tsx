"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { CABANG, type Posisi } from "@/lib/karier-info";
import { Ikon, KOPER, PIN, JAM, Kuota, tglBatas } from "./meta";
import { penuh } from "@/lib/kuota";
import Bagikan from "./Bagikan";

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

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {tampil.map((p) => (
          <article key={p.slug} id={p.slug} className="flex scroll-mt-24 flex-col rounded-3xl border border-black/[0.08] bg-white p-6 transition-colors hover:border-black/[0.16]">
            <div className="flex items-center justify-between">
              <Image src="/logo-wordmark.png" alt="Tirtonic" width={110} height={28} className="h-6 w-auto" />
              <Bagikan slug={p.slug} judul={p.judul} />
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
              <li className="flex"><Kuota kuota={p.kuota} pelamar={p.pelamar} /></li>
            </ul>

            <div className="mt-auto grid grid-cols-2 gap-3 border-t border-black/[0.06] pt-5">
              <Link href={`/career/${p.slug}`} className="rounded-full px-4 py-3 text-center text-sm font-[600] text-neutral-950 transition-colors hover:bg-neutral-100">
                Lihat detail
              </Link>
              {penuh(p) ? (
                <span className="rounded-full bg-neutral-100 px-4 py-3 text-center text-sm font-[600] text-neutral-400">Kuota penuh</span>
              ) : (
                <Link href={`/career/lamar/${p.slug}`} className="rounded-full bg-neutral-950 px-4 py-3 text-center text-sm font-[600] text-white transition-[background-color,transform] duration-150 hover:bg-neutral-800 active:scale-[0.97]">
                  Lamar
                </Link>
              )}
            </div>
          </article>
        ))}
        {!tampil.length && <p className="rounded-2xl bg-neutral-50 p-8 text-center text-sm text-neutral-500 sm:col-span-2 lg:col-span-3">Belum ada lowongan untuk filter ini.</p>}
      </div>

    </>
  );
}
