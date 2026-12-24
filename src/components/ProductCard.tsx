import Link from "next/link";
import Image from "next/image";
import { rupiah } from "@/lib/format";
import { isB1G1 } from "@/lib/b1g1";
import { productHref } from "@/lib/product-slug";

export type ProductCardData = {
  id: string;
  nama: string;
  harga: number;
  slug?: string | null; // URL /product/<slug>
  hargaDiskon?: number | null; // discounted price; when < harga → show cut + badge
  gambar: string[];
  status: "READY" | "SOLD";
  terjual?: number; // gabungan Shopee+Tokopedia+offline+web
  po?: boolean; // produk sedang Pre-Order (PO tertaut masih aktif) → badge
  fromPrice?: boolean; // true → show "mulai Rp ..." (product has variants)
  varian?: { label: string; sold: boolean }[]; // chip varian di panel hover (grid shop)
  spek?: { berat?: string; balance?: string; head?: string; headIn?: string; pola?: string }; // spek singkat raket
};

/** 1234 → "1,2rb" */
const labelTerjual = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(1).replace(".0", "").replace(".", ",")}rb` : String(n));

const ik = "mx-auto h-5 w-5";
const SPEK_IKON = {
  berat: <svg viewBox="0 0 24 24" className={ik} fill="currentColor"><path d="M9 7a3 3 0 1 1 6 0h-1.6a1.4 1.4 0 1 0-2.8 0zM6.5 8h11l2.5 12H4z" /></svg>,
  balance: <svg viewBox="0 0 24 24" className={ik} fill="currentColor"><path d="M3 10.5 21 6.5l.3 1.4-18 4zM12 12l4 6H8z" /></svg>,
  head: <svg viewBox="0 0 24 24" className={ik} fill="none" stroke="currentColor" strokeWidth="1.5"><ellipse cx="12" cy="11" rx="6.5" ry="8.5" transform="rotate(20 12 11)" /><path d="M10 13.5 11 15l2.5-1M14 8l-1-1.5" /></svg>,
  pola: <svg viewBox="0 0 24 24" className={ik} fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M8 3v18M12 3v18M16 3v18M3 8h18M3 12h18M3 16h18" /></svg>,
};

export default function ProductCard({ p, thinPrice = false, hoverExpand = false, badge }: { p: ProductCardData; thinPrice?: boolean; hoverExpand?: boolean; badge?: string }) {
  const href = productHref(p);
  badge ??= p.po ? "Pre-Order" : undefined;

  return (
    <div
      className={`group relative rounded-md bg-white shadow-sm transition duration-200 hover:shadow-md ${
        hoverExpand ? "hover:z-20 hover:scale-[1.03] hover:rounded-b-none hover:shadow-2xl" : ""
      }`}
    >
      <div className="relative aspect-square overflow-hidden rounded-t-md">
        <Link href={href} className="block h-full w-full">
          {p.gambar[0] ? (
            <Image src={p.gambar[0]} alt={p.nama} fill sizes="(max-width: 640px) 50vw, 240px" className="object-cover" />
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-gray-100 text-gray-300">No image</div>
          )}
          {/* Foto kedua muncul saat hover (kalau ada). */}
          {hoverExpand && p.gambar[1] && (
            <Image src={p.gambar[1]} alt="" fill sizes="(max-width: 640px) 50vw, 240px" className="object-cover opacity-0 transition-opacity duration-300 group-hover:opacity-100" />
          )}
        </Link>
        {badge && <span className="pointer-events-none absolute left-2 top-2 rounded-full border border-white/60 bg-white/40 px-2.5 py-1 text-[10px] font-[700] text-neutral-900 shadow-[0_2px_10px_rgba(0,0,0,0.12),inset_0_1px_0_rgba(255,255,255,0.7)] backdrop-blur-md backdrop-saturate-150">{badge}</span>}
      </div>

      <Link href={href} className="block p-3">
        <h3 className="line-clamp-2 min-h-[2.5rem] text-sm font-normal text-gray-800 group-hover:text-primary">{p.nama}</h3>
        {isB1G1(p.harga, p.hargaDiskon) ? (
          <div className="mt-1">
            <p className={`text-base text-gray-900 ${thinPrice ? "font-normal" : "font-bold"}`}>{rupiah(p.harga)}</p>
            <span className="rounded bg-red-500 px-1.5 py-0.5 text-[10px] font-[800] text-white">BUY 1 GET 1</span>
          </div>
        ) : p.hargaDiskon && p.hargaDiskon < p.harga ? (
          <div className="mt-1">
            <div className="flex items-center gap-1.5">
              <span className={`text-base text-gray-900 ${thinPrice ? "font-normal" : "font-bold"}`}>{rupiah(p.hargaDiskon)}</span>
              <span className="rounded bg-red-500 px-1 py-0.5 text-[10px] font-bold text-white">-{Math.round((1 - p.hargaDiskon / p.harga) * 100)}%</span>
            </div>
            <span className="text-xs text-gray-400 line-through">{rupiah(p.harga)}</span>
          </div>
        ) : (
          <p className={`mt-1 text-base text-gray-900 ${thinPrice ? "font-thin" : "font-bold"}`}>{rupiah(p.harga)}</p>
        )}
        {!!p.terjual && <p className="mt-1 text-xs text-gray-500">{labelTerjual(p.terjual)} terjual</p>}
        {p.spek && (
          <div className="mt-3 grid grid-cols-4 gap-0.5 text-center text-[10px] leading-tight tabular-nums text-gray-700">
            {/* spek yang tidak diketahui tidak ditampilkan (bukan ikon kosong) */}
            {(["berat", "balance", "head", "pola"] as const).filter((k) => p.spek![k]).map((k) => (
              <div key={k} className="min-w-0">
                {SPEK_IKON[k]}
                <p className="mt-1">{p.spek![k]}</p>
                {k === "head" && p.spek!.headIn && <p className="text-gray-500">{p.spek!.headIn}</p>}
              </div>
            ))}
          </div>
        )}
      </Link>

      {/* Panel hover: muncul di bawah card tanpa menggeser grid (absolute top-full). */}
      {hoverExpand && (
        <div className="invisible absolute left-0 right-0 top-full z-20 rounded-b-md bg-white opacity-0 shadow-2xl transition-opacity duration-200 group-hover:visible group-hover:opacity-100">
          <div className="border-t px-3 pb-3 pt-2">
            {p.varian && p.varian.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {p.varian.map((v) => (
                  <span
                    key={v.label}
                    className={`rounded border px-1.5 py-0.5 text-[11px] ${v.sold ? "border-gray-200 text-gray-300 line-through" : "border-gray-300 text-gray-700"}`}
                  >
                    {v.label}
                  </span>
                ))}
              </div>
            )}
            <div className="mt-2 flex items-stretch justify-around border-t pt-2 text-gray-500">
              <Link href={href} aria-label="Lihat & tambah ke keranjang" className="flex flex-1 items-center justify-center py-1 hover:text-primary">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="9" cy="21" r="1" /><circle cx="20" cy="21" r="1" />
                  <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6" />
                </svg>
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
