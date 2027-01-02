// Ringkasan pelacak artikel untuk Tirtonichub (GET /api/hub?type=artikel-insight).
// Bagian ini murni (tanpa DB) supaya bisa diuji: tests/artikel-insight.test.ts.

export type Kunjungan = {
  articleId: string;
  pengunjung: string;
  sumber: string;
  kota: string | null;
  provinsi: string | null;
  negara: string | null;
  perangkat: string;
  detikBaca: number;
  scrollMaks: number;
  klikProduk: number;
  produkDibuka: string[];
  bukaKatalog: boolean;
  createdAt: Date;
};

export type ArtikelInfo = {
  id: string;
  judul: string;
  href: string;
  tanggal: Date;
  tag: string | null;
  views: number; // penghitung lama (semua waktu, sejak artikel terbit)
  estimasiDetik: number; // panjang artikel ÷ 200 kata/menit
  topikIds: string[]; // produk carousel + produk yang disebut/terkait
  topikKategori: string | null; // kategori yang paling banyak dibahas
};

export type ProdukInfo = { nama: string; href: string; kategori: string };
export type Hitung = { label: string; n: number };

export type Ringkas = {
  kunjungan: number;
  pengunjung: number;
  sumber: Hitung[];
  kota: Hitung[];
  provinsi: Hitung[];
  perangkat: Hitung[];
  baca: { median: number; rata: number; terukur: number; bucket: Hitung[]; tuntas: number };
  scroll: Hitung[]; // ≥25/50/75/90%
  klikProduk: number; // kunjungan yang klik produk di artikel
  bukaKatalog: number; // kunjungan yang lanjut membuka produk/shop
  bukaTopik: number; // … yang membuka produk sesuai topik artikel
  produk: { id: string; nama: string; href: string; n: number; topik: boolean }[];
  harian: { tgl: string; n: number }[];
};

export type InsightArtikel = Ringkas & Omit<ArtikelInfo, "topikIds" | "topikKategori" | "tanggal"> & { tanggal: string };

const BUCKET: [string, number][] = [["< 10 dtk", 10], ["10–30 dtk", 30], ["30 dtk–1 mnt", 60], ["1–3 mnt", 180], ["> 3 mnt", Infinity]];
const SCROLL = [25, 50, 75, 90];

/** Tanggal WIB "YYYY-MM-DD". */
export const tglWib = (d: Date) => new Date(d.getTime() + 7 * 3600_000).toISOString().slice(0, 10);

function urut(m: Map<string, number>, max = 50): Hitung[] {
  return [...m].map(([label, n]) => ({ label, n })).sort((a, b) => b.n - a.n || a.label.localeCompare(b.label)).slice(0, max);
}
const tambah = (m: Map<string, number>, k: string) => m.set(k, (m.get(k) ?? 0) + 1);

function median(xs: number[]): number {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const i = Math.floor(s.length / 2);
  return s.length % 2 ? s[i] : Math.round((s[i - 1] + s[i]) / 2);
}

/** Produk yang dibuka termasuk topik artikel: ada di carousel/disebut, atau kategorinya = kategori artikel. */
export const sesuaiTopik = (id: string, a: Pick<ArtikelInfo, "topikIds" | "topikKategori">, produk: Map<string, ProdukInfo>) =>
  a.topikIds.includes(id) || (!!a.topikKategori && produk.get(id)?.kategori === a.topikKategori);

export function ringkas(rows: Kunjungan[], produk: Map<string, ProdukInfo>, artikel?: Pick<ArtikelInfo, "topikIds" | "topikKategori" | "estimasiDetik">, artikelById?: Map<string, ArtikelInfo>): Ringkas {
  const sumber = new Map<string, number>(), kota = new Map<string, number>(), prov = new Map<string, number>(), alat = new Map<string, number>();
  const bucket = new Map<string, number>(BUCKET.map(([l]) => [l, 0]));
  const scroll = new Map<string, number>(SCROLL.map((s) => [`≥ ${s}%`, 0]));
  const harian = new Map<string, number>();
  const dibuka = new Map<string, number>();
  const topikDibuka = new Set<string>();
  const detik: number[] = [];
  let klik = 0, katalog = 0, topik = 0, tuntas = 0;

  for (const r of rows) {
    const a = artikel ?? artikelById?.get(r.articleId);
    tambah(sumber, r.sumber);
    tambah(kota, r.kota ? (r.negara && r.negara !== "ID" ? `${r.kota} (${r.negara})` : r.kota) : "Tidak diketahui");
    tambah(prov, r.provinsi ?? (r.negara && r.negara !== "ID" ? `Luar negeri (${r.negara})` : "Tidak diketahui"));
    tambah(alat, r.perangkat);
    tambah(harian, tglWib(r.createdAt));
    if (r.detikBaca > 0) detik.push(r.detikBaca);
    const b = BUCKET.find(([, maks]) => r.detikBaca < maks)!;
    tambah(bucket, b[0]);
    for (const s of SCROLL) if (r.scrollMaks >= s) tambah(scroll, `≥ ${s}%`);
    if (a && a.estimasiDetik > 0 && r.detikBaca >= a.estimasiDetik * 0.6 && r.scrollMaks >= 75) tuntas++;
    if (r.klikProduk > 0) klik++;
    if (r.bukaKatalog) katalog++;
    let kenaTopik = false;
    for (const id of r.produkDibuka) {
      tambah(dibuka, id);
      if (a && sesuaiTopik(id, a, produk)) { kenaTopik = true; if (artikel) topikDibuka.add(id); }
    }
    if (kenaTopik) topik++;
  }

  const pengunjung = new Set(rows.map((r) => r.pengunjung)).size;
  return {
    kunjungan: rows.length,
    pengunjung,
    sumber: urut(sumber),
    kota: urut(kota, 30),
    provinsi: urut(prov, 30),
    perangkat: urut(alat),
    baca: {
      median: median(detik),
      rata: detik.length ? Math.round(detik.reduce((s, x) => s + x, 0) / detik.length) : 0,
      terukur: detik.length,
      bucket: BUCKET.map(([l]) => ({ label: l, n: bucket.get(l) ?? 0 })),
      tuntas,
    },
    scroll: SCROLL.map((s) => ({ label: `≥ ${s}%`, n: scroll.get(`≥ ${s}%`) ?? 0 })),
    klikProduk: klik,
    bukaKatalog: katalog,
    bukaTopik: topik,
    produk: [...dibuka]
      .map(([id, n]) => ({ id, n, nama: produk.get(id)?.nama ?? "(produk dihapus)", href: produk.get(id)?.href ?? "", topik: topikDibuka.has(id) }))
      .sort((x, y) => y.n - x.n)
      .slice(0, 15),
    harian: [...harian].map(([tgl, n]) => ({ tgl, n })).sort((x, y) => x.tgl.localeCompare(y.tgl)),
  };
}

/** Ringkasan total + per artikel (urut kunjungan terbanyak; artikel tanpa kunjungan tetap ikut). */
export function insightArtikel(rows: Kunjungan[], artikel: ArtikelInfo[], produk: Map<string, ProdukInfo>) {
  const byId = new Map(artikel.map((a) => [a.id, a]));
  const per = new Map<string, Kunjungan[]>();
  for (const r of rows) if (byId.has(r.articleId)) (per.get(r.articleId) ?? per.set(r.articleId, []).get(r.articleId)!).push(r);
  const daftar: InsightArtikel[] = artikel.map((a) => {
    const { topikIds: _t, topikKategori: _k, tanggal, ...info } = a;
    return { ...info, tanggal: tanggal.toISOString(), ...ringkas(per.get(a.id) ?? [], produk, a) };
  });
  daftar.sort((x, y) => y.kunjungan - x.kunjungan || y.views - x.views);
  const semua = rows.filter((r) => byId.has(r.articleId));
  return { total: ringkas(semua, produk, undefined, byId), artikel: daftar };
}
