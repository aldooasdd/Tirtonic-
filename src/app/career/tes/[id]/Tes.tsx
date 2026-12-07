"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { SoalPublik } from "@/lib/karier";
import { kirimTes } from "@/app/career/actions";

const BAGIAN: Record<string, string> = { A: "Situasi kerja", B: "Hitungan dasar", C: "Pengetahuan tenis", D: "Soal posisi", E: "Gaya kerja", K: "Karakter", P: "Situasi kerja" };
const SKALA = ["Sangat tidak sesuai", "Tidak sesuai", "Netral", "Sesuai", "Sangat sesuai"];

type Jw = Record<string, string | number>;

export default function Tes({ id, nama, posisi, soal, batas }: { id: string; nama: string; posisi: string; soal: SoalPublik[]; batas: number }) {
  const KEY = `karier-tes-${id}`;
  const [jw, setJw] = useState<Jw>({});
  const [i, setI] = useState(0); // soal.length = layar periksa & kirim
  const [sisa, setSisa] = useState(() => batas - Date.now());
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();
  const terkirim = useRef(false);
  const router = useRouter();

  useEffect(() => {
    try { const s = JSON.parse(localStorage.getItem(KEY) || "null"); if (s) { setJw(s.jw ?? {}); setI(Math.min(s.i ?? 0, soal.length)); } } catch {}
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify({ jw, i })); } catch {} }, [jw, i, KEY]);

  const kirim = (data: Jw) => {
    if (terkirim.current) return;
    terkirim.current = true;
    start(async () => {
      const r = await kirimTes(id, data).catch(() => ({ error: "Koneksi terputus. Coba kirim lagi." }));
      if (r?.error) { terkirim.current = false; setErr(r.error); }
      else {
        try { localStorage.removeItem(KEY); } catch {}
        router.replace("/career/terkirim");
      }
    });
  };

  // Waktu habis → jawaban yang ada dikirim otomatis.
  const jwRef = useRef(jw);
  jwRef.current = jw;
  useEffect(() => {
    const t = setInterval(() => {
      const s = batas - Date.now();
      setSisa(s);
      if (s <= 0) { clearInterval(t); kirim(jwRef.current); }
    }, 1000);
    return () => clearInterval(t);
  }, [batas]); // eslint-disable-line react-hooks/exhaustive-deps

  const s = soal[i];
  const jawab = (v: string | number, lanjut = true) => {
    setJw((x) => ({ ...x, [s.id]: v }));
    if (lanjut) setTimeout(() => setI((n) => Math.min(n + 1, soal.length)), 220);
  };
  const terjawab = soal.filter((q) => jw[q.id] !== undefined && jw[q.id] !== "").length;
  const mm = Math.max(0, Math.floor(sisa / 60_000));
  const ss = Math.max(0, Math.floor((sisa % 60_000) / 1000));

  return (
    <div className="min-h-screen bg-neutral-50 pb-24">
      <header className="sticky top-0 z-20 border-b border-black/[0.06] bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-xl items-center justify-between gap-4 px-4 py-3">
          <div className="min-w-0">
            <p className="truncate text-sm font-[600] text-neutral-950">Assessment {posisi}</p>
            <p className="text-xs tabular-nums text-neutral-500">{terjawab} dari {soal.length} terjawab</p>
          </div>
          <span className={`rounded-full px-3 py-1 font-mono text-sm tabular-nums ${sisa < 120_000 ? "bg-red-50 text-red-700" : "bg-neutral-100 text-neutral-800"}`}>
            {String(mm).padStart(2, "0")}:{String(ss).padStart(2, "0")}
          </span>
        </div>
        <div className="h-1 bg-neutral-100"><div className="h-full bg-lime-400 transition-all duration-300" style={{ width: `${(Math.min(i, soal.length) / soal.length) * 100}%` }} /></div>
      </header>

      <main className="mx-auto max-w-xl px-4 pt-8">
        {i === 0 && !terjawab && <p className="mb-6 text-sm text-neutral-600">Halo {nama}, tidak ada jawaban benar atau salah. Pilih yang paling mirip dengan cara Anda bekerja sehari-hari. Jawaban tersimpan otomatis di perangkat ini.</p>}

        {s ? (
          <div key={s.id}>
            <p className="text-xs font-[600] uppercase tracking-wider text-neutral-500">
              {BAGIAN[s.bagian]} <span className="font-[400] normal-case tracking-normal text-neutral-400">· soal {i + 1} dari {soal.length}</span>
            </p>
            <h1 className="mt-3 text-xl font-[600] leading-snug text-neutral-950">{s.q}</h1>
            {s.skala && <p className="mt-1 text-sm text-neutral-500">Seberapa sesuai pernyataan ini dengan diri Anda?</p>}

            <div className="mt-6 space-y-2.5">
              {s.opsi?.map((o) => (
                <button key={o.k} type="button" onClick={() => jawab(o.k)} className={`w-full rounded-2xl border px-5 py-4 text-left text-[15px] transition active:scale-[0.99] ${jw[s.id] === o.k ? "border-neutral-950 bg-neutral-950 text-white" : "border-black/10 bg-white text-neutral-800 hover:border-neutral-400"}`}>
                  {o.t}
                </button>
              ))}
              {s.skala && SKALA.map((l, n) => (
                <button key={l} type="button" onClick={() => jawab(n + 1)} className={`flex w-full items-center gap-4 rounded-2xl border px-5 py-3.5 text-left text-[15px] transition active:scale-[0.99] ${jw[s.id] === n + 1 ? "border-neutral-950 bg-neutral-950 text-white" : "border-black/10 bg-white text-neutral-800 hover:border-neutral-400"}`}>
                  <span className="font-mono text-sm tabular-nums opacity-60">{n + 1}</span>{l}
                </button>
              ))}
              {s.isian && (
                <>
                  <textarea value={String(jw[s.id] ?? "")} onChange={(e) => jawab(e.target.value, false)} rows={6} maxLength={2000} placeholder="Tulis jawaban Anda" className="w-full rounded-2xl border border-black/10 bg-white p-4 text-base outline-none focus:border-neutral-900" />
                  <button type="button" onClick={() => setI(i + 1)} className="w-full rounded-full bg-neutral-950 px-6 py-3.5 text-sm font-[700] text-white">Lanjut</button>
                </>
              )}
            </div>

            <div className="mt-8 flex justify-between text-sm">
              <button type="button" disabled={i === 0} onClick={() => setI(i - 1)} className="text-neutral-500 hover:text-neutral-900 disabled:opacity-30">Sebelumnya</button>
              <button type="button" onClick={() => setI(i + 1)} className="text-neutral-500 hover:text-neutral-900">{jw[s.id] === undefined ? "Lewati" : "Berikutnya"}</button>
            </div>
          </div>
        ) : (
          <div>
            <h1 className="text-2xl font-[700] text-neutral-950">Periksa jawaban</h1>
            <p className="mt-1 text-sm text-neutral-600">
              {terjawab === soal.length ? "Semua soal sudah terjawab." : `${soal.length - terjawab} soal belum terjawab. Ketuk nomornya untuk menjawab.`} Jawaban tidak dapat diubah setelah dikirim.
            </p>
            <div className="mt-6 grid grid-cols-8 gap-2">
              {soal.map((q, n) => {
                const ok = jw[q.id] !== undefined && jw[q.id] !== "";
                return (
                  <button key={q.id} type="button" onClick={() => setI(n)} className={`aspect-square rounded-xl text-sm font-[600] tabular-nums ${ok ? "bg-neutral-950 text-white" : "border border-dashed border-neutral-300 bg-white text-neutral-500"}`}>{n + 1}</button>
                );
              })}
            </div>
            {err && <p role="alert" className="mt-6 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{err}</p>}
            <button type="button" disabled={pending} onClick={() => kirim(jw)} className="mt-8 w-full rounded-full bg-lime-300 px-6 py-3.5 text-sm font-[700] text-neutral-950 transition hover:bg-lime-200 active:scale-[0.98] disabled:opacity-60">
              {pending ? "Mengirim…" : "Kirim jawaban"}
            </button>
          </div>
        )}
      </main>
    </div>
  );
}
