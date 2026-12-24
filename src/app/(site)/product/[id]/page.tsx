import { notFound, permanentRedirect } from "next/navigation";
import { prisma, safeQuery } from "@/lib/prisma";
import Footer from "@/components/Footer";
import ProductDetail from "@/components/ProductDetail";
import ProductCard from "@/components/ProductCard";
import ViewBeacon from "@/components/ViewBeacon";
import { b1g1Options } from "@/lib/b1g1-db";
import { compareItems } from "@/lib/compare";
import ProductLab from "@/components/compare/ProductLab";
import { mirip } from "@/lib/compare-shared";
import Link from "next/link";
import { unstable_cache } from "next/cache";
import { norm, skor } from "@/lib/artikel-produk";
import { teksPolos } from "@/lib/artikel-blok";
import { articleHref } from "@/lib/article-slug";
import { poAktifPerProduk } from "@/lib/po-produk";

// Teks semua artikel (ternormalisasi) untuk "Artikel terkait" — cache 1 jam.
const teksArtikel = unstable_cache(
  async () =>
    (await prisma.article.findMany({ orderBy: { tanggal: "desc" }, select: { id: true, slug: true, judul: true, gambar: true, excerpt: true, konten: true } }))
      .map(({ konten, excerpt, ...a }) => ({ ...a, teks: norm(`${a.judul}\n${excerpt ?? ""}\n${teksPolos(konten)}`) })),
  ["teks-artikel"],
  { revalidate: 3600 },
);

// ISR: halaman produk di-cache 5 menit → DB cuma dibaca sekali per 5 menit (hemat egress),
// bukan tiap kunjungan/crawler. Stok/harga telat maks 5 menit — oke buat toko.
export const revalidate = 300;

export default async function ProductPage({ params }: { params: { id: string } }) {
  const p = await safeQuery(
    () =>
      prisma.product.findFirst({
        where: { OR: [{ slug: decodeURIComponent(params.id) }, { id: params.id }] },
        include: { variants: { orderBy: { urutan: "asc" } } },
      }),
    null
  );
  if (!p) notFound();
  if (p.slug && params.id !== p.slug) permanentRedirect(`/product/${p.slug}`); // link lama (id) → URL nama produk

  const related = await safeQuery(
    () =>
      prisma.product.findMany({
        where: { kategori: p.kategori, id: { not: p.id } },
        orderBy: { createdAt: "desc" },
        take: 12,
        include: { _count: { select: { variants: true } } },
      }),
    []
  );

  // artikel yang membahas produk ini (merek + model disebut) → link "Baca review"
  const artikel = (await safeQuery(teksArtikel, [])).filter((a) => skor(a.teks, p) > 0).slice(0, 3);

  const po = await poAktifPerProduk(); // produk berstatus Pre-Order yang PO-nya masih jalan
  // data PO lengkap untuk popup pesan (tanpa pindah ke halaman PO)
  const poFull = po[p.id]
    ? await safeQuery(() => prisma.preorderProduct.findUnique({
        where: { id: po[p.id].id },
        select: { id: true, nama: true, harga: true, estimasi: true, dpMin: true, varianLabel: true, sizeChart: true, lunasBenefits: true, variants: { orderBy: { urutan: "asc" }, select: { id: true, warna: true, ukuran: true, harga: true, stok: true } } },
      }), null)
    : null;
  const b1g1Others = await b1g1Options(); // pilihan pasangan Buy 1 Get 1
  const lab = (await compareItems({ productId: p.id })).sort((a, b) => a.varian.localeCompare(b.varian, "id", { numeric: true }));
  // Produk serupa ala Extreme X-Compare: jarak skor per kriteria paling dekat, 1 item per produk.
  const acuan = lab.find((x) => Object.keys(x.nilai).length);
  const serupa = acuan ? mirip(acuan, await compareItems({ kategori: acuan.kategori }), 4) : [];

  return (
    <>
      <ViewBeacon id={p.id} />
      <ProductDetail
        p={{
          id: p.id,
          nama: p.nama,
          kategori: p.kategori,
          brand: p.brand,
          harga: p.harga,
          hargaDiskon: p.hargaDiskon,
          varianLabel: p.varianLabel,
          deskripsi: p.deskripsi,
          gambar: p.gambar,
          ukuran: p.ukuran,
          sizeChart: p.sizeChart,
          status: p.status,
          stok: p.stok,
          variants: p.variants.map((v) => ({
            id: v.id,
            warna: v.warna,
            ukuran: v.ukuran,
            harga: v.harga,
            hargaDiskon: v.hargaDiskon,
            stok: v.stok,
            gambar: v.gambar,
          })),
        }}
        b1g1Others={b1g1Others}
        lab={lab.map((x) => ({ id: x.id, kategori: x.kategori, varian: x.varian }))}
        preorder={poFull ?? undefined}
        lawan={serupa[0]?.id} // produk serupa teratas ikut, jadi hasil compare langsung muncul
      />

      {lab.length > 0 && <ProductLab items={lab} serupa={serupa} />}

      {artikel.length > 0 && (
        <section className="mx-auto max-w-[1200px] border-t px-4 py-10">
          <h2 className="text-xl font-semibold text-gray-900">Artikel terkait</h2>
          <ul className="mt-5 grid gap-5 sm:grid-cols-3">
            {artikel.map((a) => (
              <li key={a.id}>
                <Link href={articleHref(a)} className="group flex gap-3">
                  <div className="h-20 w-28 shrink-0 overflow-hidden rounded-lg bg-gray-100">
                    {a.gambar && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img loading="lazy" decoding="async" src={a.gambar} alt={a.judul} className="h-full w-full object-cover" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="line-clamp-3 text-sm font-medium leading-snug text-gray-900 transition-colors group-hover:text-primary">{a.judul}</p>
                    <p className="mt-1 text-xs text-primary">Baca review →</p>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {related.length > 0 && (
        <section className="mx-auto max-w-[1200px] border-t px-4 py-12">
          <h2 className="mb-8 flex items-center justify-center gap-2 text-2xl font-extrabold text-gray-900">
            Produk Terkait {/* eslint-disable-next-line @next/next/no-img-element */}
            <img loading="lazy" decoding="async" src="/logo.png" alt="" className="h-7 w-7" />
          </h2>
          <div className="snap-x-carousel flex gap-4 overflow-x-auto pb-2">
            {related.map((r) => (
              <div key={r.id} className="snap-item w-[160px] shrink-0 sm:w-[220px]">
                <ProductCard
                  p={{ id: r.id, slug: r.slug, nama: r.nama, harga: r.harga, hargaDiskon: r.hargaDiskon, gambar: r.gambar, status: r.status, fromPrice: r._count.variants > 0, terjual: r.terjual, po: !!po[r.id] }}
                />
              </div>
            ))}
          </div>
        </section>
      )}

      <Footer />
    </>
  );
}
