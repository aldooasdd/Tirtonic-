import { redirect } from "next/navigation";
import Link from "next/link";
import { isAuthed, can } from "@/lib/auth";
import { prisma, safeQuery } from "@/lib/prisma";
import { rupiah } from "@/lib/format";
import { PageHeader, StatCard, card } from "@/components/dashboard/ui";
import TukarRowActions from "@/components/TukarRowActions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Tukar Ukuran — Tirtonic" };

const LABEL: Record<string, string> = { BAYAR: "Menunggu bayar selisih", DIAJUKAN: "Tunggu barang lama", DITERIMA: "Perlu kirim pengganti", DIKIRIM: "Pengganti dikirim", DITOLAK: "Ditolak", BATAL: "Batal" };
const BADGE: Record<string, string> = {
  BAYAR: "bg-amber-100 text-amber-700",
  DIAJUKAN: "bg-sky-100 text-sky-700",
  DITERIMA: "bg-blue-100 text-blue-700",
  DIKIRIM: "bg-green-100 text-green-700",
  DITOLAK: "bg-red-100 text-red-700",
  BATAL: "bg-gray-100 text-gray-500",
};
const TABS = [
  { key: "", label: "Semua" },
  { key: "DIAJUKAN", label: "Tunggu barang lama" },
  { key: "DITERIMA", label: "Perlu kirim" },
  { key: "BAYAR", label: "Belum bayar" },
  { key: "DIKIRIM", label: "Selesai" },
  { key: "DITOLAK", label: "Ditolak" },
];
const tgl = (d: Date | null) => (d ? new Date(d).toLocaleString("id-ID", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" }) : "-");

function Barang({ judul, nama, varian, harga, gambar }: { judul: string; nama: string; varian: string | null; harga: number; gambar: string | null }) {
  return (
    <div className="flex gap-3">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {gambar ? <img src={gambar} alt="" className="h-14 w-14 shrink-0 rounded-lg border object-cover" /> : <span className="h-14 w-14 shrink-0 rounded-lg bg-gray-100" />}
      <div className="min-w-0 text-sm">
        <p className="text-[11px] font-semibold uppercase text-gray-400">{judul}</p>
        <p className="font-medium text-gray-900">{nama}</p>
        {varian && <p className="text-gray-600">Varian: {varian}</p>}
        <p className="text-gray-600">{rupiah(harga)}</p>
      </div>
    </div>
  );
}

export default async function TukarUkuranPage({ searchParams }: { searchParams: { status?: string } }) {
  if (!isAuthed()) redirect("/dashboard/login");
  if (!can("pesanan")) redirect("/dashboard");

  const all = await safeQuery(() => prisma.tukarUkuran.findMany({ orderBy: { createdAt: "desc" }, include: { order: true }, take: 500 }), []);
  const tab = TABS.some((t) => t.key === searchParams.status) ? searchParams.status! : "";
  const rows = tab ? all.filter((t) => t.status === tab) : all;
  const n = (s: string) => all.filter((t) => t.status === s).length;

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader title="Tukar Ukuran" desc="Pengajuan tukar dari riwayat pesanan pembeli (≤3 hari setelah diterima, kategori sama, ongkir pengganti gratis)." />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        <StatCard icon="clock" label="Tunggu Barang Lama" value={n("DIAJUKAN")} tone="blue" note="pembeli kirim barang ke toko" />
        <StatCard icon="box" label="Perlu Kirim" value={n("DITERIMA")} tone="green" note="barang lama sudah sampai" />
        <StatCard icon="wallet" label="Belum Bayar" value={n("BAYAR")} note="selisih belum dibayar" />
        <StatCard icon="check" label="Selesai" value={n("DIKIRIM")} tone="green" note="pengganti dikirim" />
      </div>

      <div className="mt-5 flex gap-2 overflow-x-auto pb-1">
        {TABS.map((t) => {
          const on = t.key === tab;
          return (
            <Link key={t.key} href={t.key ? `/dashboard/tukar-ukuran?status=${t.key}` : "/dashboard/tukar-ukuran"} className={`shrink-0 rounded-full border px-3.5 py-1.5 text-sm transition ${on ? "border-[#0E3B2E] bg-[#0E3B2E] font-medium text-white" : "border-[#E6EAE8] bg-white text-[#3F4D47] hover:border-primary"}`}>
              {t.label} <span className={on ? "text-white/70" : "text-[#9AA6A1]"}>{t.key ? n(t.key) : all.length}</span>
            </Link>
          );
        })}
      </div>

      <div className="mt-4 space-y-4">
        {rows.length === 0 && <p className="rounded-2xl border border-dashed bg-white p-10 text-center text-gray-400">Belum ada pengajuan tukar{tab ? " dengan status ini" : ""}.</p>}
        {rows.map((t) => {
          const o = t.order;
          return (
            <div key={t.id} className={`${card} p-5`}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-gray-900">{o.invoice}</span>
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${BADGE[t.status] ?? ""}`}>{LABEL[t.status] ?? t.status}</span>
                  </div>
                  <p className="text-xs text-gray-400">Diajukan {tgl(t.createdAt)} · pesanan diterima {tgl(o.deliveredAt)}</p>
                </div>
                <div className="text-right text-sm">
                  {t.selisih > 0 && <p>Selisih: <b>{rupiah(t.selisih)}</b> {t.paidAt ? <span className="text-emerald-600">lunas {tgl(t.paidAt)}</span> : <span className="text-amber-600">belum bayar</span>}</p>}
                  {t.hangus > 0 && <p className="text-gray-500">Sisa hangus: {rupiah(t.hangus)}</p>}
                  {t.invoice && <p className="font-mono text-xs text-gray-400">{t.invoice}</p>}
                </div>
              </div>

              <div className="mt-4 grid gap-4 sm:grid-cols-3">
                <Barang judul="Barang lama (dikembalikan)" nama={t.lamaNama} varian={t.lamaVarian} harga={t.lamaHarga} gambar={t.lamaGambar} />
                <Barang judul="Barang pengganti" nama={t.baruNama} varian={t.baruVarian} harga={t.baruHarga} gambar={t.baruGambar} />
                <div className="text-sm text-gray-600">
                  <p className="text-[11px] font-semibold uppercase text-gray-400">Pembeli</p>
                  <p className="font-semibold text-gray-900">{o.nama}</p>
                  <p>
                    <a href={`https://wa.me/${o.telepon.replace(/\D/g, "").replace(/^0/, "62")}`} target="_blank" rel="noreferrer" className="text-primary hover:underline">{o.telepon}</a>
                    {o.email && <> · <a href={`mailto:${o.email}`} className="text-primary hover:underline">{o.email}</a></>}
                  </p>
                  <p className="mt-1">{o.alamat}, {o.kota}, {o.provinsi} {o.kodePos}</p>
                </div>
              </div>

              <div className="mt-3 grid gap-1 text-sm text-gray-600">
                {t.alasan && <p>Alasan pembeli: {t.alasan}</p>}
                {t.diterimaAt && <p>Barang lama diterima: {tgl(t.diterimaAt)}</p>}
                {t.resi && <p>Resi pengganti: <span className="font-mono font-semibold text-gray-900">{t.kurir ? `${t.kurir} ` : ""}{t.resi}</span> · {tgl(t.dikirimAt)}</p>}
                {t.catatan && <p className="text-red-600">Catatan: {t.catatan}</p>}
                {t.status === "DITOLAK" && t.paidAt && <p className="font-semibold text-red-600">Selisih sudah dibayar → kembalikan {rupiah(t.selisih)} ke pembeli secara manual.</p>}
              </div>

              {["BAYAR", "DIAJUKAN", "DITERIMA"].includes(t.status) && (
                <div className="mt-4 border-t pt-3">
                  <TukarRowActions id={t.id} status={t.status} />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
