"use client";

import { useState, useTransition } from "react";
import { adminKirimTukar, adminTerimaTukar, adminTolakTukar } from "@/app/dashboard/tukar-ukuran/actions";

export default function TukarRowActions({ id, status }: { id: string; status: string }) {
  const [pending, start] = useTransition();
  const [resi, setResi] = useState("");
  const [kurir, setKurir] = useState("");
  const [err, setErr] = useState("");
  const run = (fn: () => Promise<string | null>) => start(async () => setErr((await fn()) ?? ""));
  const b = "rounded-md border px-3 py-1.5 text-xs font-semibold transition disabled:opacity-50";
  const tolak = () => {
    const a = prompt("Alasan ditolak (dikirim ke pembeli via WA):");
    if (a !== null) run(() => adminTolakTukar(id, a));
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      {status === "DIAJUKAN" && (
        <button disabled={pending} onClick={() => confirm("Barang lama sudah sampai di toko & kondisinya OK? Stok barang lama akan dikembalikan.") && run(() => adminTerimaTukar(id))} className={`${b} border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100`}>
          Barang lama diterima
        </button>
      )}
      {status === "DITERIMA" && (
        <>
          <input value={kurir} onChange={(e) => setKurir(e.target.value)} placeholder="Kurir" className="w-24 rounded-md border px-2 py-1.5 text-xs" />
          <input value={resi} onChange={(e) => setResi(e.target.value)} placeholder="No. resi pengganti" className="w-40 rounded-md border px-2 py-1.5 text-xs" />
          <button disabled={pending || !resi.trim()} onClick={() => run(() => adminKirimTukar(id, resi, kurir))} className={`${b} border-blue-300 bg-blue-50 text-blue-700 hover:bg-blue-100`}>
            Kirim pengganti
          </button>
        </>
      )}
      {(status === "DIAJUKAN" || status === "BAYAR") && (
        <button disabled={pending} onClick={tolak} className={`${b} text-gray-500 hover:border-red-400 hover:text-red-600`}>
          Tolak
        </button>
      )}
      {err && <span className="text-xs text-red-600">{err}</span>}
    </div>
  );
}
