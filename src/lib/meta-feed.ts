// Feed katalog Meta (Commerce Manager → katalog "Tirtonic – Semua Produk" 2217565255521941, dipakai katalog WhatsApp & iklan dinamis).
// Sumber sama dengan Google Merchant (src/lib/google-merchant.ts): tabel Product + ProductVariant.
// id = id varian (produk tanpa varian: id produk), item_group_id = id produk → sama persis dengan content_ids Pixel & CAPI.
import { prisma } from "@/lib/prisma";
import { jual } from "@/lib/google-merchant";
import { productHref } from "@/lib/product-slug";

const SITE = (process.env.NEXT_PUBLIC_SITE_URL || "https://tirtonic.com").replace(/\/$/, "");

// Kategori web → product_type Meta.
const TIPE: Record<string, string> = {
  "Raket Tenis": "Raket", "Sepatu Tenis": "Sepatu", String: "Senar & Grip", Grip: "Senar & Grip",
  Tas: "Tas", Apparel: "Apparel", "Bola Tenis": "Bola",
};
export const tipe = (kategori: string) => TIPE[kategori] ?? "Aksesoris";

/** Produk yang dikecualikan Owner: env META_FEED_KECUALI = id/slug dipisah koma. */
const kecuali = () => new Set((process.env.META_FEED_KECUALI || "").split(/[\s,]+/).filter(Boolean));

type P = {
  id: string; nama: string; slug: string | null; kategori: string; brand: string | null; deskripsi: string | null;
  harga: number; hargaDiskon: number | null; stok: number | null; status: string; gambar: string[];
  variants: { id: string; warna: string; ukuran: string; harga: number; hargaDiskon: number | null; stok: number; gambar: string | null }[];
};
export type Baris = Record<(typeof KOLOM)[number], string>;
export const KOLOM = ["id", "item_group_id", "title", "description", "availability", "condition", "price", "sale_price", "link", "image_link", "additional_image_link", "brand", "product_type", "size", "color"] as const;

const rp = (n: number) => `${n} IDR`;

/** Produk DB → baris feed (pure). Kosong = dilewati (tanpa foto / harga 0). */
export function toRows(p: P): Baris[] {
  const foto = p.gambar.filter((u) => u.startsWith("https://"));
  if (!foto.length || p.harga <= 0) return [];
  const desk = (p.deskripsi || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  const base = {
    title: p.nama.slice(0, 150),
    description: (desk || p.nama).slice(0, 9999),
    condition: "new",
    link: `${SITE}${productHref(p)}?utm_source=meta&utm_medium=catalog`,
    brand: p.brand || p.nama.replace(/^(Raket|Sepatu|Senar|Tas)\s+(Tenis|Tennis)\s+/i, "").split(" ")[0],
    product_type: tipe(p.kategori),
  };
  const habis = p.status === "SOLD";
  if (!p.variants.length) {
    const sale = jual(p.harga, p.hargaDiskon);
    return [{
      ...base, id: p.id, item_group_id: "", size: "", color: "",
      availability: !habis && (p.stok == null || p.stok > 0) ? "in stock" : "out of stock",
      price: rp(p.harga), sale_price: sale != null ? rp(sale) : "",
      image_link: foto[0], additional_image_link: foto.slice(1, 11).join(","),
    }];
  }
  return p.variants.filter((v) => v.harga > 0).map((v) => {
    const sale = jual(v.harga, v.hargaDiskon);
    const img = v.gambar?.startsWith("https://") ? v.gambar : foto[0];
    return {
      ...base, id: v.id, item_group_id: p.id,
      title: [p.nama, v.warna, v.ukuran].filter(Boolean).join(" - ").slice(0, 150),
      size: v.ukuran, color: v.warna,
      availability: !habis && v.stok > 0 ? "in stock" : "out of stock",
      price: rp(v.harga), sale_price: sale != null ? rp(sale) : "",
      image_link: img, additional_image_link: foto.filter((u) => u !== img).slice(0, 10).join(","),
    };
  });
}

const sel = (s: string) => (/[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
export const toCsv = (rows: Baris[]) => "﻿" + [KOLOM.join(","), ...rows.map((r) => KOLOM.map((k) => sel(r[k] ?? "")).join(","))].join("\n") + "\n";

/** uji = 20 produk campuran (raket, sepatu, senar, produk bervarian) untuk feed uji hari 1. */
export async function metaFeed(uji = false) {
  const x = kecuali();
  const ps = (await prisma.product.findMany({ include: { variants: { orderBy: { urutan: "asc" } } }, orderBy: { createdAt: "desc" } }))
    .filter((p) => !x.has(p.id) && !(p.slug && x.has(p.slug)));
  let pilih = ps;
  if (uji) {
    const ambil = (f: (p: P) => boolean, n: number) => ps.filter((p) => f(p) && toRows(p).length && !pilih.includes(p)).slice(0, n);
    pilih = [];
    pilih.push(...ambil((p) => p.kategori === "Raket Tenis", 5));
    pilih.push(...ambil((p) => p.kategori === "Sepatu Tenis", 5));
    pilih.push(...ambil((p) => p.kategori === "String", 5));
    pilih.push(...ambil((p) => p.variants.length > 1, 20 - pilih.length));
  }
  const rows = pilih.flatMap(toRows);
  return { rows, produk: pilih.filter((p) => toRows(p).length).length, dilewati: pilih.length - pilih.filter((p) => toRows(p).length).length };
}

// ponytail: self-check, jalankan via tsx bila logika feed berubah.
export function demo() {
  const base = { id: "p1", nama: "Sepatu Tenis Asics Gel", slug: "asics-gel", kategori: "Sepatu Tenis", brand: "Asics", deskripsi: "<p>ok</p>", harga: 1699000, hargaDiskon: null, stok: null, status: "READY", gambar: ["https://x/a.jpg", "https://x/b.jpg"] };
  const r = toRows({ ...base, variants: [{ id: "v1", warna: "Putih", ukuran: "42", harga: 1699000, hargaDiskon: 1499000, stok: 0, gambar: null }] });
  if (r.length !== 1 || r[0].id !== "v1" || r[0].item_group_id !== "p1" || r[0].availability !== "out of stock" || r[0].sale_price !== "1499000 IDR" || r[0].price !== "1699000 IDR" || r[0].size !== "42" || r[0].product_type !== "Sepatu") throw new Error("varian salah");
  if (toRows({ ...base, gambar: [], variants: [] }).length) throw new Error("tanpa foto harus dilewati");
  if (toRows({ ...base, harga: 0, variants: [] }).length) throw new Error("harga 0 harus dilewati");
  const t = toRows({ ...base, variants: [] })[0];
  if (t.id !== "p1" || t.item_group_id !== "" || t.availability !== "in stock" || !t.link.endsWith("?utm_source=meta&utm_medium=catalog")) throw new Error("tanpa varian salah");
  if (!toCsv([{ ...t, title: 'a, "b"' }]).includes('"a, ""b"""')) throw new Error("csv escape salah");
  return "ok";
}
