import type { Metadata } from "next";
import { Source_Serif_4 } from "next/font/google";
import { notFound, permanentRedirect } from "next/navigation";
import { prisma, safeQuery } from "@/lib/prisma";
import Link from "next/link";
import Footer from "@/components/Footer";
import ProductCard, { type ProductCardData } from "@/components/ProductCard";
import ViewBeacon from "@/components/ViewBeacon";
import ArtikelLacak from "@/components/ArtikelLacak";
import { MiniMarkdown, inline } from "@/lib/mini-markdown";
import { pecahKonten, teksPolos, pecahFaq, potong } from "@/lib/artikel-blok";
import { produkArtikel, tautkanProduk } from "@/lib/artikel-produk";
import { productHref } from "@/lib/product-slug";
import { KATS } from "@/lib/shop-kat";
import { adaStok } from "@/lib/shop-kat-db";
import { poAktifPerProduk } from "@/lib/po-produk";
import { articleHref, articleIdFromParam } from "@/lib/article-slug";

// Tata letak ala koran (Le Monde): kolom baca sempit, judul & isi serif, foto rasio tetap + keterangan kecil.
const serif = Source_Serif_4({ subsets: ["latin"], weight: ["400", "600"], display: "swap" });

// ISR: artikel di-cache 5 menit → hemat egress DB.
export const revalidate = 300;

const BASE = "https://www.tirtonic.com";

// Param bisa: slug baru, slug lama (diganti di panel SEO), slug-id legacy, atau id murni (URL lama).
async function getArticle(param: string) {
  const bySlug = await safeQuery(() => prisma.article.findUnique({ where: { slug: param } }), null);
  if (bySlug) return bySlug;
  const lama = await safeQuery(() => prisma.article.findFirst({ where: { slugLama: { has: param } } }), null);
  if (lama) return lama;
  const id = articleIdFromParam(param);
  return safeQuery(() => prisma.article.findUnique({ where: { id } }), null);
}

export async function generateMetadata({ params }: { params: { id: string } }): Promise<Metadata> {
  const a = await getArticle(params.id);
  if (!a) return {};
  const desc = a.seoDesk || potong(a.excerpt || teksPolos(a.konten), 155);
  const canonical = articleHref(a);
  // judul Google ≤60 huruf: judul SEO kalau diisi; kalau tidak, "— Tirtonic" hanya ditambah selama masih muat
  const title = a.seoJudul || (a.judul.length + 11 <= 60 ? `${a.judul} — Tirtonic` : a.judul);
  return {
    title: { absolute: title },
    description: desc,
    alternates: { canonical },
    openGraph: {
      title: a.seoJudul || a.judul, description: desc, type: "article", url: canonical, images: a.gambar ? [a.gambar] : [],
      publishedTime: a.tanggal.toISOString(), modifiedTime: (a.diubah ?? a.tanggal).toISOString(), tags: a.tag?.split(",").map((t) => t.trim()).filter(Boolean),
    },
  };
}

/** Foto rasio tetap 3:2 (ukuran asli foto diabaikan) + keterangan kecil di bawahnya. */
function Foto({ src, ket, alt, eager }: { src: string; ket?: string | null; alt: string; eager?: boolean }) {
  return (
    <figure className="my-8">
      <div className="relative aspect-[3/2] overflow-hidden rounded-lg bg-gray-100">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt={alt} loading={eager ? "eager" : "lazy"} decoding="async" className="absolute inset-0 h-full w-full object-cover" />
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
  const [produk, populer, katalog, lain] = await Promise.all([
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
    // kandidat "Baca juga"
    safeQuery(() => prisma.article.findMany({ where: { id: { not: a.id } }, orderBy: { tanggal: "desc" }, take: 60, select: { id: true, slug: true, judul: true, gambar: true, tanggal: true, tag: true } }), []),
  ]);
  const terkait = produkArtikel(`${a.judul}\n${a.excerpt ?? ""}\n${teksPolos(a.konten)}`, katalog.filter((p) => !idProduk.includes(p.id)));
  const po = await poAktifPerProduk();
  const keKartu = (p: (typeof produk)[number]): ProductCardData => ({
    id: p.id, slug: p.slug, nama: p.nama, harga: p.harga, hargaDiskon: p.hargaDiskon, gambar: p.gambar, status: p.status, fromPrice: p._count.variants > 0, terjual: p.terjual, po: !!po[p.id],
  });
  const kartu = new Map<string, ProductCardData>(produk.map((p) => [p.id, keKartu(p)]));

  // sebutan pertama tiap produk (carousel di artikel + yang disebut) → link ke halaman produknya
  const disebut = terkait.judul === "Produk di artikel ini" ? terkait.produk : [];
  const iTeks = segmen.flatMap((s, i) => (s.t === "teks" ? [i] : []));
  const mdTaut = tautkanProduk(iTeks.map((i) => (segmen[i] as { md: string }).md), [...produk, ...disebut].map((p) => ({ nama: p.nama, brand: p.brand, href: productHref(p) })));
  iTeks.forEach((i, k) => { (segmen[i] as { md: string }).md = mdTaut[k]; });

  const faq = pecahFaq(a.faq);
  const tagKu = new Set((a.tag ?? "").toLowerCase().split(",").map((t) => t.trim()).filter(Boolean));
  const bacaJuga = [
    ...lain.filter((x) => (x.tag ?? "").toLowerCase().split(",").some((t) => tagKu.has(t.trim()))),
    ...lain,
  ].filter((x, i, arr) => arr.findIndex((y) => y.id === x.id) === i).slice(0, 3);
  const kat = KATS.find((k) => k.db === terkait.kategori);
  let nFoto = 0;
  const altFoto = (alt: string, ket: string) => alt || ket || `${a.judul} — foto ${++nFoto}`;

  const rubrik = a.tag?.split(",")[0]?.trim();
  const menit = Math.max(1, Math.round(teksPolos(a.konten).split(/\s+/).filter(Boolean).length / 200));
  const fmtTgl = (d: Date) => d.toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Jakarta" });
  const tgl = fmtTgl(a.tanggal);
  const diperbarui = a.diubah && a.diubah.getTime() - a.tanggal.getTime() > 864e5 ? fmtTgl(a.diubah) : null;
  const penulis = a.penulis === "admin" ? "Tim Tirtonic" : a.penulis;
  const url = BASE + canonical;
  const ld = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BlogPosting",
        headline: a.judul.slice(0, 110),
        description: a.seoDesk || potong(a.excerpt || teksPolos(a.konten), 155),
        image: [a.gambar, ...segmen.flatMap((s) => (s.t === "foto" ? [s.src] : []))].filter(Boolean),
        datePublished: a.tanggal.toISOString(),
        dateModified: (a.diubah ?? a.tanggal).toISOString(),
        author: a.penulis === "admin" ? { "@type": "Organization", name: "Tim Tirtonic", url: BASE } : { "@type": "Person", name: penulis },
        publisher: { "@id": `${BASE}/#org` },
        mainEntityOfPage: url,
        ...(a.tag ? { keywords: a.tag } : {}),
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: BASE },
          { "@type": "ListItem", position: 2, name: "Articles", item: `${BASE}/articles` },
          { "@type": "ListItem", position: 3, name: a.judul, item: url },
        ],
      },
      ...(faq.length
        ? [{ "@type": "FAQPage", mainEntity: faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) }]
        : []),
    ],
  };

  return (
    <>
      <ViewBeacon id={a.id} api="/api/article-view" />
      <ArtikelLacak id={a.id} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} />
      <div className="mx-auto grid max-w-[1200px] gap-12 px-4 py-10 lg:grid-cols-[minmax(0,1fr)_280px] lg:gap-[72px] lg:px-6">
        <article className="min-w-0 max-w-[680px]">
          <nav aria-label="Breadcrumb" className="text-sm text-gray-500">
            <Link href="/articles" className="hover:text-primary">Articles</Link>
            {rubrik && <> · <span className="font-medium text-primary">{rubrik}</span></>}
          </nav>
          <h1 className={`mt-2 text-[28px] font-semibold leading-[1.15] text-gray-900 sm:text-[40px] ${serif.className}`}>{a.judul}</h1>
          {a.excerpt && <p className="mt-4 text-lg leading-[1.6] text-gray-600 sm:text-[19px]">{a.excerpt}</p>}
          <p className="mt-5 border-t border-gray-900/10 pt-3 text-[13px] text-gray-500">
            Oleh <span className="font-medium text-gray-800">{penulis}</span> · <time dateTime={a.tanggal.toISOString()}>{tgl}</time>
            {diperbarui && <> · Diperbarui <time dateTime={a.diubah!.toISOString()}>{diperbarui}</time></>} · {menit} menit baca
          </p>

          {a.gambar && <Foto src={a.gambar} ket={a.gambarKet} alt={a.gambarKet || a.judul} eager />}

          <div className="text-base leading-[1.85] text-gray-800 sm:text-[17px] [&>h2]:mt-[3.25rem] [&>p]:mt-[1.35rem] [&>p]:leading-[1.85]">
            {segmen.map((s, i) =>
              s.t === "teks" ? (
                <MiniMarkdown key={i} text={s.md.replace(/\n+/g, "\n\n")} />
              ) : s.t === "foto" ? (
                <Foto key={i} src={s.src} ket={s.ket} alt={altFoto(s.alt, s.ket)} />
              ) : s.t === "tabel" ? (
                <div key={i} className="my-8 overflow-x-auto">
                  <table className="w-full border-collapse text-left text-[15px] leading-snug">
                    <thead>
                      <tr className="border-b-2 border-gray-900/70">
                        {s.rows[0].map((c, j) => <th key={j} scope="col" className="px-3 py-2.5 font-semibold text-gray-900">{inline(c)}</th>)}
                      </tr>
                    </thead>
                    <tbody>
                      {s.rows.slice(1).map((r, k) => (
                        <tr key={k} className="border-b border-gray-900/10">
                          {r.map((c, j) => <td key={j} className={`px-3 py-2.5 align-top ${j === 0 ? "font-medium text-gray-900" : ""}`}>{inline(c)}</td>)}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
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

          {faq.length > 0 && (
            <section className="mt-12">
              <h2 className="text-2xl font-semibold text-gray-900">Pertanyaan umum</h2>
              <div className="mt-4 divide-y divide-gray-900/10 border-y border-gray-900/10">
                {faq.map((f, i) => (
                  <details key={i} className="group py-4">
                    <summary className="flex cursor-pointer list-none items-start justify-between gap-4 font-medium text-gray-900 [&::-webkit-details-marker]:hidden">
                      {f.q}
                      <span className="mt-1 shrink-0 text-gray-400 transition-transform group-open:rotate-45">+</span>
                    </summary>
                    <p className="mt-2 leading-relaxed text-gray-600">{f.a}</p>
                  </details>
                ))}
              </div>
            </section>
          )}

          {kat && (
            <p className="mt-10 text-[15px] text-gray-600">
              Cari {kat.judul.toLowerCase()} lainnya? <Link href={`/shop/${kat.slug}`} className="font-medium text-primary underline decoration-primary/30 underline-offset-2 hover:decoration-primary">Lihat semua {kat.judul}</Link>
            </p>
          )}

          {bacaJuga.length > 0 && (
            <section className="mt-10 border-t border-gray-900/10 pt-6">
              <h2 className="text-lg font-semibold text-gray-900">Baca juga</h2>
              <ul className="mt-4 grid gap-5 sm:grid-cols-3">
                {bacaJuga.map((x) => (
                  <li key={x.id}>
                    <Link href={articleHref(x)} className="group block">
                      <div className="aspect-[3/2] overflow-hidden rounded-lg bg-gray-100">
                        {x.gambar && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img loading="lazy" decoding="async" src={x.gambar} alt={x.judul} className="h-full w-full object-cover" />
                        )}
                      </div>
                      <p className="mt-2 line-clamp-3 text-sm font-medium leading-snug text-gray-900 transition-colors group-hover:text-primary">{x.judul}</p>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </article>

        {/* Artikel populer (views terbanyak) */}
        {populer.length > 0 && (
          <aside className="lg:border-l lg:border-gray-900/10 lg:pl-10">
            <div className="sticky top-28">
              <h2 className="text-[13px] font-semibold uppercase tracking-[0.08em] text-gray-500">Artikel Populer</h2>
              <ul className="mt-5 space-y-5">
                {populer.map((p) => (
                  <li key={p.id}>
                    <Link href={articleHref(p)} className="group flex gap-3">
                      <div className="h-[76px] w-[76px] shrink-0 overflow-hidden rounded-lg bg-gray-100">
                        {p.gambar && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img loading="lazy" decoding="async" src={p.gambar} alt={p.judul} className="h-full w-full object-cover" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="line-clamp-3 text-sm font-medium leading-[1.4] text-gray-700 transition-colors group-hover:text-primary">{p.judul}</p>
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
