import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { ambilChat } from "@/lib/chat-order";
import { REKENING, ATAS_NAMA } from "@/lib/chat-order-logic";
import { FREE_ONGKIR_MIN } from "@/lib/constants";
import CustomerTracking from "@/components/CustomerTracking";
import FormPesanan from "./FormPesanan";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Pesanan Anda — Tirtonic", robots: { index: false } };

const rp = (n: number) => "Rp" + n.toLocaleString("id-ID");
const STATUS: Record<string, string> = { PAID: "Dibayar — sedang disiapkan", SHIPPED: "Dikirim", DELIVERED: "Selesai" };

export default async function PesananChat({ params }: { params: { kode: string } }) {
  const kode = params.kode.toUpperCase();
  if (!/^[A-Z2-9]{8}$/.test(kode)) notFound();
  const o = await ambilChat(kode);
  if (!o) notFound();

  const ambil = o.alamat.startsWith("AMBIL DI TOKO");
  const kedaluwarsa = o.status === "CANCELLED" || (o.status === "PENDING" && (!o.expiresAt || o.expiresAt <= new Date()));
  const lunas = ["PAID", "SHIPPED", "DELIVERED"].includes(o.status);
  // Alamat tersimpan pelanggan lama (pesanan sebelumnya dengan nomor yang sama, bukan ambil di toko).
  const lama = lunas || kedaluwarsa ? [] : await prisma.order.findMany({
    where: { telepon: o.telepon, NOT: [{ id: o.id }, { alamat: "" }, { alamat: { startsWith: "AMBIL DI TOKO" } }] },
    orderBy: { createdAt: "desc" }, take: 10,
    select: { nama: true, telepon: true, alamat: true, kota: true, provinsi: true, kodePos: true },
  });
  const alamatLama = [...new Map(lama.map((a) => [`${a.alamat}|${a.kodePos}`, a])).values()].slice(0, 3);

  return (
    <main className="min-h-screen bg-neutral-50 px-4 pb-24 pt-8">
      <div className="mx-auto max-w-lg space-y-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-neutral-500">Tirtonic Tennis Store</p>
          <h1 className="mt-1 text-2xl font-bold text-neutral-950">Pesanan {o.invoice}</h1>
        </div>

        <section className="rounded-3xl border border-black/[0.06] bg-white p-5">
          <h2 className="text-sm font-semibold text-neutral-950">Ringkasan</h2>
          <ul className="mt-3 divide-y divide-neutral-100">
            {o.items.map((i) => (
              <li key={i.id} className="flex gap-3 py-3">
                {i.gambar ? (
                  // eslint-disable-next-line @next/next/no-img-element -- foto produk dari CDN/marketplace
                  <img src={i.gambar} alt="" className="size-14 shrink-0 rounded-xl object-cover" />
                ) : <span className="size-14 shrink-0 rounded-xl bg-neutral-100" />}
                <div className="min-w-0 flex-1 text-sm">
                  <p className="font-medium text-neutral-900">{i.nama}</p>
                  {i.varian && <p className="text-neutral-500">{i.varian}</p>}
                  <p className="text-neutral-500">{i.qty} × {rp(i.harga)}</p>
                </div>
              </li>
            ))}
          </ul>
          {o.catatan && <p className="mt-2 whitespace-pre-line rounded-xl bg-neutral-50 p-3 text-xs text-neutral-600">{o.catatan}</p>}
          <p className="mt-3 flex justify-between border-t border-neutral-100 pt-3 text-sm"><span className="text-neutral-500">Subtotal</span><b>{rp(o.subtotal)}</b></p>
        </section>

        {kedaluwarsa && !lunas ? (
          <section className="rounded-3xl bg-white p-6 text-center text-sm text-neutral-600">
            Link pesanan sudah kedaluwarsa. Balas chat kami kalau Kakak masih ingin melanjutkan.
          </section>
        ) : lunas ? (
          <section className="space-y-3 rounded-3xl border border-black/[0.06] bg-white p-5 text-sm">
            <p className="text-lg font-bold text-neutral-950">{ambil && o.status === "PAID" ? `Siap diambil di Tirtonic ${o.kota}` : STATUS[o.status]}</p>
            <p className="text-neutral-600">Total dibayar {rp(o.total)}{o.metodeBayar ? ` · ${o.metodeBayar}` : ""}</p>
            {!ambil && <p className="text-neutral-600">{o.kurir}{o.resi ? ` · resi ${o.resi}` : ""}</p>}
            {o.resi && (o.status === "SHIPPED" || o.status === "DELIVERED") && <CustomerTracking orderId={o.id} kurir={o.kurir} resi={o.resi} />}
          </section>
        ) : (
          <FormPesanan
            kode={kode}
            awal={{ nama: o.nama, telepon: o.telepon, alamat: ambil ? "" : o.alamat, kota: ambil ? "" : o.kota, provinsi: ambil ? "" : o.provinsi, kodePos: o.kodePos ?? "", pickup: ambil ? o.kota : "" }}
            alamatLama={alamatLama.map((a) => ({ ...a, kodePos: a.kodePos ?? "" }))}
            tersimpan={o.kurir ? { kurir: o.kurir, ongkir: o.ongkir, kodeUnik: o.kodeUnik, total: o.total } : null}
            subtotal={o.subtotal}
            gratisMin={FREE_ONGKIR_MIN}
            batas={o.expiresAt!.toISOString()}
            rekening={REKENING.map((r) => ({ ...r }))}
            atasNama={ATAS_NAMA}
            bukti={o.statusCek === "PERLU_CEK" ? "dikirim" : o.statusCek === "DITOLAK" ? `ditolak: ${o.catatanCek ?? ""}` : null}
          />
        )}
      </div>
    </main>
  );
}
