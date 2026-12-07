"use client";

import { useState, useTransition } from "react";
import { kirimRefund } from "@/app/riwayat/tukar-ukuran-actions";
import { BANK, EWALLET } from "@/lib/refund-opsi";

const inp = "w-full rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-base outline-none focus:border-gray-900";

/** Form pengajuan refund (tombol dibuka admin). otomatis = dana balik ke metode bayar asal, tanpa isi rekening. */
export default function RefundForm({ orderId, phone, otomatis, metode, sampai }: { orderId: string; phone: string; otomatis: boolean; metode: string | null; sampai: string }) {
  const [buka, setBuka] = useState(false);
  const [jenis, setJenis] = useState<"BANK" | "EWALLET">("BANK");
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();

  if (!buka)
    return (
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-gray-200 bg-gray-50 p-3 text-xs">
        <span className="text-gray-600">Refund dibuka sampai {sampai}</span>
        <button type="button" onClick={() => setBuka(true)} className="rounded-full bg-gray-900 px-4 py-1.5 font-semibold text-white">Ajukan refund</button>
      </div>
    );

  const kirim = (f: FormData) =>
    start(async () => {
      setErr("");
      const r = await kirimRefund({ orderId, phone, alasan: String(f.get("alasan") ?? ""), jenis, nama: String(f.get("nama") ?? ""), nomor: String(f.get("nomor") ?? ""), pemilik: String(f.get("pemilik") ?? "") });
      if (!r.ok) setErr(r.error);
    });

  return (
    <form action={kirim} className="mt-3 space-y-3 rounded-xl border border-gray-200 bg-white p-4 text-sm">
      <p className="font-semibold text-gray-900">Ajukan refund</p>
      <label className="block text-xs font-medium text-gray-600">
        Alasan
        <textarea name="alasan" required minLength={5} rows={3} className={`mt-1 ${inp}`} />
      </label>
      {otomatis ? (
        <p className="rounded-lg bg-gray-50 p-3 text-xs text-gray-600">Dana dikembalikan ke metode pembayaran yang Anda gunakan ({metode ?? "-"}) setelah disetujui.</p>
      ) : (
        <>
          <div className="flex gap-1.5">
            {(["BANK", "EWALLET"] as const).map((j) => (
              <button key={j} type="button" onClick={() => setJenis(j)} className={`flex-1 rounded-full px-3 py-2 text-xs font-semibold ${jenis === j ? "bg-gray-900 text-white" : "bg-gray-100 text-gray-600"}`}>
                {j === "BANK" ? "Rekening bank" : "E-wallet"}
              </button>
            ))}
          </div>
          <label className="block text-xs font-medium text-gray-600">
            {jenis === "BANK" ? "Bank" : "E-wallet"}
            <select key={jenis} name="nama" required defaultValue="" className={`mt-1 ${inp}`}>
              <option value="" disabled>Pilih</option>
              {(jenis === "BANK" ? BANK : EWALLET).map((x) => <option key={x}>{x}</option>)}
            </select>
          </label>
          <label className="block text-xs font-medium text-gray-600">
            {jenis === "BANK" ? "Nomor rekening" : "Nomor HP e-wallet"}
            <input name="nomor" required inputMode="numeric" className={`mt-1 ${inp}`} />
          </label>
          <label className="block text-xs font-medium text-gray-600">
            Nama pemilik {jenis === "BANK" ? "rekening" : "akun"}
            <input name="pemilik" required className={`mt-1 ${inp}`} />
          </label>
        </>
      )}
      {err && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{err}</p>}
      <div className="flex gap-2">
        <button type="button" onClick={() => setBuka(false)} className="rounded-full border px-4 py-2 text-xs text-gray-600">Batal</button>
        <button disabled={pending} className="flex-1 rounded-full bg-gray-900 px-4 py-2 text-xs font-semibold text-white disabled:opacity-60">{pending ? "Mengirim…" : "Kirim pengajuan"}</button>
      </div>
    </form>
  );
}
