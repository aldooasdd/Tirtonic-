// Carousel otomatis di bawah artikel: produk yang DISEBUT di artikel (merek + nama model ada di teks).
// Tak ada yang disebut → terlaris dari kategori yang paling banyak dibahas, supaya carousel selalu ada.

type P = { id: string; nama: string; brand: string | null; kategori: string; terjual: number };

export const norm = (t: string) => ` ${t.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()} `;

// kata umum di nama produk, bukan nama model
const UMUM = new Set(
  ("raket tenis tennis racket racquet sepatu shoes shoe senar string strings grip overgrip bola ball balls tas bag baju shirt tee polo celana short rok skirt dress topi cap " +
    "original bnwt bnib japan limited edition anak junior kids men mens women womens wanita pria new the and dan untuk with potongan reel isi").split(" "),
);
// token model yang terlalu umum untuk dicocokkan sendirian
const LEMAH = new Set("pro tour team lite plus mp sport club elite power soft x".split(" "));

/** Token model sesudah merek, tanpa kata umum/ukuran (mis. "Raket Tenis Babolat Pure Aero 98 / 305g" → [pure, aero]). */
export function tokenModel(nama: string, brand: string | null): { merek: string; model: string[] } {
  const ks = norm(nama).trim().split(" ").filter(Boolean);
  // merek bisa >1 token setelah dinormalisasi ("K-Swiss" → "k swiss")
  const bt = norm(brand ?? "").trim().split(" ").filter(Boolean);
  const mt = bt.length ? bt : [ks.find((k) => !UMUM.has(k)) ?? ""];
  const merek = mt.join(" ");
  let i = ks.findIndex((_, j) => mt.every((t, k) => ks[j + k] === t));
  if (i >= 0) i += mt.length - 1;
  const model: string[] = [];
  for (const k of ks.slice(i + 1)) {
    if (UMUM.has(k)) { if (model.length) break; else continue; }
    if (/^\d/.test(k) && model.length) break; // ukuran/berat (98, 305g, 1 25mm) = akhir nama model
    model.push(k);
    if (model.length === 3) break;
  }
  return { merek, model };
}

/** Skor 0–3: berapa kata model berurutan yang ada di artikel (merek wajib disebut di artikel). */
export function skor(teks: string, p: Pick<P, "nama" | "brand">): number {
  const { merek, model } = tokenModel(p.nama, p.brand);
  if (!merek || !model.length || !teks.includes(` ${merek} `)) return 0;
  for (let n = model.length; n >= 1; n--) {
    if (!teks.includes(` ${model.slice(0, n).join(" ")} `)) continue;
    // 1 kata cukup hanya kalau kata sesudahnya sekadar varian ("Head Extreme" → Extreme MP), bukan model lain ("Pure" ≠ Pure Drive)
    // kata khas ≥6 huruf (neocroc, hypersmash, polytour) cukup sendirian
    if (n === 1 && (LEMAH.has(model[0]) || model[0].length < 4 || (model.length > 1 && !LEMAH.has(model[1]) && model[0].length < 6))) return 0;
    return n;
  }
  return 0;
}

const KATEGORI: [RegExp, string][] = [
  [/\b(raket|racket)\b/g, "Raket Tenis"],
  [/\b(senar|string)\b/g, "String"],
  [/\b(sepatu|shoes?)\b/g, "Sepatu Tenis"],
  [/\b(grip|overgrip)\b/g, "Grip"],
  [/\b(bola|ball)\b/g, "Bola Tenis"],
  [/\btas\b|\bbag\b/g, "Tas"],
];

export function produkArtikel<T extends P>(teksArtikel: string, produk: T[], max = 12): { judul: string; produk: T[]; kategori: string | null } {
  const teks = norm(teksArtikel);
  // kategori yang paling banyak dibahas: produk utamanya didahulukan (raket sebelum grommet raket)
  const kat = KATEGORI.map(([re, k]) => ({ k, n: (teksArtikel.toLowerCase().match(re) ?? []).length })).sort((a, b) => b.n - a.n)[0];
  const utama = (p: P) => (kat?.n && p.kategori === kat.k ? 1 : 0);
  const disebut = produk
    .map((p) => ({ p, s: skor(teks, p) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s || utama(b.p) - utama(a.p) || b.p.terjual - a.p.terjual)
    .map((x) => x.p);
  const kategori = kat?.n ? kat.k : null;
  if (disebut.length) return { judul: "Produk di artikel ini", produk: disebut.slice(0, max), kategori };
  const pool = kategori ? produk.filter((p) => p.kategori === kategori) : produk;
  return { judul: "Produk terkait", produk: [...pool].sort((a, b) => b.terjual - a.terjual).slice(0, max), kategori };
}

const RE_LINK_MD = /(\[[^\]\n]+\]\([^)\s]+\))/;
const reEsc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Sebutan PERTAMA tiap produk di teks (bukan subjudul, bukan yang sudah link) → [sebutan](href).
 *  Pola = (merek)? + kata model sebanyak yang cocok di skor(). Mengubah array md di tempat. */
export function tautkanProduk(mds: string[], produk: (Pick<P, "nama" | "brand"> & { href: string })[]): string[] {
  const teks = norm(mds.join("\n"));
  const dipakai = new Set<string>(); // frasa yang sudah jadi link (beberapa produk bisa bernama model sama)
  for (const p of produk) {
    const n = skor(teks, p);
    if (!n) continue;
    const { merek, model } = tokenModel(p.nama, p.brand);
    // frasa sama / bertumpuk ("extreme" vs "extreme mp") → cukup produk pertama
    const kunci = model.slice(0, n).join(" ");
    if ([...dipakai].some((d) => d.startsWith(kunci) || kunci.startsWith(d))) continue;
    dipakai.add(kunci);
    const sep = "[ \\t\\-]+"; // hanya spasi/strip: "Yonex, EZONE" (daftar) bukan satu sebutan
    // 1 kata model → merek wajib menempel ("Yonex Backpack"), supaya kata umum (court, handuk) tidak ikut jadi link
    const re = new RegExp(`(?<![a-z0-9])(?:${merek.split(" ").map(reEsc).join(sep)}${sep})${n === 1 ? "" : "?"}${model.slice(0, n).map(reEsc).join(sep)}(?![a-z0-9])`, "i");
    let ok = false;
    for (let i = 0; i < mds.length && !ok; i++) {
      mds[i] = mds[i].split("\n").map((baris) => {
        if (ok || /^#/.test(baris.trim())) return baris;
        return baris.split(RE_LINK_MD).map((bag) => {
          if (ok || RE_LINK_MD.test(bag)) return bag;
          const m = re.exec(bag);
          if (!m) return bag;
          ok = true;
          return bag.slice(0, m.index) + `[${m[0]}](${p.href})` + bag.slice(m.index + m[0].length);
        }).join("");
      }).join("\n");
    }
  }
  return mds;
}

export function demo() {
  const P = (id: string, nama: string, brand: string, kategori = "Raket Tenis", terjual = 0) => ({ id, nama, brand, kategori, terjual });
  const ps = [
    P("aero", "Raket Tenis Babolat Pure Aero 98 / 305g Tennis Racket ORIGINAL", "Babolat", "Raket Tenis", 5),
    P("drive", "Raket Tenis Babolat Pure Drive 100 / 300g Tennis Racket", "Babolat", "Raket Tenis", 50),
    P("ext", "Raket Tenis Head Extreme MP 2026 Tennis Racket", "Head"),
    P("gp", "Sepatu Tenis Nike GP Challenge Pro Hard Court", "Nike", "Sepatu Tenis"),
    P("grip", "Grip Tenis Toalson Ultra Grip", "Toalson", "Grip", 900),
    P("ks", "Tas Tenis K-Swiss Aldrich Backpack Black", "K-Swiss", "Tas"),
    P("ct", "Celana Tenis Prince Tennis Court Short", "Prince", "Apparel"),
  ];
  const a = produkArtikel("Babolat Pure Aero vs HEAD Extreme, dua raket spin.", ps);
  console.assert(a.produk.map((p) => p.id).join() === "aero,ext", "disebut: " + a.produk.map((p) => p.id));
  console.assert(produkArtikel("Nike GP Challenge Pro untuk lapangan keras", ps).produk[0].id === "gp", "gp");
  const f = produkArtikel("Cara memilih grip dan overgrip yang pas", ps);
  console.assert(f.judul === "Produk terkait" && f.produk[0].id === "grip", "fallback");
  console.assert(produkArtikel("Babolat pro shop", ps).judul === "Produk terkait", "merek saja tak cukup");
  const t = tautkanProduk(["## Babolat Pure Aero", "Saya suka **babolat pure aero** dan HEAD Extreme.\nPure Aero lagi."], [
    { ...ps[0], href: "/product/aero" }, { ...ps[2], href: "/product/ext" }, { ...ps[3], href: "/product/gp" },
  ]);
  console.assert(t[0] === "## Babolat Pure Aero", "subjudul tak ditaut");
  console.assert(produkArtikel("Tas K-Swiss Aldrich muat laptop", ps).produk[0]?.id === "ks", "merek ber-strip");
  const t2 = tautkanProduk(["Prince punya tote. Main di court dengan K-Swiss Aldrich."], [{ ...ps[6], href: "/c" }, { ...ps[5], href: "/k" }, { ...ps[5], href: "/k2" }]);
  console.assert(t2[0] === "Prince punya tote. Main di court dengan [K-Swiss Aldrich](/k).", "court tak ditaut: " + t2[0]);
  console.assert(t[1] === "Saya suka **[babolat pure aero](/product/aero)** dan [HEAD Extreme](/product/ext).\nPure Aero lagi.", "taut: " + t[1]);
}
