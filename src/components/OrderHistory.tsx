import Link from "next/link";
import { prisma, safeQuery } from "@/lib/prisma";
import { rupiah } from "@/lib/format";
import CustomerTracking from "@/components/CustomerTracking";
import ReviewForm from "@/components/ReviewForm";
import PaymentCountdown from "@/components/PaymentCountdown";
import { expirePendingOrders, PAY_WINDOW_MIN } from "@/lib/orders";
import TukarUkuran from "@/components/TukarUkuran";
import { cekBayarTukar } from "@/lib/tukar-ukuran";
import { AKTIF, masihBoleh } from "@/lib/tukar-hitung";
import { batalkanTukar } from "@/app/riwayat/tukar-ukuran-actions";
import RefundForm from "@/components/RefundForm";
import { urlPrivat } from "@/lib/storage";
import { fetchNotaToko, type NotaToko } from "@/lib/nota-toko";

const REFUND: Record<string, string> = {
  DIAJUKAN: "Refund diajukan · menunggu persetujuan",
  PROSES: "Refund sedang diproses",
  GAGAL: "Refund sedang diproses",
  TRANSFER: "Refund disetujui · dana sedang ditransfer",
  SELESAI: "Refund selesai",
  DITOLAK: "Refund ditolak",
};

const TUKAR: Record<string, string> = {
  BAYAR: "Menunggu bayar selisih",
  DIAJUKAN: "Diajukan · kirim barang lama ke toko",
  DITERIMA: "Barang lama diterima · pengganti disiapkan",
  DIKIRIM: "Pengganti dikirim",
  DITOLAK: "Ditolak",
  BATAL: "Dibatalkan",
};

const BADGE: Record<string, string> = {
  PENDING: "bg-amber-100 text-amber-700",
  PAID: "bg-emerald-100 text-emerald-700",
  SHIPPED: "bg-blue-100 text-blue-700",
  DELIVERED: "bg-green-100 text-green-700",
  CANCELLED: "bg-red-100 text-red-600",
};
const LABEL: Record<string, string> = {
  PENDING: "Menunggu Bayar", PAID: "Lunas — Diproses", SHIPPED: "Dikirim", DELIVERED: "Diterima", CANCELLED: "Batal",
};
const fmt = (d: Date) => new Date(d).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });

// Daftar pesanan toko (shop) milik satu nomor HP. Dipakai di dashboard gabungan /riwayat/[phone].
export default async function OrderHistory({ phone }: { phone: string }) {
  await expirePendingOrders();
  // telepon disimpan apa adanya saat checkout (0xxx / +62xxx / 62xxx) → cari semua varian.
  const rest = phone.slice(2); // tanpa "62"
  const phoneVariants = [phone, "0" + rest, "+62" + rest];
  const notaP = fetchNotaToko(phone); // nota kasir toko (Hub), paralel dgn query pesanan online
  const orders = await safeQuery(
    () => prisma.order.findMany({
      where: { telepon: { in: phoneVariants } },
      orderBy: { createdAt: "desc" },
      take: 100,
      include: { items: true, reviews: { select: { productNama: true, rating: true } }, tukar: { orderBy: { createdAt: "desc" } }, refund: true },
    }),
    []
  );

  const bayar = orders.flatMap((o) => o.tukar.filter((t) => t.status === "BAYAR"));
  if (bayar.length) {
    await cekBayarTukar(bayar);
    for (const o of orders) o.tukar = await prisma.tukarUkuran.findMany({ where: { orderId: o.id }, orderBy: { createdAt: "desc" } });
  }

  // Bukti transfer refund manual (bucket privat) → link bertanda tangan 1 jam.
  const buktiUrl: Record<string, string | null> = Object.fromEntries(
    await Promise.all(orders.filter((o) => o.refund?.bukti).map(async (o) => [o.id, await urlPrivat(o.refund!.bukti!).catch(() => null)] as const)),
  );

  const nota = await notaP;
  const list = [
    ...orders.map((o) => ({ t: o.createdAt.getTime(), o })),
    ...nota.map((n) => ({ t: new Date(n.soldAt).getTime(), n })),
  ].sort((a, b) => b.t - a.t);

  if (list.length === 0) {
    return <p className="glass-card rounded-2xl p-8 text-center text-sm text-gray-400">Belum ada pesanan untuk nomor ini.</p>;
  }

  return (
    <div className="space-y-3">
      {list.map((x) => {
        if ("n" in x) return <NotaCard key={x.n.notaNo} n={x.n} phone={phone} />;
        const o = x.o;
        const reviewed = new Set(o.reviews.map((r) => r.productNama));
        return (
          <div key={o.id} className="glass-card flex flex-col rounded-2xl p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-gray-900">{o.invoice}</span>
              <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${BADGE[o.status] ?? ""}`}>{LABEL[o.status] ?? o.status}</span>
            </div>
            <p className="text-xs text-gray-400">{fmt(o.createdAt)}</p>

            <ul className="mt-3 space-y-2">
              {o.items.map((i) => {
                const rv = o.reviews.find((r) => r.productNama === i.nama);
                const tk = o.tukar.find((t) => t.orderItemId === i.id);
                const bisaTukar = masihBoleh(o) && !!i.productId && !(tk && AKTIF.includes(tk.status));
                const tombol = bisaTukar ? <TukarUkuran orderId={o.id} itemId={i.id} phone={phone} nama={`${i.nama}${i.varian ? ` (${i.varian})` : ""}`} /> : null;
                return (
                  <li key={i.id} className="flex gap-3 text-sm">
                    <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg border bg-gray-100">
                      {i.gambar && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img loading="lazy" decoding="async" src={i.gambar} alt="" className="h-full w-full object-cover" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-medium text-gray-800">{i.qty}× {i.nama}{i.varian ? ` (${i.varian})` : ""}</p>
                      <p className="text-xs text-gray-500">{rupiah(i.harga * i.qty)}</p>
                      {o.status === "DELIVERED" && (
                        reviewed.has(i.nama)
                          ? <>
                              <p className="mt-0.5 text-xs"><span className="text-amber-400">{"★".repeat(rv!.rating)}</span><span className="text-gray-300">{"★".repeat(5 - rv!.rating)}</span> <span className="text-gray-400">· sudah dinilai</span></p>
                              {tombol && <div className="mt-2">{tombol}</div>}
                            </>
                          : <ReviewForm orderId={o.id} phone={phone} productNama={i.nama}>{tombol}</ReviewForm>
                      )}
                      {tk && (
                        <div className="mt-2 rounded-xl border border-sky-200 bg-sky-50/60 p-3 text-xs">
                          <p className="font-semibold text-gray-800">Tukar → {tk.baruNama}{tk.baruVarian ? ` (${tk.baruVarian})` : ""}</p>
                          <p className="mt-0.5 text-gray-600">{TUKAR[tk.status] ?? tk.status}{tk.selisih ? ` · selisih ${rupiah(tk.selisih)}` : ""}{tk.resi ? ` · resi ${tk.kurir ?? ""} ${tk.resi}` : ""}</p>
                          {tk.status === "DITOLAK" && tk.catatan && <p className="mt-0.5 text-red-600">{tk.catatan}</p>}
                          {tk.status === "BAYAR" && (
                            <div className="mt-2 flex gap-2">
                              {tk.paymentUrl && <a href={tk.paymentUrl} className="rounded-full bg-primary px-3 py-1 font-semibold text-white">Bayar selisih</a>}
                              <form action={async () => { "use server"; await batalkanTukar(tk.id, phone); }}>
                                <button className="rounded-full border px-3 py-1 text-gray-500">Batalkan</button>
                              </form>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>

            {o.refund?.status === "DIBUKA" && o.refund.bukaSampai > new Date() && (
              <RefundForm orderId={o.id} phone={phone} otomatis={o.refund.otomatis} metode={o.refund.metode} sampai={fmt(o.refund.bukaSampai)} />
            )}
            {o.refund && REFUND[o.refund.status] && (
              <div className="mt-3 rounded-xl border border-gray-200 bg-gray-50 p-3 text-xs">
                <p className="font-semibold text-gray-800">
                  {o.refund.status === "SELESAI" && <span className="mr-1.5 rounded-full bg-green-100 px-2 py-0.5 text-[11px] font-bold text-green-700">Sudah direfund</span>}
                  {REFUND[o.refund.status]}{o.refund.status === "SELESAI" ? ` · ${rupiah(o.refund.jumlah)}` : ""}
                </p>
                {o.refund.status === "SELESAI" && o.refund.selesaiAt && <p className="mt-0.5 text-gray-600">Diproses {fmt(o.refund.selesaiAt)}</p>}
                {buktiUrl[o.id] && <a href={buktiUrl[o.id]!} target="_blank" rel="noreferrer" className="mt-1 inline-block font-semibold text-gray-800 underline">Lihat bukti transfer</a>}
                {o.refund.tujuanNama && <p className="mt-0.5 text-gray-600">Ke {o.refund.tujuanNama} {o.refund.tujuanNomor} a.n. {o.refund.tujuanPemilik}</p>}
                {o.refund.status === "DITOLAK" && o.refund.catatan && <p className="mt-0.5 text-red-600">{o.refund.catatan}</p>}
              </div>
            )}

            <div className="mt-3 flex items-center justify-between border-t border-gray-100 pt-2 text-sm">
              <span className="text-gray-500">Total</span>
              <span className="font-extrabold text-gray-900">{rupiah(o.total)}</span>
            </div>

            <div className="mt-auto">
              {(o.status === "SHIPPED" || o.status === "DELIVERED") && o.resi && (
                <CustomerTracking orderId={o.id} kurir={o.kurir} resi={o.resi} />
              )}
              {o.status === "PENDING" && (
                <div className="mt-3">
                  <PaymentCountdown deadline={(o.sumber === "CHAT" && o.expiresAt ? o.expiresAt : new Date(o.createdAt.getTime() + PAY_WINDOW_MIN * 60_000)).toISOString()} className="mb-2 text-center" />
                  <Link href={o.sumber === "CHAT" && o.kode ? `/o/${o.kode}` : `/order/${o.id}`} className="glass-primary block rounded-full px-3 py-2 text-center text-xs font-bold transition">
                    Selesaikan pembayaran →
                  </Link>
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

const qtyFmt = (q: number) => q.toLocaleString("id-ID", { maximumFractionDigits: 1 });
const wib = (iso: string) =>
  new Date(iso).toLocaleString("id-ID", { timeZone: "Asia/Jakarta", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) + " WIB";

// Nota belanja langsung di toko (kasir POS Tirtonichub).
function NotaCard({ n, phone }: { n: NotaToko; phone: string }) {
  return (
    <div className="glass-card flex flex-col rounded-2xl p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-bold text-gray-900">Toko {n.cabang}</span>
        <span className="rounded-full bg-green-100 px-2.5 py-0.5 text-xs font-semibold text-green-700">Lunas</span>
      </div>
      <p className="text-xs text-gray-400">{n.notaNo} · {wib(n.soldAt)}</p>
      <ul className="mt-3 space-y-1.5">
        {n.items.map((i, k) => (
          <li key={k} className="flex justify-between gap-3 text-sm">
            <span className="text-gray-800">{qtyFmt(i.qty)}× {i.name}</span>
            <span className="shrink-0 text-xs text-gray-500">{rupiah(i.total)}</span>
          </li>
        ))}
      </ul>
      {n.discountNote && <p className="mt-2 text-xs text-gray-500">{n.discountNote}</p>}
      <div className="mt-3 flex items-center justify-between border-t border-gray-100 pt-2 text-sm">
        <span className="text-gray-500">Total{n.payments.length ? ` · ${n.payments.map((p) => p.method).join(" + ")}` : ""}</span>
        <span className="font-extrabold text-gray-900">{rupiah(n.total)}</span>
      </div>
      <a
        href={`/api/nota-toko?phone=${phone}&nota=${encodeURIComponent(n.notaNo)}`}
        target="_blank"
        rel="noreferrer"
        className="mt-3 block rounded-full border px-3 py-2 text-center text-xs font-bold text-gray-700"
      >
        Unduh nota (PDF)
      </a>
    </div>
  );
}
