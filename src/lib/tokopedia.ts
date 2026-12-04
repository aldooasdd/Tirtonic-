// Server-only: fetch a Tokopedia product page and parse its fields from the HTML.
// Tokopedia server-renders name/price/description/variants/images into the HTML,
// so a plain fetch + regex is enough — no headless browser needed.
// ponytail: regex over embedded JSON, not a real parser. If Tokopedia changes their
// markup this breaks loudly (fields come back empty) — re-check the selectors then.

import { KATEGORI } from "@/lib/constants";

export type ParsedVariant = {
  warna: string;
  ukuran: string; // "" when the product has a single variant axis
  harga: number;
  stok: number;
  gambarUrl: string | null; // Tokopedia image URL for this color (re-hosted later)
};

export type ParsedProduct = {
  nama: string;
  harga: number;
  berat: number; // gram
  brand: string | null;
  kategori: string;
  deskripsi: string | null;
  ukuran: string[];
  images: string[];
  sizeChart: string | null;
  variants: ParsedVariant[];
};

const BRANDS = [
  "Asics", "Yonex", "Wilson", "Babolat", "Head", "Volkl", "Völkl", "Prince",
  "Nike", "Adidas", "Dunlop", "Tecnifibre", "Lacoste", "Diadora", "Mizuno",
  "New Balance", "Puma", "K-Swiss", "Fila",
];

function decode(s: string): string {
  return s
    // any \uXXXX escape (e.g. \u00A0 non-breaking space) → its real character
    .replace(/\\u([0-9a-fA-F]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/\u00A0/g, " ") // normalise non-breaking spaces to plain spaces
    .replace(/\\n/g, "\n")
    .replace(/\\r/g, "")
    .replace(/\\t/g, " ")
    .replace(/\\"/g, '"')
    .replace(/\\\//g, "/")
    .replace(/\\\\/g, "\\")
    .trim();
}

// Jenis produk = kata kunci yang muncul PALING AWAL di nama ("Baju Tenis Mizuno … Racket Sport …" → Apparel,
// "Tas Raket …" → Tas). Seri seperti Mizuno "Racket Sport" tak lagi bikin baju/rok masuk Raket. Seri → urutan aturan.
const ATURAN: [RegExp, string][] = [
  [/(sepatu|shoes?\b|footwear)/, "Sepatu Tenis"],
  [/(kaos kaki|\bsocks?\b)/, "Kaos Kaki"], // sebelum Apparel ("kaos" ikut kena regex Apparel)
  [/(raket|racket|racquet)/, "Raket Tenis"],
  [/(overgrip|\bgrip)/, "Grip"],
  [/(senar|\bstrings?\b)/, "String"],
  [/(\bbola\b|\bballs?\b)/, "Bola Tenis"], // batas kata: "Babolat" bukan bola
  [/(damper|dampener|vibration)/, "Damper"],
  [/(wristband|wrist band)/, "Wristband"],
  [/(headband|head band|headtie|head tie|bandana)/, "Headband/Headtie"],
  [/(topi|\bcap\b|\bhat\b|visor|bucket)/, "Topi"],
  [/(baju|kaos|t-?shirt|tshirt|\btee\b|jersey|celana|\bshorts?\b|pants|polo|jaket|jacket|hoodie|dress|\brok\b|skirt|skort|apparel|aparel)/, "Apparel"],
  [/(\btas\b|\bbag\b|backpack)/, "Tas"],
  [/(aksesoris|handuk|towel)/, "Aksesoris"],
];

export function detectKategori(nama: string): string {
  const n = nama.toLowerCase();
  let best: { i: number; k: string } | null = null;
  for (const [re, k] of ATURAN) {
    const i = n.search(re);
    if (i >= 0 && (!best || i < best.i)) best = { i, k };
  }
  return best?.k ?? KATEGORI[0];
}

/** Parse Tokopedia's variant matrix from the embedded Apollo cache.
 *  Axis 0 is the colour (has per-option photos); axis 1 (if any) is the size/variant.
 *  `children` holds every colour×size combo with its own price + stock. */
export function parseVariants(html: string): ParsedVariant[] {
  let m: RegExpExecArray | null;

  // colour-axis option photos: option index -> image URL
  const idxUrl: Record<string, string> = {};
  const picRe = /\.variants\.0\.option\.(\d+)\.picture":\{"url":"([^"]+)"/g;
  while ((m = picRe.exec(html))) idxUrl[m[1]] = m[2].replace(/\\u002F/gi, "/").replace(/\\\//g, "/");

  // colour name per option index -> image URL (keyed by lowercased colour)
  const colorImg: Record<string, string> = {};
  const optRe = /\.variants\.0\.option\.(\d+)":\{"picture":\{[\s\S]*?"productVariantOptionID":"[^"]*","variantUnitValueID":"[^"]*","value":"([^"]+)"/g;
  while ((m = optRe.exec(html))) {
    const u = idxUrl[m[1]];
    if (u) colorImg[m[2].toLowerCase()] = u;
  }

  // stock per child index
  const stockMap: Record<string, number> = {};
  const stRe = /\.children\.(\d+)\.stock":\{"stock":"(\d+)"/g;
  while ((m = stRe.exec(html))) stockMap[m[1]] = parseInt(m[2], 10);

  // children = every combo, with its price and [colour, size] names
  const out: ParsedVariant[] = [];
  const childRe = /\.children\.(\d+)":\{"productID":"\d+","price":(\d+),[\s\S]*?"optionName":\{"type":"json","json":(\[[^\]]*\])\}/g;
  while ((m = childRe.exec(html))) {
    let names: string[];
    try {
      names = JSON.parse(m[3]);
    } catch {
      continue;
    }
    const warna = (names[0] || "").trim();
    if (!warna) continue;
    out.push({
      warna,
      ukuran: (names[1] || "").trim(),
      harga: parseInt(m[2], 10),
      stok: stockMap[m[1]] ?? 0,
      gambarUrl: colorImg[warna.toLowerCase()] ?? null,
    });
  }
  return out;
}

export function parseTokopedia(html: string): ParsedProduct {
  // --- name: og:title, stripped of the "- <variant> di <shop> | Tokopedia" tail ---
  const ogTitle = html.match(/property="og:title"\s+content="([^"]+)"/i)?.[1] || "";
  let nama = ogTitle.replace(/\s*\|\s*Tokopedia\s*$/i, "").replace(/\s+di\s+[^-|]+$/i, "").trim();
  // drop a trailing " - 39" style variant suffix
  nama = nama.replace(/\s*-\s*\d{2}(?:[.,]\d)?\s*$/i, "").trim();

  // --- price: numeric field in the embedded state; fallback ke "priceFmt":"Rp1.597.060"
  //     (sebagian produk, mis. tas, nggak punya "price":<angka> bare) ---
  let harga = parseInt(html.match(/"price":(\d{4,})/)?.[1] || "0", 10) || 0;
  if (!harga) {
    const fmt = html.match(/"priceFmt":"Rp([\d.]+)"/)?.[1];
    if (fmt) harga = parseInt(fmt.replace(/\D/g, ""), 10) || 0;
  }

  // --- description: longest "content" JSON string value ---
  let deskripsi: string | null = null;
  const contentRe = /"content":"((?:[^"\\]|\\.){40,})"/g;
  let m: RegExpExecArray | null;
  let best = "";
  while ((m = contentRe.exec(html))) if (m[1].length > best.length) best = m[1];
  if (best) deskripsi = decode(best);

  // --- sizes: numeric variant values in tennis-shoe range (35–48) ---
  const sizes = new Set<string>();
  const valRe = /"value":"(\d{2}(?:[.,]5)?)"/g;
  while ((m = valRe.exec(html))) {
    const num = parseFloat(m[1].replace(",", "."));
    if (num >= 35 && num <= 48) sizes.add(m[1].replace(".", ","));
  }

  // --- images: full media list under "URLOriginal" (signed 700px URLs; they expire,
  //     but the importer downloads them immediately so that's fine) ---
  const images: string[] = [];
  const seen = new Set<string>();
  const origRe = /"URLOriginal":"([^"]+)"/g;
  while ((m = origRe.exec(html))) {
    const u = m[1].replace(/\\u002F/gi, "/").replace(/\\u0026/gi, "&").replace(/\\\//g, "/");
    if (!seen.has(u)) {
      seen.add(u);
      images.push(u);
    }
  }
  // fallback: cache thumbnails (older markup) if no URLOriginal present
  if (images.length === 0) {
    const imgRe = /https:\/\/images\.tokopedia\.net\/img\/cache\/\d+\/([^"\\]+?)\.(?:jpg|jpeg|png|webp)/g;
    while ((m = imgRe.exec(html))) {
      const id = m[1];
      if (seen.has(id)) continue;
      seen.add(id);
      images.push(`https://images.tokopedia.net/img/cache/700/${id}.jpeg`);
    }
  }

  // --- berat: field "weight" di state; KG → gram. ponytail: best-effort, default 500g. ---
  const wM = html.match(/"weight":(\d{1,6})(?:[^}]*?"weightUnit":"?(KG|GR|GRAM)"?)?/i);
  let berat = 500;
  if (wM) {
    const n = parseInt(wM[1], 10);
    const unit = (wM[2] || "GR").toUpperCase();
    const g = unit === "KG" ? n * 1000 : n;
    if (g >= 50 && g <= 50000) berat = g;
  }

  const brand = BRANDS.find((b) => new RegExp(`\\b${b}\\b`, "i").test(nama)) || null;

  // --- size chart: dedicated Tokopedia field (fashion/shoe categories) ---
  const scRaw = html.match(/"sizeChart":"([^"]+)"/)?.[1];
  const sizeChart = scRaw ? scRaw.replace(/\\u002F/gi, "/").replace(/\\u0026/gi, "&").replace(/\\\//g, "/") : null;

  const variants = parseVariants(html);
  return { nama, harga, berat, brand, kategori: detectKategori(nama), deskripsi, ukuran: [...sizes], images: images.slice(0, 10), sizeChart, variants };
}

/**
 * Tokopedia blocks datacenter/server IPs. On a server (Vercel) we route the request
 * through ScraperAPI's residential proxy when SCRAPER_API_KEY is set; locally (no key)
 * we fetch directly from a residential IP, which works and stays free.
 * ponytail: premium (residential) is required — Tokopedia blocks datacenter proxies too.
 * render is left off (data is in the SSR HTML); flip SCRAPER_RENDER=1 if a block page
 * still comes back, at ~2x the credit cost.
 */
function buildFetchUrl(target: string): string {
  const key = process.env.SCRAPER_API_KEY;
  if (!key) return target;
  const params = new URLSearchParams({
    api_key: key,
    url: target,
    country_code: "id",
    premium: "true",
    ...(process.env.SCRAPER_RENDER === "1" ? { render: "true" } : {}),
  });
  return `https://api.scraperapi.com/?${params.toString()}`;
}

export async function fetchTokopedia(url: string): Promise<ParsedProduct> {
  if (!/^https?:\/\/(www\.)?tokopedia\.com\//i.test(url)) {
    throw new Error("Link harus dari tokopedia.com");
  }
  const viaProxy = Boolean(process.env.SCRAPER_API_KEY);
  const res = await fetch(buildFetchUrl(url), {
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36",
      "Accept-Language": "id-ID,id;q=0.9",
    },
    // Direct fetch is quick; the residential proxy is slower, so give it more room.
    signal: AbortSignal.timeout(viaProxy ? 55000 : 25000),
  });
  // Tokopedia blocks datacenter/server IPs (captcha/JS shell) — the page comes back
  // either non-OK or without product data. From a residential IP (local dev) it's fine.
  if (!res.ok) {
    throw new Error(
      `Tokopedia menolak akses dari server (HTTP ${res.status}). Jalankan importer dari komputer lokal (npm run dev), atau isi produk manual.`
    );
  }
  const html = await res.text();
  const parsed = parseTokopedia(html);
  if (!parsed.nama || !parsed.harga) {
    throw new Error(
      "Data produk tidak terbaca — kemungkinan Tokopedia memblokir server. Jalankan importer dari komputer lokal (npm run dev), atau isi produk manual."
    );
  }
  return parsed;
}
