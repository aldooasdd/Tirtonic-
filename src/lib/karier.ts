import "server-only";
import BANK from "@/lib/karier-soal.json";

// Assessment rekrutmen (Bank Soal Assessment Tirtonic). Kunci jawaban HANYA di server:
// pelamar menerima soal tanpa kunci (tesUntuk), skor dihitung di sini (nilai).
// LAMA (pelamar s.d. Des 2026). Pelamar baru pakai assessment karakter: lib/karakter.ts.
// Hasil (bagian A + B + D): ≥75% prioritas interview · 60–74% bila kuota ada · <60% talent pool.
// C (pengetahuan tenis) = nilai tambah, E (gaya kerja) = bahan interview; keduanya tidak masuk persen.
// ponytail: soal di JSON (diubah lewat kode). Editor bank soal di Tirtonichub kalau HR sering ganti soal.

type Raw = { n: number; q: string; opsi?: Record<string, string>; kunci?: string; skor?: Record<string, number>; isian?: boolean; panduan?: string };
const B = BANK as Record<string, Raw[]>;

export type Jalur = "sales" | "stringer" | "order" | "media" | "finance";
export type Bagian = "A" | "B" | "C" | "D" | "E" | "K" | "P"; // K/P = assessment karakter (lib/karakter.ts)
export type SoalPublik = { id: string; bagian: Bagian; q: string; opsi?: { k: string; t: string }[]; isian?: boolean; skala?: boolean };

const GAYA: { q: string; balik?: boolean }[] = [
  { q: "Saya nyaman bekerja di akhir pekan dan hari libur." },
  { q: "Saya teliti saat mengecek angka dan data." },
  { q: "Saya senang membantu orang memilih produk." },
  { q: "Saya lebih suka bekerja sendiri daripada dalam tim.", balik: true },
  { q: "Saya tetap tenang menghadapi customer yang kesal." },
  { q: "Saya cepat mempelajari aplikasi atau sistem baru." },
  { q: "Saya sering menunda pekerjaan sampai mendekati batas waktu.", balik: true },
  { q: "Saya tertarik pada tenis atau olahraga raket." },
];

// Komposisi soal per posisi (nomor soal). null = semua.
const SET: Record<Jalur, { A: number[] | null; B: number[] | null; C: number[] | null; D: string }> = {
  sales: { A: null, B: null, C: null, D: "Dsales" },
  // Stringer & Order Specialist: soal D disusun sendiri (tidak ada di dokumen Bank Soal). TODO HR: cek.
  stringer: { A: [1, 2, 3, 7], B: [], C: null, D: "Dstringer" },
  order: { A: [3, 5, 6, 7], B: [1, 3, 4, 5], C: [], D: "Dorder" },
  media: { A: [2, 3, 6, 7], B: [], C: [1, 3], D: "Dmedia" },
  finance: { A: [3, 6, 7, 8], B: null, C: [], D: "Dfinance" },
};
const PORTO = "D6"; // media: portofolio PDF (opsional) dari formulir lamaran, dinilai HR (0–3)

type Item = Raw & { id: string; bagian: Bagian };
function items(j: Jalur): Item[] {
  const s = SET[j];
  const pick = (key: string, bag: Bagian, only: number[] | null) =>
    (B[key] ?? []).filter((r) => !only || only.includes(r.n)).map((r) => ({ ...r, id: `${bag}${r.n}`, bagian: bag }));
  return [
    ...pick("A", "A", s.A),
    ...pick("B", "B", s.B),
    ...pick("C", "C", s.C),
    ...pick(s.D, "D", null),
    ...GAYA.map((g, i) => ({ n: i + 1, q: g.q, id: `E${i + 1}`, bagian: "E" as const })),
  ];
}

// Acak deterministik per pelamar (reload = urutan sama).
function rng(seed: string) {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 3432918353), (h = (h << 13) | (h >>> 19));
  return () => {
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}
function acak<T>(a: T[], r: () => number): T[] {
  const x = [...a];
  for (let i = x.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [x[i], x[j]] = [x[j], x[i]];
  }
  return x;
}

/** Soal untuk pelamar: tanpa kunci, diacak per bagian (urutan bagian tetap A→E), pilihan diacak. */
export function tesUntuk(j: Jalur, seed: string): SoalPublik[] {
  const r = rng(seed);
  const all = items(j).filter((it) => it.id !== (j === "media" ? PORTO : ""));
  return (["A", "B", "C", "D", "E"] as const).flatMap((bag) =>
    acak(all.filter((it) => it.bagian === bag), r).map((it) => ({
      id: it.id,
      bagian: bag,
      q: it.q,
      ...(it.opsi ? { opsi: acak(Object.entries(it.opsi).map(([k, t]) => ({ k, t })), r) } : {}),
      ...(it.isian ? { isian: true } : {}),
      ...(bag === "E" ? { skala: true } : {}),
    })),
  );
}

export type Jawaban = Record<string, string | number>;
export type Skor = {
  auto: number; // poin A + B + D pilihan ganda
  max: number; // maks A + B + D termasuk isian
  isian: string[]; // id isian yang menunggu nilai HR (0–3)
  tenis: { benar: number; total: number };
  gaya: number | null; // rata-rata 1–5 (pernyataan terbalik sudah dibalik)
};

const poin = (it: Item, jw: unknown) =>
  typeof jw !== "string" ? 0 : it.bagian === "A" ? it.skor?.[jw] ?? 0 : jw === it.kunci ? 1 : 0;
const maks = (it: Item) => (it.isian ? 3 : it.bagian === "A" ? 2 : 1);

export function nilai(j: Jalur, jw: Jawaban): Skor {
  const its = items(j);
  const inti = its.filter((it) => ["A", "B", "D"].includes(it.bagian));
  const c = its.filter((it) => it.bagian === "C");
  const e = GAYA.map((g, i) => {
    const v = Number(jw[`E${i + 1}`]);
    return v >= 1 && v <= 5 ? (g.balik ? 6 - v : v) : null;
  }).filter((v): v is number => v != null);
  return {
    auto: inti.filter((it) => !it.isian).reduce((s, it) => s + poin(it, jw[it.id]), 0),
    max: inti.reduce((s, it) => s + maks(it), 0),
    isian: inti.filter((it) => it.isian).map((it) => it.id),
    tenis: { benar: c.reduce((s, it) => s + poin(it, jw[it.id]), 0), total: c.length },
    gaya: e.length ? Math.round((e.reduce((s, v) => s + v, 0) / e.length) * 10) / 10 : null,
  };
}

/** Persen A+B+D. Isian yang belum dinilai HR dihitung 0 (lengkap=false). */
export function persen(s: Skor, nilaiIsian: Record<string, number> | null) {
  const ni = nilaiIsian ?? {};
  const isi = s.isian.reduce((t, id) => t + Math.max(0, Math.min(3, Number(ni[id]) || 0)), 0);
  const pct = s.max ? Math.round(((s.auto + isi) / s.max) * 100) : 0;
  return { pct, lengkap: s.isian.every((id) => ni[id] != null), saran: pct >= 75 ? "Prioritas interview" : pct >= 60 ? "Interview bila kuota ada" : "Talent pool" };
}

/** Rincian per soal untuk HR (dengan kunci). */
export function rincian(j: Jalur, jw: Jawaban, portofolio: string | null) {
  return items(j).map((it) => {
    const a = it.id === PORTO && j === "media" ? portofolio ?? "" : jw[it.id];
    return {
      id: it.id,
      bagian: it.bagian,
      q: it.q,
      opsi: it.opsi ?? null,
      kunci: it.kunci ?? null,
      panduan: it.panduan ?? null,
      jawab: a ?? null,
      poin: it.isian || it.bagian === "E" ? null : poin(it, a),
      max: it.bagian === "E" ? null : maks(it),
      isian: !!it.isian,
      balik: it.bagian === "E" ? !!GAYA[it.n - 1].balik : undefined,
    };
  });
}

export const jalur = (posisi: string): Jalur | null => (posisi in SET ? (posisi as Jalur) : null);
