// Label "X terjual" di kartu produk: gabungan Shopee + Tokopedia + nota toko offline (dari Tirtonichub,
// per nama barang) + pesanan web (DB sendiri, per productId). Dihitung cron harian → kolom Product.terjual.
import { namaVarian, tanpaGrip } from "@/lib/split-raket";

// Kata yang sering beda antara nama marketplace/nota dan nama web → diabaikan saat mencocokkan.
const RIUH = new Set("original bnwt tenis tennis senar string grip overgrip bola ball raket racket racquet default the and".split(" "));
const kunci = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().split(" ").filter((k) => k && !RIUH.has(k)).join(" ");

/** "Nama (TT-1730…) (1004…)" → buang kurung SKU; "Nama - Varian" → { nama, varian }. */
export function urai(n: string): { nama: string; varian: string | null } {
  const s = n.replace(/(\s*\((?=[^()]*\d{5})[^()\s]+\))+\s*$/, "").trim();
  const i = s.lastIndexOf(" - ");
  return i > 0 ? { nama: s.slice(0, i).trim(), varian: s.slice(i + 3).trim() } : { nama: s, varian: null };
}

/** Nama barang terjual (hub) → id produk web. Urutan: pecahan varian (raket/apparel yang dipisah),
 *  nama persis (abaikan kata RIUH), lalu longgar: semua kata nama nota ada di nama produk atau sebaliknya
 *  (nota offline diketik bebas), pilih selisih kata paling kecil; seri → tidak dihitung (daripada salah produk).
 *  ponytail: O(produk × nama unik) untuk pencocokan longgar, di-cache per nama; cukup untuk ribuan. */
export function cocokkan(produk: { id: string; nama: string }[], baris: { n: string; q: number }[]): Map<string, number> {
  const idx = new Map(produk.map((p) => [kunci(p.nama), p.id]));
  const kata = produk.map((p) => ({ id: p.id, k: new Set(kunci(p.nama).split(" ")) }));
  const longgarCache = new Map<string, string | null>();
  const longgar = (nama: string) => {
    const q = kunci(nama);
    if (longgarCache.has(q)) return longgarCache.get(q)!;
    const ks = new Set(q.split(" "));
    let best: string | null = null, min = Infinity, seri = false;
    if (ks.size >= 2) {
      for (const p of kata) {
        // nama nota ⊆ nama produk, atau nama produk (≥2 kata) ⊆ nama nota
        const masuk = [...ks].every((k) => p.k.has(k)) || (p.k.size >= 2 && [...p.k].every((k) => ks.has(k)));
        if (!masuk) continue;
        const beda = Math.abs(p.k.size - ks.size);
        if (beda < min) { min = beda; best = p.id; seri = false; } else if (beda === min) seri = true;
      }
    }
    const hasil = seri ? null : best;
    longgarCache.set(q, hasil);
    return hasil;
  };
  const out = new Map<string, number>();
  for (const { n, q } of baris) {
    const { nama, varian } = urai(n);
    let id: string | null | undefined;
    if (varian) {
      const w = tanpaGrip(varian.split(/,\s*/)[0].split(/:\s*/).pop() ?? "");
      if (w) id = idx.get(kunci(namaVarian(nama, w)));
    }
    id ??= idx.get(kunci(nama)) ?? idx.get(kunci(n)) ?? longgar(nama);
    if (id) out.set(id, (out.get(id) ?? 0) + q);
  }
  return out;
}
