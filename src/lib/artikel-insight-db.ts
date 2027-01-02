import "server-only";
import { prisma } from "@/lib/prisma";
import { pecahKonten, teksPolos } from "@/lib/artikel-blok";
import { produkArtikel } from "@/lib/artikel-produk";
import { adaStok } from "@/lib/shop-kat-db";
import { articleHref } from "@/lib/article-slug";
import { productHref } from "@/lib/product-slug";
import { insightArtikel, type ArtikelInfo, type ProdukInfo } from "@/lib/artikel-insight";

const BASE = "https://www.tirtonic.com";

/** Data Insight Artikel untuk Tirtonichub: kunjungan `hari` terakhir + daftar semua artikel. */
export async function muatInsightArtikel(hari: number) {
  const sejak = new Date(Date.now() - hari * 86_400_000);
  const [rows, artikel, katalog] = await Promise.all([
    prisma.articleVisit.findMany({
      where: { createdAt: { gte: sejak } },
      select: { articleId: true, pengunjung: true, sumber: true, kota: true, provinsi: true, negara: true, perangkat: true, detikBaca: true, scrollMaks: true, klikProduk: true, produkDibuka: true, bukaKatalog: true, createdAt: true },
      orderBy: { createdAt: "desc" },
      take: 100_000,
    }),
    prisma.article.findMany({ select: { id: true, slug: true, judul: true, tanggal: true, tag: true, views: true, konten: true, excerpt: true }, orderBy: { tanggal: "desc" } }),
    prisma.product.findMany({ where: adaStok, select: { id: true, nama: true, brand: true, kategori: true, terjual: true } }),
  ]);

  const info: ArtikelInfo[] = artikel.map((a) => {
    const polos = teksPolos(a.konten);
    const carousel = pecahKonten(a.konten).flatMap((s) => (s.t === "produk" ? s.ids : []));
    const terkait = produkArtikel(`${a.judul}\n${a.excerpt ?? ""}\n${polos}`, katalog);
    return {
      id: a.id,
      judul: a.judul,
      href: BASE + articleHref(a),
      tanggal: a.tanggal,
      tag: a.tag,
      views: a.views,
      estimasiDetik: Math.max(60, Math.round((polos.split(/\s+/).filter(Boolean).length / 200) * 60)),
      topikIds: [...new Set([...carousel, ...terkait.produk.map((p) => p.id)])],
      topikKategori: terkait.kategori,
    };
  });

  const ids = [...new Set(rows.flatMap((r) => r.produkDibuka))];
  const prod = ids.length ? await prisma.product.findMany({ where: { id: { in: ids } }, select: { id: true, slug: true, nama: true, kategori: true } }) : [];
  const produk = new Map<string, ProdukInfo>(prod.map((p) => [p.id, { nama: p.nama, kategori: p.kategori, href: BASE + productHref(p) }]));

  return { hari, sejak: sejak.toISOString(), dibuat: new Date().toISOString(), ...insightArtikel(rows, info, produk) };
}
