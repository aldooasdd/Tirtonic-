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
      <div className="relative aspect-[3/2] overflow-hidden bg-gray-100">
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
  const [produk, populer] = await Promise.all([
    idProduk.length
      ? safeQuery(() => prisma.product.findMany({ where: { id: { in: idProduk } }, include: { _count: { select: { variants: true } } } }), [])
      : Promise.resolve([]),
    safeQuery(
      () => prisma.article.findMany({
        where: { id: { not: a.id } },
        orderBy: [{ views: "desc" }, { tanggal: "desc" }],
        take: 5,
        select: { id: true, slug: true, judul: true },
      }),
      [],
    ),
  ]);
  const kartu = new Map<string, ProductCardData>(produk.map((p) => [p.id, {
    id: p.id, slug: p.slug, nama: p.nama, harga: p.harga, hargaDiskon: p.hargaDiskon, gambar: p.gambar, status: p.status, fromPrice: p._count.variants > 0, terjual: p.terjual,
  }]));

  const rubrik = a.tag?.split(",")[0]?.trim();
  const menit = Math.max(1, Math.round(teksPolos(a.konten).split(/\s+/).filter(Boolean).length / 200));
  const tgl = a.tanggal.toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Jakarta" });

  return (
    <>
      <ViewBeacon id={a.id} api="/api/article-view" />
      <div className="mx-auto grid max-w-[1040px] gap-12 px-4 py-10 lg:grid-cols-[minmax(0,1fr)_300px] lg:px-6">
        <article className={`min-w-0 max-w-[680px] ${serif.className}`}>
          {rubrik && <p className="[font-family:var(--font-poppins)] text-sm font-medium text-primary">{rubrik}</p>}
          <h1 className="mt-2 text-[28px] font-semibold leading-[1.15] text-gray-900 sm:text-[40px]">{a.judul}</h1>
          {a.excerpt && <p className="mt-4 text-lg leading-relaxed text-gray-700 sm:text-xl">{a.excerpt}</p>}
          <p className="mt-5 border-t border-gray-900/10 pt-3 [font-family:var(--font-poppins)] text-[13px] text-gray-500">
            Oleh <span className="font-medium text-gray-800">{a.penulis}</span> · {tgl} · {menit} menit baca
          </p>

          {a.gambar && <Foto src={a.gambar} ket={a.gambarKet} eager />}

          <div className="text-[18px] leading-[1.7] text-gray-900 sm:text-[19px]">
            {segmen.map((s, i) =>
              s.t === "teks" ? (
                <MiniMarkdown key={i} text={s.md} />
              ) : s.t === "foto" ? (
                <Foto key={i} src={s.src} ket={s.ket} />
              ) : (
                <div key={i} className="my-8 [font-family:var(--font-poppins)]">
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

        {/* Paling banyak dibaca (ala "Les plus lus") */}
        {populer.length > 0 && (
          <aside>
            <div className="sticky top-28 border-t-4 border-gray-900 bg-gray-100 px-6 pb-4 pt-6">
              <h2 className="text-2xl font-bold tracking-tight text-gray-900">Paling banyak dibaca</h2>
              <ol className={`mt-4 ${serif.className}`}>
                {populer.map((p, i) => (
                  <li key={p.id} className="border-b border-gray-900/10 py-4 last:border-0">
                    <Link href={articleHref(p)} className="group flex gap-3">
                      <span className="w-6 shrink-0 text-[28px] font-semibold leading-none text-gray-900 tabular-nums">{i + 1}</span>
                      <span className="text-[17px] leading-snug text-gray-800 transition-colors group-hover:text-primary">{p.judul}</span>
                    </Link>
                  </li>
                ))}
              </ol>
            </div>
          </aside>
        )}
      </div>
      <Footer />
    </>
  );
}
