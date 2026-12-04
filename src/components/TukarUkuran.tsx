"use client";

import { useMemo, useState, useTransition } from "react";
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
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center" onClick={() => !pending && setOpen(false)}>
          <div className="flex max-h-[90vh] w-full max-w-md flex-col rounded-t-2xl bg-white p-4 sm:rounded-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-bold text-gray-900">Tukar Ukuran</p>
                <p className="text-xs text-gray-500">{nama}{data ? ` · ${rupiah(data.lamaHarga)}` : ""}</p>
              </div>
              <button type="button" onClick={() => setOpen(false)} aria-label="Tutup" className="text-xl leading-none text-gray-400">×</button>
            </div>
            {data && <p className="mt-2 rounded-lg bg-gray-50 p-2 text-[11px] text-gray-500">Pilih pengganti kategori {data.kategori}. Lebih mahal → bayar selisih. Lebih murah → sisa harga hangus. Ongkir kirim pengganti gratis.</p>}

            {!data && !err && <p className="py-8 text-center text-sm text-gray-400">Memuat…</p>}
            {data && !prod && (
              <>
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari produk…" className="mt-3 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none focus:border-primary" />
                <ul className="mt-2 flex-1 space-y-1 overflow-y-auto">
                  {list.map((p) => (
                    <li key={p.id}>
                      <button type="button" onClick={() => { setPid(p.id); setVid(p.varian.length === 1 && !p.varian[0].id ? null : undefined); }} className="flex w-full items-center gap-3 rounded-lg p-2 text-left text-sm hover:bg-gray-50">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        {p.gambar ? <img src={p.gambar} alt="" className="h-10 w-10 rounded object-cover" /> : <span className="h-10 w-10 rounded bg-gray-100" />}
                        <span className="min-w-0 flex-1">
                          <span className="line-clamp-2 text-gray-800">{p.nama}</span>
                          <span className="text-xs text-gray-500">{rupiah(Math.min(...p.varian.map((x) => x.harga)))}</span>
                        </span>
                      </button>
                    </li>
                  ))}
                  {!list.length && <li className="py-6 text-center text-xs text-gray-400">Tidak ada produk tersedia.</li>}
                </ul>
              </>
            )}
            {prod && (
              <div className="mt-3 flex-1 overflow-y-auto">
                <button type="button" onClick={() => { setPid(null); setVid(undefined); }} className="text-xs text-primary">← Ganti produk</button>
                <p className="mt-1 text-sm font-semibold text-gray-800">{prod.nama}</p>
                {prod.varian[0].id && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {prod.varian.map((x) => (
                      <button key={x.id} type="button" onClick={() => setVid(x.id)} className={`rounded-lg border px-3 py-1.5 text-xs ${vid === x.id ? "border-primary bg-primary text-white" : "border-gray-300 text-gray-700"}`}>
                        {x.label}
                      </button>
                    ))}
                  </div>
                )}
                {v && (
                  <div className="mt-3 space-y-1 rounded-lg bg-gray-50 p-3 text-xs">
                    <p className="flex justify-between"><span className="text-gray-500">Harga pengganti</span><b>{rupiah(v.harga)}</b></p>
                    <p className="flex justify-between"><span className="text-gray-500">Harga barang lama</span><b>{rupiah(data!.lamaHarga)}</b></p>
                    {selisih > 0 ? (
                      <p className="flex justify-between border-t pt-1 text-sm"><span>Bayar selisih</span><b className="text-primary">{rupiah(selisih)}</b></p>
                    ) : (
                      <p className="border-t pt-1 text-gray-500">{selisih < 0 ? `Sisa ${rupiah(-selisih)} hangus (tidak dikembalikan).` : "Tanpa biaya tambahan."}</p>
                    )}
                  </div>
                )}
                <textarea value={alasan} onChange={(e) => setAlasan(e.target.value)} rows={2} maxLength={300} placeholder="Alasan tukar (opsional)…" className="mt-3 w-full rounded-lg border border-gray-300 px-3 py-2 text-xs outline-none focus:border-primary" />
              </div>
            )}
            {err && <p className="mt-2 text-xs text-red-600">{err}</p>}
            {prod && (
              <button type="button" disabled={!v || pending} onClick={ajukan} className="mt-3 w-full rounded-full bg-primary px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">
                {pending ? "Memproses…" : selisih > 0 ? `Ajukan & bayar ${rupiah(selisih)}` : "Ajukan tukar"}
              </button>
            )}
          </div>
        </div>
      )}
    </>
  );
}
