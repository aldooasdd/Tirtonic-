import type { Metadata } from "next";
import { Source_Serif_4 } from "next/font/google";
import { notFound, permanentRedirect } from "next/navigation";
import { prisma, safeQuery } from "@/lib/prisma";
import Link from "next/link";
import Footer from "@/components/Footer";
import ProductCard, { type ProductCardData } from "@/components/ProductCard";
import ViewBeacon from "@/components/ViewBeacon";
import { MiniMarkdown } from "@/lib/mini-markdown";
import { pecahKonten, teksPolos } from "@/lib/artikel-blok";
import { produkArtikel } from "@/lib/artikel-produk";
import { adaStok } from "@/lib/shop-kat-db";
import { articleHref, articleIdFromParam } from "@/lib/article-slug";

// Tata letak ala koran (Le Monde): kolom baca sempit, judul & isi serif, foto rasio tetap + keterangan kecil.
const serif = Source_Serif_4({ subsets: ["latin"], weight: ["400", "600"], display: "swap" });

// ISR: artikel di-cache 5 menit → hemat egress DB.
export const revalidate = 300;

// Param bisa: slug baru, slug-id legacy, atau id murni (URL lama). Coba slug dulu, lalu id.
async function getArticle(param: string) {
  const bySlug = await safeQuery(() => prisma.article.findUnique({ where: { slug: param } }), null);
  if (bySlug) return bySlug;
  const id = articleIdFromParam(param);
  return safeQuery(() => prisma.article.findUnique({ where: { id } }), null);
}

export async function generateMetadata({ params }: { params: { id: string } }): Promise<Metadata> {
  const a = await getArticle(params.id);
  if (!a) return {};
  const desc = (a.excerpt || teksPolos(a.konten)).replace(/\s+/g, " ").trim().slice(0, 155);
  const canonical = articleHref(a);
  return {
    title: `${a.judul} — Tirtonic`,
    description: desc,
    alternates: { canonical },
    openGraph: { title: a.judul, description: desc, type: "article", url: canonical, images: a.gambar ? [a.gambar] : [] },
  };
}

/** Foto rasio tetap 3:2 (ukuran asli foto diabaikan) + keterangan kecil di bawahnya. */
function Foto({ src, ket, eager }: { src: string; ket?: string | null; eager?: boolean }) {
  return (
    <figure className="my-8">
      <div className="relative aspect-[3/2] overflow-hidden rounded-lg bg-gray-100">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt={ket || ""} loading={eager ? "eager" : "lazy"} decoding="async" className="absolute inset-0 h-full w-full object-cover" />
      </div>
      {ket && <figcaption className="mt-2 text-[13px] leading-snug text-gray-500">{ket}</figcaption>}
    </figure>
  );
}

export default async function ArticleDetail({ params }: { params: { id: string } }) {
  const a = await getArticle(params.id);
  if (!a) notFound();

  // Paksa ke URL kanonik "/articles/<judul-slug>-<id>" (URL lama / slug basi → 308).
  const canonical = articleHref(a);
  if (`/articles/${params.id}` !== canonical) permanentRedirect(canonical);

  const segmen = pecahKonten(a.konten);
  const idProduk = [...new Set(segmen.flatMap((s) => (s.t === "produk" ? s.ids : [])))];
  const [produk, populer, katalog] = await Promise.all([
    idProduk.length
      ? safeQuery(() => prisma.product.findMany({ where: { id: { in: idProduk } }, include: { _count: { select: { variants: true } } } }), [])
      : Promise.resolve([]),
    safeQuery(
      () => prisma.article.findMany({
        where: { id: { not: a.id } },
        orderBy: [{ views: "desc" }, { tanggal: "desc" }],
        take: 5,
        select: { id: true, slug: true, judul: true, gambar: true, tanggal: true },
      }),
      [],
    ),
    // katalog ber-stok untuk carousel otomatis di bawah artikel
    safeQuery(() => prisma.product.findMany({ where: adaStok, include: { _count: { select: { variants: true } } } }), []),
  ]);
  const terkait = produkArtikel(`${a.judul}\n${a.excerpt ?? ""}\n${teksPolos(a.konten)}`, katalog.filter((p) => !idProduk.includes(p.id)));
  const keKartu = (p: (typeof produk)[number]): ProductCardData => ({
    id: p.id, slug: p.slug, nama: p.nama, harga: p.harga, hargaDiskon: p.hargaDiskon, gambar: p.gambar, status: p.status, fromPrice: p._count.variants > 0, terjual: p.terjual,
  });
  const kartu = new Map<string, ProductCardData>(produk.map((p) => [p.id, keKartu(p)]));

  const rubrik = a.tag?.split(",")[0]?.trim();
  const menit = Math.max(1, Math.round(teksPolos(a.konten).split(/\s+/).filter(Boolean).length / 200));
  const tgl = a.tanggal.toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Jakarta" });

  return (
    <>
      <ViewBeacon id={a.id} api="/api/article-view" />
      <div className="mx-auto grid max-w-[1040px] gap-12 px-4 py-10 lg:grid-cols-[minmax(0,1fr)_300px] lg:px-6">
        <article className="min-w-0 max-w-[680px]">
          {rubrik && <p className="text-sm font-medium text-primary">{rubrik}</p>}
          <h1 className={`mt-2 text-[28px] font-semibold leading-[1.15] text-gray-900 sm:text-[40px] ${serif.className}`}>{a.judul}</h1>
          {a.excerpt && <p className="mt-4 text-lg leading-relaxed text-gray-600 sm:text-xl">{a.excerpt}</p>}
          <p className="mt-5 border-t border-gray-900/10 pt-3 text-[13px] text-gray-500">
            Oleh <span className="font-medium text-gray-800">{a.penulis === "admin" ? "Tim Tirtonic" : a.penulis}</span> · {tgl} · {menit} menit baca
          </p>

          {a.gambar && <Foto src={a.gambar} ket={a.gambarKet} eager />}

          <div className="text-base leading-[1.75] text-gray-800 sm:text-[17px]">
            {segmen.map((s, i) =>
              s.t === "teks" ? (
                <MiniMarkdown key={i} text={s.md.replace(/\n+/g, "\n\n")} />
              ) : s.t === "foto" ? (
                <Foto key={i} src={s.src} ket={s.ket} />
              ) : (
                <div key={i} className="my-8">
                  <div className="snap-x-carousel flex gap-4 overflow-x-auto pb-2">
                    {s.ids.map((id) => kartu.get(id)).filter((p): p is ProductCardData => !!p).map((p) => (
                      <div key={p.id} className="snap-item w-[160px] shrink-0 sm:w-[190px]">
                        <ProductCard p={p} thinPrice />
                      </div>
                    ))}
                  </div>
                </div>
              ),
            )}
          </div>
        </article>

        {/* Artikel populer (views terbanyak) */}
        {populer.length > 0 && (
          <aside>
            <div className="sticky top-28">
              <h2 className="text-xl font-semibold text-gray-900">Artikel Populer</h2>
              <ul className="mt-4 space-y-5">
                {populer.map((p) => (
                  <li key={p.id}>
                    <Link href={articleHref(p)} className="group flex gap-3">
                      <div className="h-24 w-24 shrink-0 overflow-hidden rounded-lg bg-gray-100">
                        {p.gambar && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img loading="lazy" decoding="async" src={p.gambar} alt="" className="h-full w-full object-cover" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="line-clamp-3 text-sm font-medium leading-snug text-gray-900 transition-colors group-hover:text-primary">{p.judul}</p>
                        <p className="mt-1 text-xs text-gray-400">{p.tanggal.toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Jakarta" })}</p>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </aside>
        )}
        {/* carousel otomatis: selebar artikel + sidebar */}
        {terkait.produk.length > 0 && (
          <section className="min-w-0 border-t border-gray-900/10 pt-6 lg:col-span-2">
            <h2 className="text-lg font-semibold text-gray-900">{terkait.judul}</h2>
            <div className="snap-x-carousel mt-4 flex gap-4 overflow-x-auto pb-2">
              {terkait.produk.map((p) => (
                <div key={p.id} className="snap-item w-[160px] shrink-0 sm:w-[190px]">
                  <ProductCard p={keKartu(p)} thinPrice />
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
      <Footer />
    </>
  );
}
