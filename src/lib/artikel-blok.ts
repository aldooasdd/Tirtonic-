// Blok khusus di konten artikel (mini-markdown), masing-masing satu baris sendiri:
//   ![Keterangan foto](https://url "alt teks")   → foto di tengah artikel (rasio tetap 3:2); "alt" opsional
//   [[produk:id1,id2,id3]]            → carousel produk
//   | A | B |  (≥2 baris berurutan)    → tabel; baris pertama = judul kolom, baris "|---|" boleh ada/tidak
// Dipakai editor (RichText) dan halaman artikel.

export type Segmen =
  | { t: "teks"; md: string }
  | { t: "foto"; src: string; ket: string; alt: string }
  | { t: "produk"; ids: string[] }
  | { t: "tabel"; rows: string[][] };

export const RE_FOTO = /^!\[([^\]]*)\]\((\S+?)(?:\s+"([^"]*)")?\)$/;
/** Link inline [teks](url) — hanya http(s) atau path internal "/". */
export const RE_LINK = /\[([^\]\n]+)\]\(((?:https?:\/\/|\/)[^\s)]+)\)/g;
export const RE_PRODUK = /^\[\[produk:([^\]]+)\]\]$/;
/** Baris tabel: diawali & diakhiri "|" (mis. "| Berat | 305 g |"). */
export const RE_TABEL = /^\|.*\|$/;
const RE_TABEL_GARIS = /^\|(\s*:?-{2,}:?\s*\|)+$/;

/** Isi sel aman: tanpa "|" dan baris baru. */
export const selAman = (s: string) => s.replace(/\|/g, "/").replace(/\s+/g, " ").trim();

/** Baris-baris "| a | b |" → sel per baris (garis "|---|" dibuang, jumlah kolom disamakan). */
export function pecahTabel(lines: string[]): string[][] {
  const rows = lines.map((l) => l.trim()).filter((l) => RE_TABEL.test(l) && !RE_TABEL_GARIS.test(l))
    .map((l) => l.slice(1, -1).split("|").map((c) => c.trim()));
  const kol = Math.max(0, ...rows.map((r) => r.length));
  return rows.map((r) => [...r, ...Array(kol - r.length).fill("")]);
}

/** Sel → baris md tabel (baris pertama = judul kolom). */
export function tabelKeMd(rows: string[][]): string {
  const kol = Math.max(1, ...rows.map((r) => r.length));
  const baris = (r: string[]) => `| ${Array.from({ length: kol }, (_, i) => selAman(r[i] ?? "")).join(" | ")} |`;
  const [kepala = [], ...isi] = rows;
  return [baris(kepala), `|${" --- |".repeat(kol)}`, ...isi.map(baris)].join("\n");
}

/** Keterangan aman untuk sintaks ![..](..): buang kurung siku & baris baru. */
export const ketAman = (s: string) => s.replace(/[[\]\n]/g, " ").replace(/\s+/g, " ").trim();
/** Alt aman untuk "..." di sintaks foto. */
export const altAman = (s: string) => s.replace(/["\n]/g, " ").replace(/\s+/g, " ").trim();

/** FAQ: blok dipisah baris kosong; baris pertama = pertanyaan, sisanya = jawaban. */
export function pecahFaq(faq: string | null | undefined): { q: string; a: string }[] {
  return (faq ?? "").replace(/\r\n?/g, "\n").split(/\n\s*\n/).map((b) => {
    const [q, ...a] = b.trim().split("\n");
    return { q: (q ?? "").trim(), a: a.join(" ").replace(/\s+/g, " ").trim() };
  }).filter((x) => x.q && x.a);
}

/** Potong untuk meta description: akhir kalimat kalau ada di ≥60% batas, kalau tidak di akhir kata + "…". */
export function potong(teks: string, maks = 155): string {
  const t = teks.replace(/\s+/g, " ").trim();
  if (t.length <= maks) return t;
  const s = t.slice(0, maks);
  const titik = Math.max(s.lastIndexOf(". "), s.lastIndexOf("? "), s.lastIndexOf("! "));
  if (titik >= maks * 0.6) return s.slice(0, titik + 1);
  return s.slice(0, s.lastIndexOf(" ")).replace(/[,;:\-–—]+$/, "") + "…";
}

export function pecahKonten(konten: string): Segmen[] {
  const out: Segmen[] = [];
  let teks: string[] = [];
  let tabel: string[] = [];
  const flush = () => { if (teks.join("").trim()) out.push({ t: "teks", md: teks.join("\n") }); teks = []; };
  // baris "|" berurutan: ≥2 baris = tabel, 1 baris = teks biasa
  const tutupTabel = () => {
    if (tabel.length >= 2) {
      flush();
      const rows = pecahTabel(tabel).filter((r, i) => i === 0 || r.some(Boolean)); // baris isi yang kosong semua tidak ditampilkan
      if (rows.length) out.push({ t: "tabel", rows });
    }
    else teks.push(...tabel);
    tabel = [];
  };
  for (const line of konten.replace(/\r\n?/g, "\n").split("\n")) {
    const l = line.trim();
    if (RE_TABEL.test(l)) { tabel.push(l); continue; }
    tutupTabel();
    const f = RE_FOTO.exec(l), p = RE_PRODUK.exec(l);
    if (f) { flush(); out.push({ t: "foto", ket: f[1].trim(), src: f[2], alt: (f[3] ?? "").trim() }); }
    else if (p) { flush(); const ids = p[1].split(",").map((x) => x.trim()).filter(Boolean); if (ids.length) out.push({ t: "produk", ids }); }
    else teks.push(line);
  }
  tutupTabel();
  flush();
  return out;
}

/** Teks tanpa blok foto/produk/tabel (untuk meta description, waktu baca). */
export const teksPolos = (konten: string) =>
  pecahKonten(konten).filter((s): s is Extract<Segmen, { t: "teks" }> => s.t === "teks").map((s) => s.md).join("\n").replace(RE_LINK, "$1").replace(/[#*]/g, "");

export function demo() {
  const s = pecahKonten("Halo\n\n![Raket baru](https://x.co/a.jpg)\nlagi\n[[produk:a, b]]");
  console.assert(s.length === 4 && s[1].t === "foto" && (s[1] as { ket: string }).ket === "Raket baru", "foto");
  console.assert(s[3].t === "produk" && (s[3] as { ids: string[] }).ids.join() === "a,b", "produk");
  console.assert(teksPolos("**A**\n![x](u)\nB").trim() === "A\nB", "polos");
  console.assert(ketAman("a [b]\nc") === "a b c", "ket");
  const fa = pecahKonten('![Ket](https://x.co/a.jpg "Raket hitam")')[0] as { alt: string; src: string };
  console.assert(fa.alt === "Raket hitam" && fa.src === "https://x.co/a.jpg", "alt");
  console.assert(teksPolos("Lihat [Yonex](/product/y) ya").trim() === "Lihat Yonex ya", "link polos");
  const fq = pecahFaq("Bisa dipakai kerja?\nBisa.\n\nMuat berapa raket?\nDua.\nAtau tiga.\n\nTanpa jawaban");
  console.assert(fq.length === 2 && fq[1].a === "Dua. Atau tiga.", "faq");
  console.assert(potong("Kalimat satu cukup panjang di sini. Kalimat dua yang terpotong", 50) === "Kalimat satu cukup panjang di sini.", "potong kalimat");
  console.assert(potong("kata ".repeat(40), 30).endsWith("kata…"), "potong kata");
  const tb = pecahKonten("Intro\n| Spek | Tour | MP |\n|---|---:|---:|\n| Berat | 305 g | 295 g |\nPenutup");
  console.assert(tb.length === 3 && tb[1].t === "tabel", "tabel segmen");
  console.assert(JSON.stringify((tb[1] as { rows: string[][] }).rows) === JSON.stringify([["Spek", "Tour", "MP"], ["Berat", "305 g", "295 g"]]), "tabel sel");
  console.assert(pecahKonten("| cuma satu baris |")[0].t === "teks", "1 baris bukan tabel");
  console.assert((pecahKonten("| A | B |\n| --- | --- |\n| 1 | 2 |\n|  |  |")[0] as { rows: string[][] }).rows.length === 2, "baris kosong dibuang");
  console.assert(tabelKeMd([["A", "B"], ["x|y", ""]]) === "| A | B |\n| --- | --- |\n| x/y |  |", "tabel md");
  console.assert(JSON.stringify(pecahTabel(tabelKeMd([["A", "B", "C"], ["1"]]).split("\n"))) === JSON.stringify([["A", "B", "C"], ["1", "", ""]]), "tabel bolak-balik");
  console.assert(teksPolos("A\n| x | y |\n| 1 | 2 |\nB").trim() === "A\nB", "polos tanpa tabel");
}
