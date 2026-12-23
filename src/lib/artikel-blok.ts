// Blok khusus di konten artikel (mini-markdown), masing-masing satu baris sendiri:
//   ![Keterangan foto](https://url "alt teks")   → foto di tengah artikel (rasio tetap 3:2); "alt" opsional
//   [[produk:id1,id2,id3]]            → carousel produk
// Dipakai editor (RichText) dan halaman artikel.

export type Segmen = { t: "teks"; md: string } | { t: "foto"; src: string; ket: string; alt: string } | { t: "produk"; ids: string[] };

export const RE_FOTO = /^!\[([^\]]*)\]\((\S+?)(?:\s+"([^"]*)")?\)$/;
/** Link inline [teks](url) — hanya http(s) atau path internal "/". */
export const RE_LINK = /\[([^\]\n]+)\]\(((?:https?:\/\/|\/)[^\s)]+)\)/g;
export const RE_PRODUK = /^\[\[produk:([^\]]+)\]\]$/;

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
  const flush = () => { if (teks.join("").trim()) out.push({ t: "teks", md: teks.join("\n") }); teks = []; };
  for (const line of konten.replace(/\r\n?/g, "\n").split("\n")) {
    const l = line.trim();
    const f = RE_FOTO.exec(l), p = RE_PRODUK.exec(l);
    if (f) { flush(); out.push({ t: "foto", ket: f[1].trim(), src: f[2], alt: (f[3] ?? "").trim() }); }
    else if (p) { flush(); const ids = p[1].split(",").map((x) => x.trim()).filter(Boolean); if (ids.length) out.push({ t: "produk", ids }); }
    else teks.push(line);
  }
  flush();
  return out;
}

/** Teks tanpa blok (untuk meta description, waktu baca). */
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
}
