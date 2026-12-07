"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { cariLokasi, cekOngkir, kirimBukti, simpanPengiriman } from "./actions";

type Alamat = { nama: string; telepon: string; alamat: string; kota: string; provinsi: string; kodePos: string };
type Props = {
  kode: string;
  awal: Alamat & { pickup: string };
  alamatLama: Alamat[];
  tersimpan: { kurir: string; ongkir: number; kodeUnik: number; total: number } | null;
  subtotal: number;
  gratisMin: number;
  batas: string;
  rekening: { bank: string; nomor: string }[];
  atasNama: string;
  bukti: string | null;
};

const rp = (n: number) => "Rp" + n.toLocaleString("id-ID");
const CABANG = ["Jogja", "Solo", "Semarang"];

function Salin({ teks, label }: { teks: string; label: string }) {
  const [ok, setOk] = useState(false);
  return (
    <button
      type="button"
      onClick={() => navigator.clipboard.writeText(teks).then(() => { setOk(true); setTimeout(() => setOk(false), 1500); })}
      className="shrink-0 rounded-full border border-neutral-200 px-3 py-1.5 text-xs font-semibold text-neutral-800 hover:bg-neutral-50"
    >
      {ok ? "Disalin ✓" : label}
    </button>
  );
}

export default function FormPesanan(p: Props) {
  const router = useRouter();
  const [edit, setEdit] = useState(!p.tersimpan);
  const [f, setF] = useState<Alamat>({ nama: p.awal.nama, telepon: p.awal.telepon, alamat: p.awal.alamat, kota: p.awal.kota, provinsi: p.awal.provinsi, kodePos: p.awal.kodePos });
  const [pickup, setPickup] = useState(p.awal.pickup);
  const [metode, setMetode] = useState<"kirim" | "ambil">(p.awal.pickup ? "ambil" : "kirim");
  const [q, setQ] = useState("");
  const [lokasi, setLokasi] = useState<{ id: string; label: string }[]>([]);
  const [lokasiId, setLokasiId] = useState("");
  const [rates, setRates] = useState<{ id: string; label: string; cost: number; etd: string | null }[]>([]);
  const [kurirId, setKurirId] = useState("");
  const [err, setErr] = useState("");
  const [busy, start] = useTransition();

  useEffect(() => {
    if (q.trim().length < 3) return setLokasi([]);
    const t = setTimeout(() => cariLokasi(q).then(setLokasi), 350);
    return () => clearTimeout(t);
  }, [q]);

  const dest = lokasiId || (f.kodePos.replace(/\D/g, "").length === 5 ? f.kodePos.replace(/\D/g, "") : "");
  useEffect(() => {
    if (metode !== "kirim" || !dest) return setRates([]);
    setKurirId("");
    cekOngkir(p.kode, dest).then(setRates);
  }, [dest, metode, p.kode]);

  const set = (k: keyof Alamat) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });

  function simpan() {
    setErr("");
    start(async () => {
      const r = await simpanPengiriman(p.kode, { ...f, lokasiId, pickup: metode === "ambil" ? pickup : null, kurirId });
      if (!r.ok) return setErr(r.error);
      setEdit(false);
      router.refresh();
    });
  }

  function unggah(fd: FormData) {
    setErr("");
    start(async () => {
      const r = await kirimBukti(p.kode, fd);
      if (!r.ok) return setErr(r.error);
      router.refresh();
    });
  }

  const pilih = rates.find((r) => r.id === kurirId);
  const ongkirPreview = metode === "ambil" ? 0 : pilih ? (p.subtotal >= p.gratisMin ? 0 : pilih.cost) : null;
  const batas = new Date(p.batas).toLocaleString("id-ID", { timeZone: "Asia/Jakarta", dateStyle: "medium", timeStyle: "short" });

  return (
    <>
      {edit ? (
        <section className="space-y-3 rounded-3xl border border-black/[0.06] bg-white p-5 text-sm">
          <h2 className="font-semibold text-neutral-950">Data penerima & pengiriman</h2>
          <input className="field w-full rounded-xl border border-neutral-200 px-3 py-2.5" placeholder="Nama penerima" value={f.nama} onChange={set("nama")} />
          <input className="field w-full rounded-xl border border-neutral-200 px-3 py-2.5" placeholder="No. HP" inputMode="tel" value={f.telepon} onChange={set("telepon")} />

          <div className="grid grid-cols-2 gap-2">
            {(["kirim", "ambil"] as const).map((m) => (
              <button key={m} type="button" onClick={() => setMetode(m)} className={`rounded-xl border px-3 py-2.5 font-semibold ${metode === m ? "border-neutral-950 bg-neutral-950 text-white" : "border-neutral-200"}`}>
                {m === "kirim" ? "Dikirim kurir" : "Ambil di toko"}
              </button>
            ))}
          </div>

          {metode === "ambil" ? (
            <select value={pickup} onChange={(e) => setPickup(e.target.value)} className="w-full rounded-xl border border-neutral-200 px-3 py-2.5">
              <option value="">Pilih cabang</option>
              {CABANG.map((c) => <option key={c} value={c}>Tirtonic {c}</option>)}
            </select>
          ) : (
            <>
              {p.alamatLama.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-xs text-neutral-500">Alamat tersimpan</p>
                  {p.alamatLama.map((a, i) => (
                    <button key={i} type="button" onClick={() => setF(a)} className="block w-full rounded-xl border border-neutral-200 px-3 py-2 text-left text-xs hover:bg-neutral-50">
                      <b>{a.nama}</b> · {a.alamat}, {a.kota} {a.kodePos}
                    </button>
                  ))}
                </div>
              )}
              <textarea className="w-full rounded-xl border border-neutral-200 px-3 py-2.5" rows={2} placeholder="Alamat lengkap (jalan, nomor, RT/RW)" value={f.alamat} onChange={set("alamat")} />
              <div className="relative">
                <input className="w-full rounded-xl border border-neutral-200 px-3 py-2.5" placeholder="Cari kelurahan / kecamatan" value={q} onChange={(e) => { setQ(e.target.value); setLokasiId(""); }} />
                {lokasi.length > 0 && !lokasiId && (
                  <ul className="absolute z-10 mt-1 max-h-56 w-full overflow-auto rounded-xl border border-neutral-200 bg-white shadow-lg">
                    {lokasi.map((l) => (
                      <li key={l.id}>
                        <button type="button" className="w-full px-3 py-2 text-left text-xs hover:bg-neutral-50" onClick={() => {
                          setLokasiId(l.id); setQ(l.label); setLokasi([]);
                          const parts = l.label.split(",").map((x) => x.trim());
                          setF((x) => ({ ...x, kota: x.kota || parts[parts.length - 2] || "", provinsi: x.provinsi || parts[parts.length - 1] || "" }));
                        }}>{l.label}</button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input className="rounded-xl border border-neutral-200 px-3 py-2.5" placeholder="Kota / kabupaten" value={f.kota} onChange={set("kota")} />
                <input className="rounded-xl border border-neutral-200 px-3 py-2.5" placeholder="Provinsi" value={f.provinsi} onChange={set("provinsi")} />
              </div>
              <input className="w-full rounded-xl border border-neutral-200 px-3 py-2.5" placeholder="Kode pos (5 angka)" inputMode="numeric" maxLength={5} value={f.kodePos} onChange={set("kodePos")} />
              {rates.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-xs text-neutral-500">Pilih kurir</p>
                  {rates.map((r) => (
                    <label key={r.id} className={`flex cursor-pointer items-center justify-between rounded-xl border px-3 py-2.5 ${kurirId === r.id ? "border-neutral-950" : "border-neutral-200"}`}>
                      <span><input type="radio" name="kurir" className="mr-2" checked={kurirId === r.id} onChange={() => setKurirId(r.id)} />{r.label}{r.etd ? ` · ${r.etd}` : ""}</span>
                      <b>{rp(r.cost)}</b>
                    </label>
                  ))}
                </div>
              )}
            </>
          )}

          {ongkirPreview != null && (
            <p className="text-xs text-neutral-500">
              Ongkir {ongkirPreview === 0 && metode === "kirim" ? "GRATIS (belanja ≥ " + rp(p.gratisMin) + ")" : rp(ongkirPreview)} · kode unik & total dihitung setelah disimpan
            </p>
          )}
          {err && <p className="rounded-xl bg-red-50 px-3 py-2 text-xs text-red-700">{err}</p>}
          <button type="button" disabled={busy} onClick={simpan} className="w-full rounded-full bg-neutral-950 px-4 py-3 font-semibold text-white disabled:opacity-50">
            {busy ? "Menyimpan…" : "Simpan & lihat total transfer"}
          </button>
        </section>
      ) : (
        p.tersimpan && (
          <>
            <section className="space-y-2 rounded-3xl border border-black/[0.06] bg-white p-5 text-sm">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-semibold text-neutral-950">{f.nama} · {f.telepon}</p>
                  <p className="text-neutral-600">{p.tersimpan.kurir === "Ambil di toko" ? `Ambil di Tirtonic ${pickup}` : `${f.alamat}, ${f.kota}, ${f.provinsi} ${f.kodePos}`}</p>
                  <p className="text-neutral-500">{p.tersimpan.kurir}</p>
                </div>
                <button type="button" onClick={() => setEdit(true)} className="shrink-0 text-xs font-semibold underline">Ubah</button>
              </div>
              <div className="space-y-1 border-t border-neutral-100 pt-3">
                <p className="flex justify-between"><span className="text-neutral-500">Subtotal</span>{rp(p.subtotal)}</p>
                <p className="flex justify-between"><span className="text-neutral-500">Ongkir</span>{p.tersimpan.ongkir ? rp(p.tersimpan.ongkir) : p.tersimpan.kurir === "Ambil di toko" ? "—" : "Gratis"}</p>
                <p className="flex justify-between"><span className="text-neutral-500">Kode unik</span>−{rp(p.tersimpan.kodeUnik)}</p>
              </div>
              <div className="rounded-2xl bg-neutral-950 p-4 text-white">
                <p className="text-xs text-neutral-400">Total transfer</p>
                <div className="mt-1 flex items-center justify-between gap-3">
                  <p className="text-3xl font-bold tabular-nums">{rp(p.tersimpan.total)}</p>
                  <button type="button" onClick={() => navigator.clipboard.writeText(String(p.tersimpan!.total))} className="rounded-full bg-lime-300 px-3 py-1.5 text-xs font-bold text-neutral-950">Salin nominal</button>
                </div>
                <p className="mt-2 text-xs text-neutral-300">Transfer sesuai nominal persis agar terverifikasi otomatis. Batas bayar {batas} WIB.</p>
              </div>
            </section>

            <section className="space-y-2 rounded-3xl border border-black/[0.06] bg-white p-5 text-sm">
              <h2 className="font-semibold text-neutral-950">Transfer ke salah satu rekening</h2>
              {p.rekening.map((r) => (
                <div key={r.bank} className="flex items-center justify-between gap-3 rounded-xl border border-neutral-100 px-3 py-2.5">
                  <div>
                    <p className="text-xs text-neutral-500">{r.bank} · a.n. {p.atasNama}</p>
                    <p className="font-semibold tabular-nums">{r.nomor}</p>
                  </div>
                  <Salin teks={r.nomor} label="Salin" />
                </div>
              ))}
            </section>

            <section className="space-y-2 rounded-3xl border border-black/[0.06] bg-white p-5 text-sm">
              <h2 className="font-semibold text-neutral-950">Sudah transfer? (opsional)</h2>
              {p.bukti === "dikirim" ? (
                <p className="text-neutral-600">Bukti transfer sudah kami terima. Tim kami sedang memverifikasi.</p>
              ) : (
                <>
                  {p.bukti?.startsWith("ditolak") && <p className="rounded-xl bg-red-50 px-3 py-2 text-xs text-red-700">Bukti sebelumnya {p.bukti}. Silakan unggah ulang.</p>}
                  <form action={unggah} className="flex flex-col gap-2">
                    <input type="file" name="bukti" accept="image/*,application/pdf" className="text-xs" />
                    <button disabled={busy} className="rounded-full border border-neutral-950 px-4 py-2.5 font-semibold disabled:opacity-50">{busy ? "Mengunggah…" : "Unggah bukti transfer"}</button>
                  </form>
                </>
              )}
              {err && <p className="rounded-xl bg-red-50 px-3 py-2 text-xs text-red-700">{err}</p>}
            </section>
          </>
        )
      )}
    </>
  );
}
