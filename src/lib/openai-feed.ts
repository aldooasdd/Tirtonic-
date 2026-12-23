// Feed produk OpenAI Ads (iklan ChatGPT) — skema https://developers.openai.com/commerce/specs/file-upload/products.
// Sumber & id sama dengan feed Meta (src/lib/meta-feed.ts): item_id = id varian = contents.id Pixel/Conversions API.
// Ads Manager → Feed produk → "Siapkan URL yang dihosting" → https://www.tirtonic.com/feed/openai.csv
import { metaFeed, type Baris } from "@/lib/meta-feed";

const SITE = (process.env.NEXT_PUBLIC_SITE_URL || "https://tirtonic.com").replace(/\/$/, "");

export const KOLOM = [
  "item_id", "group_id", "listing_has_variations", "title", "description", "url", "brand", "image_url", "additional_image_urls",
  "price", "sale_price", "availability", "condition", "color", "size", "product_category",
  "seller_name", "seller_url", "return_policy", "target_countries", "is_eligible_search", "is_eligible_checkout", "is_ads_eligible",
] as const;
type Row = Record<(typeof KOLOM)[number], string>;

/** Baris feed Meta → baris OpenAI (pure). */
export function toOpenai(b: Baris): Row {
  const varian = !!b.item_group_id;
  return {
    item_id: b.id,
    group_id: b.item_group_id,
    listing_has_variations: varian ? "true" : "false",
    title: b.title,
    description: b.description.slice(0, 5000),
    url: b.link.replace("utm_source=meta&utm_medium=catalog", "utm_source=chatgpt&utm_medium=ads_feed"),
    brand: b.brand,
    image_url: b.image_link,
    additional_image_urls: b.additional_image_link,
    price: b.price,
    sale_price: b.sale_price,
    availability: b.availability === "in stock" ? "in_stock" : "out_of_stock",
    condition: b.condition,
    color: b.color,
    size: b.size,
    product_category: `Olahraga > Tenis > ${b.product_type}`,
    seller_name: "Tirtonic Tennis Store",
    seller_url: SITE,
    return_policy: `${SITE}/kebijakan-pengembalian`,
    // ponytail: docs OpenAI baru resmi US/CA/MX; ID dicoba dulu, ganti kalau upload ditolak.
    target_countries: "ID",
    is_eligible_search: "true",
    is_eligible_checkout: "false",
    is_ads_eligible: "true",
  };
}

const sel = (s: string) => (/[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
export const toCsv = (rows: Row[]) => [KOLOM.join(","), ...rows.map((r) => KOLOM.map((k) => sel(r[k] ?? "")).join(","))].join("\n") + "\n";

export async function openaiFeed() {
  const { rows } = await metaFeed();
  return rows.map(toOpenai);
}

// ponytail: self-check, jalankan via tsx bila pemetaan berubah.
export function demo() {
  const b = { id: "v1", item_group_id: "p1", title: "Asics - Putih - 42", description: "ok", availability: "out of stock", condition: "new", price: "1699000 IDR", sale_price: "1499000 IDR", link: "https://tirtonic.com/product/a?utm_source=meta&utm_medium=catalog", image_link: "https://x/a.jpg", additional_image_link: "https://x/b.jpg,https://x/c.jpg", brand: "Asics", product_type: "Sepatu", size: "42", color: "Putih" } as Baris;
  const r = toOpenai(b);
  if (r.availability !== "out_of_stock" || r.listing_has_variations !== "true" || r.group_id !== "p1" || !r.url.includes("utm_source=chatgpt") || r.price !== "1699000 IDR") throw new Error("pemetaan salah");
  if (!toCsv([r]).includes('"https://x/b.jpg,https://x/c.jpg"')) throw new Error("csv escape salah");
  if (toOpenai({ ...b, item_group_id: "", availability: "in stock" }).listing_has_variations !== "false") throw new Error("tanpa varian salah");
  return "ok";
}
