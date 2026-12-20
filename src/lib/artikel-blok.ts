// Blok khusus di konten artikel (mini-markdown), masing-masing satu baris sendiri:
//   ![Keterangan foto](https://url)   → foto di tengah artikel (rasio tetap 3:2)
//   [[produk:id1,id2,id3]]            → carousel produk
// Dipakai editor (RichText) dan halaman artikel.

export type Segmen = { t: "teks"; md: string } | { t: "foto"; src: string; ket: string } | { t: "produk"; ids: string[] };

export const RE_FOTO = /^!\[([^\]]*)\]\((\S+)\)$/;
export const RE_PRODUK = /^\[\[produk:([^\]]+)\]\]$/;

/** Keterangan aman untuk sintaks ![..](..): buang kurung siku & baris baru. */
export const ketAman = (s: string) => s.replace(/[[\]\n]/g, " ").replace(/\s+/g, " ").trim();

export function pecahKonten(konten: string): Segmen[] {
  const out: Segmen[] = [];
  let teks: string[] = [];
  const flush = () => { if (teks.join("").trim()) out.push({ t: "teks", md: teks.join("\n") }); teks = []; };
  for (const line of konten.replace(/\r\n?/g, "\n").split("\n")) {
    const l = line.trim();
    const f = RE_FOTO.exec(l), p = RE_PRODUK.exec(l);
    if (f) { flush(); out.push({ t: "foto", ket: f[1].trim(), src: f[2] }); }
    else if (p) { flush(); const ids = p[1].split(",").map((x) => x.trim()).filter(Boolean); if (ids.length) out.push({ t: "produk", ids }); }
    else teks.push(line);
  }
  flush();
  return out;
}

/** Teks tanpa blok (untuk meta description, waktu baca). */
export const teksPolos = (konten: string) =>
  pecahKonten(konten).filter((s): s is Extract<Segmen, { t: "teks" }> => s.t === "teks").map((s) => s.md).join("\n").replace(/[#*]/g, "");

export function demo() {
  const s = pecahKonten("Halo\n\n![Raket baru](https://x.co/a.jpg)\nlagi\n[[produk:a, b]]");
  console.assert(s.length === 4 && s[1].t === "foto" && (s[1] as { ket: string }).ket === "Raket baru", "foto");
  console.assert(s[3].t === "produk" && (s[3] as { ids: string[] }).ids.join() === "a,b", "produk");
  console.assert(teksPolos("**A**\n![x](u)\nB").trim() === "A\nB", "polos");
  console.assert(ketAman("a [b]\nc") === "a b c", "ket");
}
