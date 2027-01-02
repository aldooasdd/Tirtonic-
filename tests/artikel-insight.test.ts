import { test } from "node:test";
import assert from "node:assert/strict";
import { insightArtikel, type Kunjungan, type ArtikelInfo, type ProdukInfo } from "../src/lib/artikel-insight";
import { sumberArtikel, perangkatDari, isBot, lokasiDari, hostDari } from "../src/lib/artikel-lacak";

const A: ArtikelInfo[] = [
  { id: "a1", judul: "Raket kontrol", href: "/articles/a1", tanggal: new Date("2027-01-01"), tag: "Raket", views: 50, estimasiDetik: 180, topikIds: ["p1"], topikKategori: "Raket Tenis" },
  { id: "a2", judul: "Sepi", href: "/articles/a2", tanggal: new Date("2026-12-01"), tag: null, views: 9, estimasiDetik: 120, topikIds: [], topikKategori: null },
];
const P = new Map<string, ProdukInfo>([
  ["p1", { nama: "Gravity Pro", href: "/product/p1", kategori: "Raket Tenis" }],
  ["p2", { nama: "Blade 98", href: "/product/p2", kategori: "Raket Tenis" }],
  ["p3", { nama: "Kaos kaki", href: "/product/p3", kategori: "Tas & Aksesoris" }],
]);
const k = (o: Partial<Kunjungan>): Kunjungan => ({
  articleId: "a1", pengunjung: "v1", sumber: "Google", kota: "Yogyakarta", provinsi: "DI Yogyakarta", negara: "ID", perangkat: "HP",
  detikBaca: 0, scrollMaks: 0, klikProduk: 0, produkDibuka: [], bukaKatalog: false, createdAt: new Date("2027-01-02T03:00:00Z"), ...o,
});

test("insight per artikel: kunjungan, pengunjung unik, sumber, baca, scroll, lanjut katalog sesuai topik", () => {
  const rows = [
    k({ detikBaca: 200, scrollMaks: 95, klikProduk: 1, produkDibuka: ["p1"], bukaKatalog: true }),
    k({ pengunjung: "v2", sumber: "Instagram", kota: "Surakarta", provinsi: "Jawa Tengah", detikBaca: 40, scrollMaks: 50, produkDibuka: ["p2"], bukaKatalog: true }),
    k({ pengunjung: "v1", detikBaca: 5, scrollMaks: 10, produkDibuka: ["p3"], bukaKatalog: true }),
    k({ articleId: "hilang" }),
  ];
  const { total, artikel } = insightArtikel(rows, A, P);
  const a1 = artikel[0];
  assert.equal(a1.id, "a1");
  assert.equal(a1.kunjungan, 3);
  assert.equal(a1.pengunjung, 2);
  assert.deepEqual(a1.sumber[0], { label: "Google", n: 2 });
  assert.equal(a1.baca.median, 40);
  assert.equal(a1.baca.tuntas, 1); // ≥60% estimasi & scroll ≥75
  assert.deepEqual(a1.scroll.map((s) => s.n), [2, 2, 1, 1]);
  assert.equal(a1.klikProduk, 1);
  assert.equal(a1.bukaKatalog, 3);
  assert.equal(a1.bukaTopik, 2); // p1 (disebut) + p2 (kategori sama); kaos kaki bukan topik
  assert.equal(a1.produk.find((p) => p.id === "p3")?.topik, false);
  assert.equal(a1.produk.find((p) => p.id === "p2")?.topik, true);
  assert.equal(a1.harian[0].tgl, "2027-01-02");
  assert.equal(artikel[1].kunjungan, 0); // artikel tanpa kunjungan tetap tampil
  assert.equal(total.kunjungan, 3); // artikel yang sudah dihapus tidak dihitung
});

test("asal kunjungan, perangkat, bot, lokasi", () => {
  assert.equal(sumberArtikel(null, "google.co.id"), "Google");
  assert.equal(sumberArtikel(null, "gemini.google.com"), "Gemini");
  assert.equal(sumberArtikel("chatgpt.com", null), "ChatGPT");
  assert.equal(sumberArtikel("ig", "l.instagram.com"), "Instagram");
  assert.equal(sumberArtikel(null, "tirtonic.com"), "Internal");
  assert.equal(sumberArtikel(null, null), "Langsung");
  assert.equal(sumberArtikel(null, "lm.facebook.com"), "Facebook");
  assert.equal(hostDari("https://www.google.com/search?q=raket"), "google.com");
  assert.equal(perangkatDari("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Mobile"), "HP");
  assert.equal(perangkatDari("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)"), "Desktop");
  assert.equal(isBot("Googlebot/2.1"), true);
  const h = new Map([["x-vercel-ip-city", "Yogyakarta"], ["x-vercel-ip-country-region", "YO"], ["x-vercel-ip-country", "ID"]]);
  assert.deepEqual(lokasiDari({ get: (n) => h.get(n) ?? null }), { kota: "Yogyakarta", provinsi: "DI Yogyakarta", negara: "ID" });
});
