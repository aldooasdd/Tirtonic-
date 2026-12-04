"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { rupiah } from "@/lib/format";
import { ambilOpsiTukar, kirimTukar } from "@/app/riwayat/tukar-ukuran-actions";
import type { Opsi } from "@/lib/tukar-ukuran";

// Tombol "Tukar Ukuran" + popup: pilih produk sekategori & ukuran, lihat selisih, ajukan (bayar selisih kalau lebih mahal).
export default function TukarUkuran({ orderId, itemId, phone, nama }: { orderId: string; itemId: string; phone: string; nama: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<{ lamaHarga: number; kategori: string; opsi: Opsi[] } | null>(null);
  const [err, setErr] = useState("");
  const [q, setQ] = useState("");
  const [pid, setPid] = useState<string | null>(null);
  const [vid, setVid] = useState<string | null | undefined>(undefined); // undefined = belum pilih
  const [alasan, setAlasan] = useState("");
  const [pending, start] = useTransition();

  const buka = () => {
    setOpen(true);
    setErr("");
    if (!data)
      start(async () => {
        const r = await ambilOpsiTukar(orderId, itemId, phone);
        if (r.ok) setData(r);
        else setErr(r.error);
      });
  };
  // Kunci scroll halaman selama popup terbuka.
  useEffect(() => {
    if (!open) return;
    const o = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = o; };
  }, [open]);
  const list = useMemo(() => (data?.opsi ?? []).filter((p) => p.nama.toLowerCase().includes(q.toLowerCase())), [data, q]);
  const prod = data?.opsi.find((p) => p.id === pid);
  const v = prod?.varian.find((x) => x.id === vid);
  const selisih = v && data ? v.harga - data.lamaHarga : 0;

  const ajukan = () =>
    start(async () => {
      if (!prod || !v) return;
      const r = await kirimTukar({ orderId, itemId, phone, productId: prod.id, variantId: v.id, alasan });
      if (!r.ok) return setErr(r.error);
      if (r.paymentUrl) window.location.href = r.paymentUrl;
      else {
        setOpen(false);
        router.refresh();
      }
    });

  return (
    <>
      <button type="button" onClick={buka} className="rounded-full border border-primary px-4 py-1.5 text-xs font-semibold text-primary hover:bg-primary/5">
        Tukar Ukuran
      </button>
      {/* Portal ke body: kartu pesanan pakai backdrop-filter (glass-card) yang bikin `fixed` terkurung di dalam kartu. */}
      {open && createPortal(
        <div className="fixed inset-0 z-[100] flex items-end justify-center bg-slate-900/50 sm:items-center sm:p-4" onClick={() => !pending && setOpen(false)}>
          <div role="dialog" aria-modal="true" aria-label="Tukar Ukuran" className="flex max-h-[88dvh] w-full max-w-md flex-col rounded-t-3xl bg-white px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-3 shadow-2xl sm:rounded-3xl sm:pt-5" onClick={(e) => e.stopPropagation()}>
            <span aria-hidden className="mx-auto mb-3 h-1 w-10 rounded-full bg-slate-200 sm:hidden" />
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-base font-bold text-slate-900">Tukar Ukuran</p>
                <p className="mt-0.5 line-clamp-2 text-xs text-slate-500">{nama}{data ? ` · ${rupiah(data.lamaHarga)}` : ""}</p>
              </div>
              <button type="button" onClick={() => setOpen(false)} aria-label="Tutup" className="-mr-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-lg leading-none text-slate-500 hover:bg-slate-200">×</button>
            </div>
            {data && <p className="mt-3 rounded-xl bg-slate-50 px-3 py-2 text-[11px] leading-relaxed text-slate-500">Pilih pengganti kategori <b className="font-semibold text-slate-700">{data.kategori}</b>. Lebih mahal: bayar selisih. Lebih murah: sisa harga hangus. Ongkir kirim pengganti gratis.</p>}

            {!data && !err && <p className="py-10 text-center text-sm text-slate-400">Memuat produk…</p>}
            {data && !prod && (
              <>
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari produk" className="mt-3 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-base outline-none focus:border-primary focus:bg-white sm:text-sm" />
                <ul className="-mx-2 mt-2 min-h-0 flex-1 space-y-0.5 overflow-y-auto overscroll-contain">
                  {list.map((p) => (
                    <li key={p.id}>
                      <button type="button" onClick={() => { setPid(p.id); setVid(p.varian.length === 1 && !p.varian[0].id ? null : undefined); }} className="flex w-full items-center gap-3 rounded-xl p-2 text-left text-sm hover:bg-slate-50 active:bg-slate-100">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        {p.gambar ? <img src={p.gambar} alt="" className="h-12 w-12 shrink-0 rounded-lg object-cover" /> : <span className="h-12 w-12 shrink-0 rounded-lg bg-slate-100" />}
                        <span className="min-w-0 flex-1">
                          <span className="line-clamp-2 text-slate-800">{p.nama}</span>
                          <span className="mt-0.5 block text-xs font-semibold text-slate-500">{rupiah(Math.min(...p.varian.map((x) => x.harga)))}</span>
                        </span>
                      </button>
                    </li>
                  ))}
                  {!list.length && <li className="py-8 text-center text-xs text-slate-400">Tidak ada produk tersedia.</li>}
                </ul>
              </>
            )}
            {prod && (
              <div className="mt-3 min-h-0 flex-1 overflow-y-auto overscroll-contain">
                <div className="flex items-center gap-3 rounded-2xl border border-slate-200 p-2.5">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {prod.gambar ? <img src={prod.gambar} alt="" className="h-12 w-12 shrink-0 rounded-lg object-cover" /> : <span className="h-12 w-12 shrink-0 rounded-lg bg-slate-100" />}
                  <p className="line-clamp-2 min-w-0 flex-1 text-sm font-semibold text-slate-800">{prod.nama}</p>
                  <button type="button" onClick={() => { setPid(null); setVid(undefined); }} className="shrink-0 rounded-full px-2 py-1 text-xs font-semibold text-primary hover:bg-primary/5">Ganti</button>
                </div>
                {prod.varian[0].id && (
                  <div className="mt-3">
                  <p className="mb-2 text-xs font-semibold text-slate-500">Pilih ukuran / varian</p>
                  <div className="flex flex-wrap gap-2">
                    {prod.varian.map((x) => (
                      <button key={x.id} type="button" onClick={() => setVid(x.id)} className={`min-w-[3rem] rounded-xl border px-3 py-2 text-xs font-medium transition ${vid === x.id ? "border-primary bg-primary text-white" : "border-slate-200 text-slate-700 hover:border-slate-400"}`}>
                        {x.label}
                      </button>
                    ))}
                  </div>
                  </div>
                )}
                {v && (
                  <div className="mt-4 space-y-1.5 rounded-2xl bg-slate-50 p-3.5 text-xs tabular-nums">
                    <p className="flex justify-between"><span className="text-slate-500">Harga pengganti</span><b className="text-slate-800">{rupiah(v.harga)}</b></p>
                    <p className="flex justify-between"><span className="text-slate-500">Harga barang lama</span><b className="text-slate-800">{rupiah(data!.lamaHarga)}</b></p>
                    {selisih > 0 ? (
                      <p className="flex justify-between border-t border-slate-200 pt-2 text-sm"><span className="font-semibold text-slate-800">Bayar selisih</span><b className="text-primary">{rupiah(selisih)}</b></p>
                    ) : (
                      <p className="border-t border-slate-200 pt-2 text-slate-500">{selisih < 0 ? `Sisa ${rupiah(-selisih)} hangus (tidak dikembalikan).` : "Tanpa biaya tambahan."}</p>
                    )}
                  </div>
                )}
                <textarea value={alasan} onChange={(e) => setAlasan(e.target.value)} rows={2} maxLength={300} placeholder="Alasan tukar (opsional)" className="mt-3 w-full resize-none rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-base outline-none focus:border-primary focus:bg-white sm:text-sm" />
              </div>
            )}
            {err && <p className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-xs text-red-600">{err}</p>}
            {prod && (
              <button type="button" disabled={!v || pending} onClick={ajukan} className="mt-4 w-full shrink-0 rounded-full bg-primary px-4 py-3 text-sm font-semibold text-white transition active:scale-[0.98] disabled:opacity-40">
                {pending ? "Memproses…" : selisih > 0 ? `Ajukan & bayar ${rupiah(selisih)}` : "Ajukan tukar"}
              </button>
            )}
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
