"use server";

import { uniqueProductSlug } from "@/lib/product-slug";
import { headLabel } from "@/lib/shop-kat";
import { claimsOwingPhoto } from "@/lib/demo-photos";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { createSession, destroySession, isAuthed, requireSection, currentRole, can } from "@/lib/auth";
import { findRoleByPassword, findBranchByAccessCode, roleMatches, setRolePassword, hashPassword } from "@/lib/role-password";
import { verifyPickupToken, verifyReturnToken } from "@/lib/pickup-token";
import { uploadFile, uploadFromUrl, storageConfigured } from "@/lib/storage";
import { fetchTokopedia } from "@/lib/tokopedia";
import { markOrderPaid, markOrderShipped, markOrderDelivered, cancelOrder } from "@/lib/orders";
import { confirmPreorderReady, confirmPreorderArrivedLunas, markPreorderShipped, markPreorderDpPaid, markPreorderLunasById, cancelPreorder } from "@/lib/preorder";
import { slugify } from "@/lib/article-slug";
import { sendWa } from "@/lib/wa";
import { createCommunitySession } from "@/lib/community-auth";

/** Slug unik untuk artikel: dari judul, tambah -2/-3 kalau bentrok. */
async function uniqueArticleSlug(judul: string, excludeId?: string): Promise<string> {
  const base = slugify(judul) || "artikel";
  let slug = base;
  // ponytail: naive probe; artikel sedikit, bentrok judul langka
  for (let n = 2; ; n++) {
    const found = await prisma.article.findUnique({ where: { slug }, select: { id: true } });
    if (!found || found.id === excludeId) return slug;
    slug = `${base}-${n}`;
  }
}

export type LoginState = { error: string };

export async function login(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const pw = (formData.get("password") as string) || "";
  const role = await findRoleByPassword(pw);
  if (role) { createSession(role); redirect("/dashboard"); }
  // Login stringer per cabang: pakai accessCode cabang → sesi dibatasi ke cabang itu.
  const branchId = await findBranchByAccessCode(pw);
  if (branchId) { createSession(`stringer:${branchId}`); redirect("/dashboard/stringing"); }
  return { error: "Password salah." };
}

export async function logout() {
  destroySession();
  redirect("/dashboard/login");
}

function revalidatePublic(productId?: string) {
  revalidatePath("/");
  revalidatePath("/shop");
  revalidatePath("/dashboard");
  if (productId) revalidatePath("/product/[id]", "page"); // url bisa slug atau id
}

async function uploadImages(formData: FormData): Promise<string[]> {
  const files = formData.getAll("gambar").filter((f): f is File => f instanceof File && f.size > 0);
  if (files.length === 0) return [];
  if (!storageConfigured) throw new Error("Supabase Storage belum dikonfigurasi (cek .env).");
  const urls: string[] = [];
  for (const f of files) urls.push(await uploadFile(f, "products"));
  return urls;
}

const toInt = (v: FormDataEntryValue | null) => parseInt(((v as string) || "0").replace(/\D/g, ""), 10) || 0;

/** Percent discount → a discounted price, rounded to the nearest 500. */
const applyPct = (harga: number, pct: number) =>
  pct > 0 && pct < 100 ? Math.round((harga * (1 - pct / 100)) / 500) * 500 : null;

function parseData(formData: FormData) {
  const nama = ((formData.get("nama") as string) || "").trim();
  const kategori = ((formData.get("kategori") as string) || "").trim();
  const harga = toInt(formData.get("harga"));
  const diskonPersen = Math.min(90, Math.max(0, toInt(formData.get("diskonPersen"))));
  return {
    nama,
    kategori,
    harga,
    berat: toInt(formData.get("berat")) || (kategori === "Sepatu Tenis" ? 2000 : 500), // gram; sepatu default 2 kg
    diskonPersen,
    hargaDiskon: applyPct(harga, diskonPersen), // no-variant products use this directly
    varianLabel: ["Warna", "Ukuran", "Type"].includes(String(formData.get("varianLabel"))) ? String(formData.get("varianLabel")) : null,
    brand: ((formData.get("brand") as string) || "").trim() || null,
    deskripsi: ((formData.get("deskripsi") as string) || "").trim() || null,
    ukuran: formData.getAll("ukuran").map(String),
    status: (formData.get("status") as string) === "SOLD" ? ("SOLD" as const) : ("READY" as const), // "PREORDER" → READY + preorderId
    preorderId: (formData.get("status") as string) === "PREORDER" ? ((formData.get("preorderId") as string) || null) : null,
    stok: parseStok(formData.get("stok")), // non-varian: null = tak terbatas, angka = jumlah stok
    atribut: parseAtribut(formData),
  };
}

/** Koreksi filter shop dari input atr_<kunci> (dipisah koma). Kosong = ditebak otomatis dari nama. */
function parseAtribut(formData: FormData): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const [k, v] of formData.entries()) {
    if (!k.startsWith("atr_")) continue;
    let vals = String(v).split(",").map((x) => x.trim()).filter(Boolean);
    // Head size cukup diketik angka ("100", "98") → kelompok filter ("100 in²", "98–99 in²").
    if (k === "atr_head") vals = [...new Set(vals.map((x) => { const n = Number(x.match(/\d+(\.\d+)?/)?.[0]); return Number.isFinite(n) ? headLabel(n) : x; }))];
    if (vals.length) out[k.slice(4)] = vals;
  }
  return out;
}

/** Stok produk non-varian: kosong → null (tak terbatas), selain itu angka ≥ 0. */
function parseStok(raw: FormDataEntryValue | null): number | null {
  const s = String(raw ?? "").trim();
  if (s === "") return null;
  return Math.max(0, parseInt(s.replace(/\D/g, ""), 10) || 0);
}

type VariantInput = { warna: string; ukuran: string; harga: number; hargaDiskon: number | null; stok: number; gambar: string | null; urutan: number };

/** Parse the variant rows from the form (aligned arrays) and upload any new per-row photos.
 *  A row needs a warna + harga to count; blank rows are skipped.
 *  `pct` is the product-wide percent discount; a row's own discount price overrides it. */
async function parseVariants(formData: FormData, pct: number): Promise<VariantInput[]> {
  const warna = formData.getAll("v_warna").map(String);
  const ukuran = formData.getAll("v_ukuran").map(String);
  const harga = formData.getAll("v_harga").map(String);
  const diskon = formData.getAll("v_diskonpersen").map(String);
  const stok = formData.getAll("v_stok").map(String);
  const existing = formData.getAll("v_existingGambar").map(String);
  const files = formData.getAll("v_gambar");

  const out: VariantInput[] = [];
  for (let i = 0; i < warna.length; i++) {
    const w = (warna[i] || "").trim();
    const h = parseInt((harga[i] || "0").replace(/\D/g, ""), 10) || 0;
    if (!w || h <= 0) continue; // skip incomplete rows
    const f = files[i];
    let gambar: string | null = (existing[i] || "") || null;
    if (f instanceof File && f.size > 0) {
      if (!storageConfigured) throw new Error("Supabase Storage belum dikonfigurasi (cek .env).");
      gambar = await uploadFile(f, "products");
    }
    const vp = Math.min(90, Math.max(0, parseInt((diskon[i] || "0").replace(/\D/g, ""), 10) || 0));
    out.push({
      warna: w,
      ukuran: (ukuran[i] || "").trim(),
      harga: h,
      hargaDiskon: applyPct(h, vp > 0 ? vp : pct), // row % override, else product-wide %
      stok: parseInt((stok[i] || "0").replace(/\D/g, ""), 10) || 0,
      gambar,
      urutan: i,
    });
  }
  return out;
}

/** The product's headline price: the variant with the lowest effective price (discount if any),
 *  so shop sort/filter + Best Deal use the real cheapest. Else the product's own fields. */
function headlinePrice(variants: VariantInput[], data: { harga: number; hargaDiskon: number | null }) {
  if (!variants.length) return { harga: data.harga, hargaDiskon: data.hargaDiskon };
  const eff = (v: VariantInput) => v.hargaDiskon ?? v.harga;
  const cheapest = variants.reduce((a, b) => (eff(b) < eff(a) ? b : a));
  return { harga: cheapest.harga, hargaDiskon: cheapest.hargaDiskon };
}

/** Resolve the size chart: a newly uploaded file wins, else the existing/imported URL. */
async function resolveSizeChart(formData: FormData): Promise<string | null> {
  const file = formData.get("sizeChartFile");
  if (file instanceof File && file.size > 0) {
    if (!storageConfigured) throw new Error("Supabase Storage belum dikonfigurasi (cek .env).");
    return uploadFile(file, "sizecharts");
  }
  return ((formData.get("sizeChartUrl") as string) || "") || null;
}

export async function createProduct(formData: FormData) {
  requireSection("produk");
  const data = parseData(formData);
  if (!data.nama || !data.kategori) throw new Error("Nama dan kategori wajib diisi.");
  const existing = formData.getAll("existingGambar").map(String);
  const uploaded = await uploadImages(formData);
  const sizeChart = await resolveSizeChart(formData);
  const variants = await parseVariants(formData, data.diskonPersen);
  const headline = headlinePrice(variants, data);
  const slug = await uniqueProductSlug(data.nama, async (x) => !!(await prisma.product.findUnique({ where: { slug: x }, select: { id: true } })));
  await prisma.product.create({
    data: { ...data, ...headline, slug, stok: variants.length ? null : data.stok, gambar: [...existing, ...uploaded], sizeChart, variants: { create: variants } },
  });
  revalidatePublic();
  redirect("/dashboard");
}

export type ImportResult = {
  nama: string;
  harga: number;
  berat: number;
  brand: string | null;
  kategori: string;
  deskripsi: string | null;
  ukuran: string[];
  gambar: string[];
  sizeChart: string | null;
  variants: { warna: string; ukuran: string; harga: number; stok: number; gambar: string | null }[];
};

/** Import one product from a Tokopedia link: parse fields + re-host its images to Supabase.
 *  Returns `{ error }` on failure so the message survives Next.js production error masking. */
export async function importFromTokopedia(url: string): Promise<ImportResult | { error: string }> {
  requireSection("produk");
  let p;
  try {
    p = await fetchTokopedia(url);
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Gagal impor dari Tokopedia." };
  }
  const gambar: string[] = [];
  let sizeChart: string | null = null;
  if (storageConfigured) {
    for (const img of p.images) {
      try {
        gambar.push(await uploadFromUrl(img, "products"));
      } catch {
        /* skip a failed image, keep the rest */
      }
    }
    if (p.sizeChart) {
      try {
        sizeChart = await uploadFromUrl(p.sizeChart, "sizecharts");
      } catch {
        /* size chart optional */
      }
    }
  }

  // Re-host each colour's photo once, then map it onto every variant of that colour.
  const colorPhoto: Record<string, string | null> = {};
  if (storageConfigured) {
    for (const v of p.variants) {
      const key = v.warna.toLowerCase();
      if (v.gambarUrl && !(key in colorPhoto)) {
        try {
          colorPhoto[key] = await uploadFromUrl(v.gambarUrl, "products");
        } catch {
          colorPhoto[key] = null;
        }
      }
    }
  }
  const variants = p.variants.map((v) => ({
    warna: v.warna,
    ukuran: v.ukuran,
    harga: v.harga,
    stok: v.stok,
    gambar: colorPhoto[v.warna.toLowerCase()] ?? null,
  }));

  return {
    nama: p.nama,
    harga: p.harga,
    berat: p.berat,
    brand: p.brand,
    kategori: p.kategori,
    deskripsi: p.deskripsi,
    ukuran: p.ukuran,
    gambar,
    sizeChart,
    variants,
  };
}

export async function updateProduct(id: string, formData: FormData) {
  requireSection("produk");
  const data = parseData(formData);
  if (!data.nama || !data.kategori) throw new Error("Nama dan kategori wajib diisi.");
  const existing = formData.getAll("existingGambar").map(String);
  const uploaded = await uploadImages(formData);
  const sizeChart = await resolveSizeChart(formData);
  const variants = await parseVariants(formData, data.diskonPersen);
  const headline = headlinePrice(variants, data);
  // Slug dibuat sekali (produk lama tanpa slug); tak diubah saat ganti nama supaya link lama tetap jalan.
  const cur = await prisma.product.findUnique({ where: { id }, select: { slug: true, atribut: true } });
  // kunci internal "_..." (mis. _induk/_varianAsal dari scripts/split-raket.ts) tidak ada di form → pertahankan
  const internal = Object.fromEntries(Object.entries((cur?.atribut ?? {}) as Record<string, string[]>).filter(([k]) => k.startsWith("_")));
  data.atribut = { ...internal, ...data.atribut };
  const slug = cur?.slug ?? (await uniqueProductSlug(data.nama, async (x) => !!(await prisma.product.findFirst({ where: { slug: x, id: { not: id } }, select: { id: true } }))));
  await prisma.product.update({
    where: { id },
    data: {
      ...data,
      ...headline,
      slug,
      stok: variants.length ? null : data.stok,
      gambar: [...existing, ...uploaded],
      sizeChart,
      variants: { deleteMany: {}, create: variants }, // replace the whole set
    },
  });
  revalidatePublic(id);
  redirect("/dashboard");
}

export async function deleteProduct(id: string) {
  requireSection("produk");
  await prisma.product.delete({ where: { id } });
  revalidatePublic(id);
}

export async function setStatus(id: string, status: "READY" | "SOLD") {
  requireSection("produk");
  await prisma.product.update({ where: { id }, data: { status } });
  revalidatePublic(id);
}

/** Terapkan event/promo ke produk terpilih: set diskon %, flag event, + opsi carousel landing.
 *  Diskon dipakai lewat field hargaDiskon/diskonPersen yang sudah ada (card & checkout otomatis ikut). */
export async function applyEvent(formData: FormData) {
  requireSection("produk");
  const ids = formData.getAll("eventIds").map(String).filter(Boolean);
  const pct = Math.min(90, Math.max(1, toInt(formData.get("diskonPersen"))));
  const carousel = formData.get("eventCarousel") != null;
  const eventNama = ((formData.get("eventNama") as string) || "").trim() || null;
  if (!ids.length || pct <= 0) redirect("/dashboard/promo");
  for (const id of ids) {
    const p = await prisma.product.findUnique({ where: { id }, select: { harga: true, variants: { select: { id: true, harga: true } } } });
    if (!p) continue;
    // ponytail: event menimpa diskon manual produk; hapus event mengembalikan ke non-diskon.
    for (const v of p.variants) await prisma.productVariant.update({ where: { id: v.id }, data: { hargaDiskon: applyPct(v.harga, pct) } });
    const headline = p.variants.length
      ? p.variants.reduce((a, b) => (applyPct(b.harga, pct)! < applyPct(a.harga, pct)! ? b : a))
      : null;
    await prisma.product.update({
      where: { id },
      data: { diskonPersen: pct, eventAktif: true, eventCarousel: carousel, eventNama, hargaDiskon: headline ? applyPct(headline.harga, pct) : applyPct(p.harga, pct) },
    });
  }
  revalidatePublic();
  redirect("/dashboard/promo");
}

/** Keluarkan produk dari event: balikin harga normal (diskon dicabut). */
export async function clearEvent(id: string) {
  requireSection("produk");
  const p = await prisma.product.findUnique({ where: { id }, select: { variants: { select: { id: true } } } });
  if (!p) return;
  for (const v of p.variants) await prisma.productVariant.update({ where: { id: v.id }, data: { hargaDiskon: null } });
  await prisma.product.update({ where: { id }, data: { diskonPersen: 0, eventAktif: false, eventCarousel: false, eventNama: null, hargaDiskon: null } });
  revalidatePublic(id);
}

export async function createHeroSlide(formData: FormData) {
  requireSection("hero");
  const file = formData.get("gambar");
  if (!(file instanceof File) || file.size === 0) throw new Error("Pilih gambar dulu.");
  const mobileFile = formData.get("gambarMobile");
  const url = await uploadFile(file, "hero");
  const mobileUrl =
    mobileFile instanceof File && mobileFile.size > 0 ? await uploadFile(mobileFile, "hero") : null;
  const pos = formData.get("posisi") as string;
  if (pos === "tools-match" || pos === "tools-compare") await prisma.heroSlide.deleteMany({ where: { posisi: pos } }); // 1 foto per tool
  await prisma.heroSlide.create({
    data: {
      gambar: url,
      gambarMobile: mobileUrl,
      link: ((formData.get("link") as string) || "").trim() || null,
      urutan: parseInt((formData.get("urutan") as string) || "0", 10) || 0,
      posisi: ["samping", "tools-match", "tools-compare"].includes(formData.get("posisi") as string) ? (formData.get("posisi") as string) : "utama",
    },
  });
  revalidatePath("/");
  revalidatePath("/dashboard");
  redirect("/dashboard");
}

export async function deleteHeroSlide(id: string) {
  requireSection("hero");
  await prisma.heroSlide.delete({ where: { id } });
  revalidatePath("/");
  revalidatePath("/dashboard");
}

// ---------- Our Store (cabang) ----------

export async function createStore(formData: FormData) {
  requireSection("store");
  const nama = ((formData.get("nama") as string) || "").trim();
  const alamat = ((formData.get("alamat") as string) || "").trim();
  if (!nama || !alamat) throw new Error("Nama & alamat store wajib diisi.");
  const foto = await uploadOneImage(formData, "stores"); // pakai input name="gambar"
  await prisma.store.create({
    data: {
      nama,
      alamat,
      jam: ((formData.get("jam") as string) || "").trim() || null,
      maps: ((formData.get("maps") as string) || "").trim() || null,
      foto,
      urutan: parseInt((formData.get("urutan") as string) || "0", 10) || 0,
    },
  });
  revalidatePath("/");
  revalidatePath("/dashboard");
  redirect("/dashboard");
}

export async function deleteStore(id: string) {
  requireSection("store");
  await prisma.store.delete({ where: { id } });
  revalidatePath("/");
  revalidatePath("/dashboard");
}

// ---------- Brand Popular (carousel landing → filter shop) ----------

export async function createPopularBrand(formData: FormData) {
  requireSection("brand");
  const nama = ((formData.get("nama") as string) || "").trim();
  if (!nama) throw new Error("Nama brand wajib diisi.");
  const foto = await uploadOneImage(formData, "brands"); // input name="gambar"
  if (!foto) throw new Error("Pilih foto brand dulu.");
  await prisma.popularBrand.create({
    data: { nama, foto, urutan: parseInt((formData.get("urutan") as string) || "0", 10) || 0 },
  });
  revalidatePath("/");
  revalidatePath("/dashboard");
  redirect("/dashboard");
}

export async function deletePopularBrand(id: string) {
  requireSection("brand");
  await prisma.popularBrand.delete({ where: { id } });
  revalidatePath("/");
  revalidatePath("/dashboard");
}

// ---------- Articles ----------

function revalidateArticles(id?: string) {
  revalidatePath("/");
  revalidatePath("/articles");
  revalidatePath("/dashboard");
  if (id) revalidatePath(`/articles/${id}`);
  revalidatePath("/articles/[id]", "page"); // URL artikel pakai slug → segarkan semua halaman artikel
  revalidatePath("/product/[id]", "page"); // "Artikel terkait" di halaman produk
}

function parseArticle(formData: FormData) {
  const judul = ((formData.get("judul") as string) || "").trim();
  const konten = ((formData.get("konten") as string) || "").trim();
  const tglRaw = (formData.get("tanggal") as string) || "";
  return {
    judul,
    konten,
    tag: ((formData.get("tag") as string) || "").trim() || null,
    penulis: ((formData.get("penulis") as string) || "").trim() || "admin",
    excerpt: ((formData.get("excerpt") as string) || "").trim() || null,
    gambarKet: ((formData.get("gambarKet") as string) || "").trim().slice(0, 200) || null,
    seoJudul: ((formData.get("seoJudul") as string) || "").replace(/\s+/g, " ").trim().slice(0, 120) || null,
    seoDesk: ((formData.get("seoDesk") as string) || "").replace(/\s+/g, " ").trim().slice(0, 300) || null,
    faq: ((formData.get("faq") as string) || "").trim().slice(0, 10000) || null,
    tanggal: tglRaw ? new Date(tglRaw) : new Date(),
  };
}

/** Editor artikel: upload 1 foto untuk disisipkan di tengah artikel (sudah dikompres di browser). */
export async function uploadFotoArtikel(fd: FormData): Promise<{ url?: string; error?: string }> {
  requireSection("artikel");
  const f = fd.get("file");
  if (!(f instanceof File) || !f.size) return { error: "Foto kosong." };
  if (!f.type.startsWith("image/") || f.size > 4_300_000) return { error: "Foto tidak valid atau lebih dari 4 MB." };
  if (!storageConfigured) return { error: "Storage belum dikonfigurasi." };
  try {
    return { url: await uploadFile(f, "articles") };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Upload gagal." };
  }
}

/** Editor artikel: cari produk untuk carousel di tengah artikel. */
export async function cariProdukArtikel(q: string): Promise<{ id: string; nama: string; gambar: string | null; harga: number }[]> {
  requireSection("artikel");
  const kata = q.trim().slice(0, 60);
  const ps = await prisma.product.findMany({
    where: kata ? { nama: { contains: kata, mode: "insensitive" } } : {},
    orderBy: { updatedAt: "desc" },
    take: 12,
    select: { id: true, nama: true, gambar: true, harga: true },
  });
  return ps.map((p) => ({ id: p.id, nama: p.nama, gambar: p.gambar[0] ?? null, harga: p.harga }));
}

/** Upload a single optional image under `name="gambar"`; null if none picked. */
async function uploadOneImage(formData: FormData, folder: string): Promise<string | null> {
  const file = formData.get("gambar");
  if (!(file instanceof File) || file.size === 0) return null;
  if (!storageConfigured) throw new Error("Supabase Storage belum dikonfigurasi (cek .env).");
  return uploadFile(file, folder);
}

export async function createArticle(formData: FormData) {
  requireSection("artikel");
  const data = parseArticle(formData);
  if (!data.judul || !data.konten) throw new Error("Judul dan konten wajib diisi.");
  const gambar = await uploadOneImage(formData, "articles");
  const slug = await uniqueArticleSlug(data.judul);
  await prisma.article.create({ data: { ...data, slug, gambar } });
  revalidateArticles();
  redirect("/dashboard");
}

export async function updateArticle(id: string, formData: FormData) {
  requireSection("artikel");
  const data = parseArticle(formData);
  if (!data.judul || !data.konten) throw new Error("Judul dan konten wajib diisi.");
  const uploaded = await uploadOneImage(formData, "articles");
  const existing = ((formData.get("existingGambar") as string) || "") || null;
  // Slug stabil (jaga SEO/link lama) kecuali diganti manual di panel SEO → slug lama disimpan untuk redirect 301.
  const cur = await prisma.article.findUnique({ where: { id }, select: { slug: true, slugLama: true } });
  const minta = slugify(((formData.get("slug") as string) || "").trim());
  let slug = cur?.slug ?? (await uniqueArticleSlug(data.judul, id));
  let slugLama = cur?.slugLama ?? [];
  if (minta && minta !== slug) {
    const baru = await uniqueArticleSlug(minta, id);
    slugLama = [...new Set([...slugLama, slug])].filter((x) => x !== baru);
    slug = baru;
  }
  await prisma.article.update({ where: { id }, data: { ...data, slug, slugLama, diubah: new Date(), gambar: uploaded ?? existing } });
  revalidateArticles(id);
  redirect("/dashboard");
}

export async function deleteArticle(id: string) {
  requireSection("artikel");
  await prisma.article.delete({ where: { id } });
  revalidateArticles(id);
}

export async function deleteSponsorship(id: string) {
  requireSection("sponsor");
  await prisma.sponsorshipSubmission.delete({ where: { id } });
  revalidatePath("/dashboard");
}

// ---------- Orders (admin) ----------

function revalidateOrder(id: string) {
  revalidatePath("/dashboard/orders");
  revalidatePath(`/order/${id}`);
}

/** Konfirmasi pembayaran manual (transfer) — sama efeknya dgn webhook DOKU:
 *  potong stok + kirim event "paid" ke n8n. */
export async function adminMarkPaid(id: string) {
  requireSection("pesanan");
  await markOrderPaid(id, { metodeBayar: "Manual" });
  revalidateOrder(id);
}

/** Simpan nomor resi → status DIKIRIM → kirim event "shipped" ke n8n (WA resi ke customer). */
export async function adminMarkShipped(id: string, resi: string, kurir?: string) {
  requireSection("pesanan");
  await markOrderShipped(id, resi, kurir);
  revalidateOrder(id);
}

/** Tandai pesanan sudah diterima customer → status DELIVERED (customer bisa menilai). */
export async function adminMarkDelivered(id: string) {
  requireSection("pesanan");
  await markOrderDelivered(id);
  revalidateOrder(id);
}

export async function adminCancelOrder(id: string) {
  requireSection("pesanan");
  await cancelOrder(id);
  revalidateOrder(id);
}

/** Hapus permanen pesanan yang sudah selesai (Batal / Diterima). Item & review
 *  ikut terhapus (cascade). Tidak boleh menghapus pesanan yang masih berjalan. */
export async function adminDeleteOrder(id: string) {
  requireSection("pesanan");
  const o = await prisma.order.findUnique({ where: { id }, select: { status: true } });
  if (!o || (o.status !== "CANCELLED" && o.status !== "DELIVERED" && o.status !== "SHIPPED")) return;
  await prisma.order.delete({ where: { id } });
  revalidatePath("/dashboard/orders");
}

// ── Pre-order ────────────────────────────────────────────────────────────────
// Upload satu file bernama <field> ke Storage → URL, atau null kalau kosong.
async function uploadNamedImage(formData: FormData, field: string): Promise<string | null> {
  const f = formData.get(field);
  if (!(f instanceof File) || f.size === 0) return null;
  if (!storageConfigured) throw new Error("Supabase Storage belum dikonfigurasi (cek .env).");
  return uploadFile(f, "preorder");
}

// Upload beberapa file bernama <field> ke Storage → array URL (kosong kalau tak ada).
async function uploadNamedImages(formData: FormData, field: string): Promise<string[]> {
  const files = formData.getAll(field).filter((f): f is File => f instanceof File && f.size > 0);
  if (files.length === 0) return [];
  if (!storageConfigured) throw new Error("Supabase Storage belum dikonfigurasi (cek .env).");
  const urls: string[] = [];
  for (const f of files) urls.push(await uploadFile(f, "preorder"));
  return urls;
}

// Parse varian PO dari field array v_* (warna/ukuran/harga/stok/foto). Tanpa diskon.
async function parsePreorderVariants(formData: FormData) {
  const warna = formData.getAll("v_warna").map(String);
  const ukuran = formData.getAll("v_ukuran").map(String);
  const harga = formData.getAll("v_harga").map(String);
  const stok = formData.getAll("v_stok").map(String);
  const fotosRaw = formData.getAll("v_fotos").map(String); // JSON url[] per baris (sudah di-upload dari browser)
  const out: { warna: string; ukuran: string | null; harga: number; stok: number; gambar: string | null; fotos: string[]; urutan: number }[] = [];
  for (let i = 0; i < warna.length; i++) {
    const w = (warna[i] || "").trim();
    const h = parseInt((harga[i] || "0").replace(/\D/g, ""), 10) || 0;
    if (!w || h <= 0) continue; // lewati baris belum lengkap
    let fotos: string[] = [];
    try { fotos = (JSON.parse(fotosRaw[i] || "[]") as unknown[]).filter((u): u is string => typeof u === "string" && /^https:\/\//.test(u)).slice(0, 20); } catch { /* abaikan */ }
    out.push({ warna: w, ukuran: (ukuran[i] || "").trim() || null, harga: h, stok: parseInt((stok[i] || "0").replace(/\D/g, ""), 10) || 0, gambar: fotos[0] ?? null, fotos, urutan: i });
  }
  return out;
}

/** Dashboard PO: upload 1 foto varian (sudah dikompres di browser) → URL. Satu-satu supaya tak kena batas 4,5 MB. */
export async function uploadFotoPreorder(fd: FormData): Promise<{ url?: string; error?: string }> {
  requireSection("pesanan");
  const f = fd.get("file");
  if (!(f instanceof File) || !f.size) return { error: "Foto kosong." };
  if (!f.type.startsWith("image/") || f.size > 4_300_000) return { error: "Foto tidak valid atau lebih dari 4 MB." };
  if (!storageConfigured) return { error: "Storage belum dikonfigurasi." };
  try {
    return { url: await uploadFile(f, "products") };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Upload gagal." };
  }
}


function revalidatePreorder() {
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/preorder");
  revalidatePath("/preorder");
}

/** Tambah produk pre-order (foto via Supabase Storage, sama seperti produk biasa). */
export async function createPreorderProduct(formData: FormData) {
  requireSection("pesanan");
  const nama = ((formData.get("nama") as string) || "").trim();
  const harga = toInt(formData.get("harga"));
  if (!nama || harga <= 0) throw new Error("Nama dan harga wajib diisi.");
  const deskripsi = ((formData.get("deskripsi") as string) || "").trim() || null;
  const tagline = ((formData.get("tagline") as string) || "").trim() || null;
  const slogan = ((formData.get("slogan") as string) || "").trim() || null;
  // Estimasi dari <input type="date"> (YYYY-MM-DD) → "Available starting 30 November 2026".
  const estRaw = ((formData.get("estimasi") as string) || "").trim();
  let estimasi: string | null = null;
  let launchAt: Date | null = null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(estRaw)) {
    const [y, m, d] = estRaw.split("-").map(Number);
    launchAt = new Date(y, m - 1, d);
    estimasi = "Available starting " + launchAt.toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" });
  }
  const isiBox = ((formData.get("isiBox") as string) || "").split("\n").map((s) => s.trim()).filter(Boolean);
  const lunasBenefits = ((formData.get("lunasBenefits") as string) || "").split("\n").map((s) => s.trim()).filter(Boolean);
  const kuota = toInt(formData.get("kuota")) || null;
  const dpMin = formData.get("dpMinOn") ? 100_000 : 0; // checkbox dashboard: pakai DP minimal 100rb atau tidak
  const showOnLanding = formData.get("showOnLanding") != null; // tampil di hero landing atau cuma di /preorder
  const bonusNama = ((formData.get("bonusNama") as string) || "").trim() || null;
  const bonusDeskripsi = ((formData.get("bonusDeskripsi") as string) || "").trim() || null;
  const variants = formData.get("hasVariants") ? await parsePreorderVariants(formData) : [];
  const varianLabel = ((formData.get("varianLabel") as string) || "").trim() || null;
  const gambar = await uploadImages(formData);
  const bannersDesktop = await uploadNamedImages(formData, "bannersDesktop");
  const bannersMobile = await uploadNamedImages(formData, "bannersMobile");
  const bonusFoto = await uploadNamedImage(formData, "bonusFoto");
  const sizeChart = await uploadNamedImage(formData, "sizeChart");
  await prisma.preorderProduct.create({
    data: { nama, tagline, slogan, harga, deskripsi, estimasi, launchAt, isiBox, lunasBenefits, kuota, dpMin, showOnLanding, varianLabel, sizeChart, gambar, bannersDesktop, bannersMobile, bonusNama, bonusDeskripsi, bonusFoto, ...(variants.length ? { variants: { create: variants } } : {}) },
  });
  revalidatePreorder();
  redirect("/dashboard");
}

/** Edit produk pre-order. Foto kosong = pertahankan yang lama. Varian tidak diubah di sini. */
export async function updatePreorderProduct(id: string, formData: FormData) {
  requireSection("pesanan");
  const cur = await prisma.preorderProduct.findUnique({ where: { id } });
  if (!cur) throw new Error("Produk PO tidak ditemukan.");
  const nama = ((formData.get("nama") as string) || "").trim();
  const harga = toInt(formData.get("harga"));
  if (!nama || harga <= 0) throw new Error("Nama dan harga wajib diisi.");
  const deskripsi = ((formData.get("deskripsi") as string) || "").trim() || null;
  const tagline = ((formData.get("tagline") as string) || "").trim() || null;
  const slogan = ((formData.get("slogan") as string) || "").trim() || null;
  // Estimasi: hanya diganti kalau admin pilih tanggal baru; kalau kosong, pakai lama.
  const estRaw = ((formData.get("estimasi") as string) || "").trim();
  let estimasi = cur.estimasi;
  let launchAt = cur.launchAt;
  if (/^\d{4}-\d{2}-\d{2}$/.test(estRaw)) {
    const [y, m, d] = estRaw.split("-").map(Number);
    launchAt = new Date(y, m - 1, d);
    estimasi = "Available starting " + launchAt.toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" });
  }
  const isiBox = ((formData.get("isiBox") as string) || "").split("\n").map((s) => s.trim()).filter(Boolean);
  const lunasBenefits = ((formData.get("lunasBenefits") as string) || "").split("\n").map((s) => s.trim()).filter(Boolean);
  const kuota = toInt(formData.get("kuota")) || null;
  const dpMin = formData.get("dpMinOn") ? 100_000 : 0;
  const showOnLanding = formData.get("showOnLanding") != null;
  const bonusNama = ((formData.get("bonusNama") as string) || "").trim() || null;
  const bonusDeskripsi = ((formData.get("bonusDeskripsi") as string) || "").trim() || null;
  const newGambar = await uploadImages(formData);
  const newBannersDesktop = await uploadNamedImages(formData, "bannersDesktop");
  const newBannersMobile = await uploadNamedImages(formData, "bannersMobile");
  const bonusFoto = (await uploadNamedImage(formData, "bonusFoto")) ?? cur.bonusFoto;
  const sizeChart = (await uploadNamedImage(formData, "sizeChart")) ?? cur.sizeChart;
  // Varian: kalau admin centang "punya varian" → ganti seluruh set. Kalau tidak → biarkan.
  const newVariants = formData.get("hasVariants") ? await parsePreorderVariants(formData) : null;
  const varianLabel = ((formData.get("varianLabel") as string) || "").trim() || null;
  await prisma.preorderProduct.update({
    where: { id },
    data: {
      nama, tagline, slogan, harga, deskripsi, estimasi, launchAt, isiBox, lunasBenefits, kuota, dpMin, showOnLanding, bonusNama, bonusDeskripsi, bonusFoto, sizeChart,
      ...(newGambar.length ? { gambar: newGambar } : {}),
      ...(newBannersDesktop.length ? { bannersDesktop: newBannersDesktop } : {}),
      ...(newBannersMobile.length ? { bannersMobile: newBannersMobile } : {}),
      ...(newVariants ? { variants: { deleteMany: {}, create: newVariants }, varianLabel } : {}),
    },
  });
  revalidatePreorder();
  redirect("/dashboard");
}

export async function deletePreorderProduct(id: string) {
  requireSection("pesanan");
  await prisma.preorderProduct.delete({ where: { id } });
  revalidatePreorder();
}

export async function togglePreorderProduct(id: string) {
  requireSection("pesanan");
  const p = await prisma.preorderProduct.findUnique({ where: { id }, select: { isActive: true } });
  if (p) await prisma.preorderProduct.update({ where: { id }, data: { isActive: !p.isActive } });
  revalidatePreorder();
}

/** Barang ready → kirim link pelunasan (nominal kekurangan) via WA ke customer. */
export async function adminPreorderReady(id: string, kekurangan: number) {
  requireSection("pesanan");
  await confirmPreorderReady(id, kekurangan);
  revalidatePreorder();
}

/** Manual: tandai pembayaran pertama diterima (fallback kalau webhook DOKU tak masuk). */
export async function adminPreorderMarkPaid(id: string) {
  requireSection("pesanan");
  await markPreorderDpPaid(id, "MANUAL");
  revalidatePreorder();
}

/** Manual: tandai PELUNASAN diterima (fallback kalau webhook DOKU tak masuk) → LUNAS + WA #6. */
export async function adminPreorderMarkLunas(id: string) {
  requireSection("pesanan");
  await markPreorderLunasById(id, "MANUAL");
  revalidatePreorder();
}

export async function adminPreorderArrived(id: string) {
  requireSection("pesanan");
  await confirmPreorderArrivedLunas(id);
  revalidatePreorder();
}

export async function adminPreorderShipped(id: string, resi: string, kurir?: string) {
  requireSection("pesanan");
  await markPreorderShipped(id, resi, kurir);
  revalidatePreorder();
}

export async function adminCancelPreorder(id: string) {
  requireSection("pesanan");
  await cancelPreorder(id);
  revalidatePreorder();
}

export async function adminDeletePreorder(id: string) {
  requireSection("pesanan");
  const o = await prisma.preorderOrder.findUnique({ where: { id }, select: { status: true } });
  if (!o || (o.status !== "CANCELLED" && o.status !== "LUNAS" && o.status !== "SHIPPED")) return;
  await prisma.preorderOrder.delete({ where: { id } });
  revalidatePreorder();
}

// ── Kupon ──────────────────────────────────────────────────────────────────
export type CouponState = { error?: string; ok?: boolean };

/** Buat kupon. scope "products" → simpan daftar productIds; "all" → kosong (semua produk). */
export async function createCoupon(_prev: CouponState, formData: FormData): Promise<CouponState> {
  requireSection("kupon");
  const code = ((formData.get("code") as string) || "").trim().toUpperCase().replace(/\s+/g, "");
  if (!/^[A-Z0-9]{3,20}$/.test(code)) return { error: "Kode kupon 3-20 karakter, huruf/angka saja." };

  const type = (formData.get("type") as string) === "amount" ? "amount" : "percent";
  const raw = toInt(formData.get("value"));
  let value: number;
  if (type === "amount") {
    value = Math.max(1, raw);
    if (value <= 0) return { error: "Nominal potongan harus lebih dari 0." };
  } else {
    value = Math.min(100, Math.max(1, raw));
    if (raw < 1 || raw > 100) return { error: "Persen potongan harus 1-100." };
  }

  const scope = (formData.get("scope") as string) || "all";
  const productIds = scope === "products" ? formData.getAll("productIds").map(String).filter(Boolean) : [];
  const categories = scope === "category" ? formData.getAll("categories").map(String).filter(Boolean) : [];
  if (scope === "products" && productIds.length === 0) return { error: "Pilih minimal satu produk untuk kupon produk tertentu." };
  if (scope === "category" && categories.length === 0) return { error: "Pilih minimal satu kategori." };

  const exists = await prisma.coupon.findUnique({ where: { code } });
  if (exists) return { error: `Kupon "${code}" sudah ada.` };

  await prisma.coupon.create({ data: { code, type, value, productIds, categories } });
  revalidatePath("/dashboard");
  return { ok: true };
}

export async function deleteCoupon(id: string) {
  requireSection("kupon");
  await prisma.coupon.delete({ where: { id } });
  revalidatePath("/dashboard");
}

export async function toggleCoupon(id: string) {
  requireSection("kupon");
  const c = await prisma.coupon.findUnique({ where: { id } });
  if (c) await prisma.coupon.update({ where: { id }, data: { active: !c.active } });
  revalidatePath("/dashboard");
}

// ── Ganti kata sandi (role sendiri) ─────────────────────────────────────────
export type PasswordState = { error?: string; ok?: boolean };

export async function changePassword(_prev: PasswordState, formData: FormData): Promise<PasswordState> {
  const role = currentRole();
  if (!role) return { error: "Sesi berakhir. Login ulang." };
  const lama = (formData.get("lama") as string) || "";
  const baru = (formData.get("baru") as string) || "";
  const konfirmasi = (formData.get("konfirmasi") as string) || "";
  if (baru.length < 6) return { error: "Kata sandi baru minimal 6 karakter." };
  if (baru !== konfirmasi) return { error: "Konfirmasi kata sandi tidak cocok." };
  if (!(await roleMatches(role.key, lama))) return { error: "Kata sandi lama salah." };
  await setRolePassword(role.key, baru);
  return { ok: true };
}

// ──────────────── Event Demo: Kampanye & Klaim (admin) ────────────────

// Lokasi demo: hanya 3 cabang; nilai lain / kosong → null.
const DEMO_LOCATIONS = ["Jogja", "Solo", "Semarang"];
function demoLocation(formData: FormData): string | null {
  const v = ((formData.get("location") as string) || "").trim();
  return DEMO_LOCATIONS.includes(v) ? v : null;
}

export async function createCampaign(formData: FormData) {
  requireSection("event");
  const brand = ((formData.get("brand") as string) || "").trim();
  const productType = ((formData.get("productType") as string) || "").trim();
  const title = ((formData.get("title") as string) || "").trim();
  const description = ((formData.get("description") as string) || "").trim();
  if (!brand || !title || !productType) throw new Error("Brand, judul, dan jenis produk wajib diisi.");
  const banner = await uploadOneImage(formData, "events"); // input name="gambar"
  const location = demoLocation(formData);
  // Periode (startDate/endDate) diisi nanti saat ACC brand.
  await prisma.demoCampaign.create({
    data: { brand, productType, title, description, banner, location },
  });
  revalidatePath("/dashboard/event");
  revalidatePath("/event");
  redirect("/dashboard/event");
}

/** Edit isi kampanye (brand/produk/judul/deskripsi, banner & periode opsional). */
export async function updateCampaign(formData: FormData) {
  requireSection("event");
  const id = ((formData.get("id") as string) || "").trim();
  const brand = ((formData.get("brand") as string) || "").trim();
  const productType = ((formData.get("productType") as string) || "").trim();
  const title = ((formData.get("title") as string) || "").trim();
  const description = ((formData.get("description") as string) || "").trim();
  if (!id) throw new Error("Kampanye tidak ditemukan.");
  if (!brand || !title || !productType) throw new Error("Brand, judul, dan jenis produk wajib diisi.");
  const startRaw = (formData.get("startDate") as string) || "";
  const endRaw = (formData.get("endDate") as string) || "";
  const data: Record<string, unknown> = { brand, productType, title, description, location: demoLocation(formData) };
  const banner = await uploadOneImage(formData, "events"); // null kalau tak ganti
  if (banner) data.banner = banner;
  if (startRaw && endRaw) {
    if (endRaw < startRaw) throw new Error("Periode selesai harus setelah mulai.");
    data.startDate = new Date(startRaw);
    data.endDate = new Date(endRaw);
  }
  await prisma.demoCampaign.update({ where: { id }, data });
  revalidatePath("/dashboard/event");
  revalidatePath("/event");
}

export async function toggleCampaign(id: string) {
  requireSection("event");
  const c = await prisma.demoCampaign.findUnique({ where: { id }, select: { isActive: true } });
  if (c) await prisma.demoCampaign.update({ where: { id }, data: { isActive: !c.isActive } });
  revalidatePath("/dashboard/event");
  revalidatePath("/event");
}

export async function deleteCampaign(id: string) {
  requireSection("event");
  await prisma.demoCampaign.delete({ where: { id } });
  revalidatePath("/dashboard/event");
  revalidatePath("/event");
}

/** ACC brand: pindahkan kampanye dari "Coming soon" (rencana) ke "Now" (siap diklaim), atau sebaliknya. */
/** ACC brand: set periode (mulai–selesai) lalu tandai brandApproved → masuk "Now" (siap diklaim). */
export async function approveCampaign(formData: FormData) {
  requireSection("event");
  const id = ((formData.get("id") as string) || "").trim();
  const startRaw = (formData.get("startDate") as string) || "";
  const endRaw = (formData.get("endDate") as string) || "";
  if (!startRaw || !endRaw) throw new Error("Periode mulai & selesai wajib diisi.");
  if (endRaw < startRaw) throw new Error("Periode selesai harus setelah mulai.");
  await prisma.demoCampaign.update({
    where: { id },
    data: { brandApproved: true, startDate: new Date(startRaw), endDate: new Date(endRaw) },
  });
  revalidatePath("/dashboard/event");
  revalidatePath("/event");
}

/** Batal ACC: kembalikan ke "Coming soon" (periode tetap tersimpan untuk ACC ulang). */
export async function unapproveCampaign(id: string) {
  requireSection("event");
  await prisma.demoCampaign.update({ where: { id }, data: { brandApproved: false } });
  revalidatePath("/dashboard/event");
  revalidatePath("/event");
}

/** ACC / tolak akun komunitas baru. ACC → buat password & kirim akses via WA. */
export async function decideCommunity(id: string, decision: "accepted" | "rejected") {
  requireSection("event");
  const c = await prisma.community.findUnique({ where: { id } });
  if (!c || c.status !== "pending") return;

  if (decision === "accepted") {
    const password = `${c.instagram}${Math.floor(100 + Math.random() * 900)}`;
    const { count } = await prisma.community.updateMany({ where: { id, status: "pending" }, data: { status: "accepted", passwordHash: hashPassword(password) } });
    if (!count) return; // sudah diputuskan request lain (klik dobel)
    await sendWa(
      c.waPhone,
      `✅ *Akun komunitas ${c.name} disetujui!*\n\n*Akses login:*\nPassword: ${password}\n\nLogin di tirtonic.com/komunitas untuk klaim demo produk brand. Cukup pakai password ini. 🎾`,
    );
  } else {
    const { count } = await prisma.community.updateMany({ where: { id, status: "pending" }, data: { status: "rejected" } });
    if (!count) return;
    await sendWa(c.waPhone, `Mohon maaf, pendaftaran komunitas *${c.name}* belum bisa kami setujui saat ini. 🙏`);
  }
  revalidatePath("/dashboard/event");
}

/** Tandai produk demo sudah diambil komunitas (dipanggil saat admin scan QR). */
export async function markPickedUp(token: string) {
  if (!can("event") && !can("stringing")) throw new Error("Unauthorized"); // kasir/stringer di toko juga boleh
  const claimId = verifyPickupToken(token);
  if (!claimId) return;
  // Komunitas yang belum upload foto kegiatan demo sebelumnya → tidak boleh ambil produk demo baru.
  const c = await prisma.demoClaim.findUnique({ where: { id: claimId }, select: { communityId: true } });
  if (c) {
    const returned = await prisma.demoClaim.findMany({ where: { communityId: c.communityId, id: { not: claimId }, returnedAt: { not: null } }, select: { id: true, returnedAt: true } });
    if ((await claimsOwingPhoto(returned)).length) return;
  }
  // updateMany + pickedUpAt null → idempoten, pertahankan waktu ambil pertama.
  await prisma.demoClaim.updateMany({ where: { id: claimId, pickedUpAt: null }, data: { pickedUpAt: new Date() } });
  revalidatePath("/dashboard/event");
  revalidatePath("/komunitas");
}

/** Tandai produk demo sudah dikembalikan ke toko (dipanggil saat admin scan QR). */
export async function markReturned(token: string) {
  if (!can("event") && !can("stringing")) throw new Error("Unauthorized"); // kasir/stringer di toko juga boleh
  const claimId = verifyReturnToken(token);
  if (!claimId) return;
  // idempoten; pertahankan waktu kembali pertama.
  const { count } = await prisma.demoClaim.updateMany({ where: { id: claimId, returnedAt: null }, data: { returnedAt: new Date() } });
  if (count) await afterDemoReturned(claimId); // hanya scan pertama → WA & voucher tak dobel
  revalidatePath("/dashboard/event");
  revalidatePath("/komunitas");
}

/** Produk demo kembali → WA terima kasih + minta upload foto ke komunitas; peserta diberi tahu voucher menyusul (dirilis setelah foto diupload). */
async function afterDemoReturned(claimId: string) {
  const claim = await prisma.demoClaim.findUnique({
    where: { id: claimId },
    include: {
      campaign: { select: { brand: true, productType: true } },
      community: { select: { name: true, waPhone: true } },
      participants: { where: { status: "accepted" } },
    },
  });
  if (!claim) return;
  const produk = `${claim.campaign.brand} ${claim.campaign.productType}`;
  const site = (process.env.NEXT_PUBLIC_SITE_URL || "https://tirtonic.com").replace(/\/$/, "");
  const peserta = claim.participants.length ? `\n\nSetelah foto diupload, ${claim.participants.length} peserta otomatis dapat voucher Rp 50.000 dari Tirtonic.` : "";
  // komunitas + PIC acara (kalau beda nomor)
  for (const to of new Set([claim.community.waPhone, claim.eventPicPhone])) {
    await sendWa(
      to,
      `🙏 Terima kasih ${claim.community.name}!\n\nProduk demo ${produk} sudah kami terima kembali. Terima kasih sudah menyelenggarakan demo bareng Tirtonic 🎾\n\nSilakan upload semua foto dokumentasi kegiatan di dashboard komunitas:\n${site}/komunitas${peserta}\n\n(Foto kegiatan wajib diupload sebelum bisa klaim demo berikutnya.)`,
    );
  }
  for (const p of claim.participants) {
    await sendWa(
      p.phone,
      `🎾 Terima kasih ${p.name} sudah ikut demo ${produk} bareng ${claim.community.name} & Tirtonic!\n\nKamu akan mendapat *voucher potongan Rp 50.000* 🎁 setelah panitia mengupload foto dokumentasi kegiatan. Kodenya nanti kami kirim lewat WA ini.`,
    );
  }
}

/** Hapus 1 pengajuan/klaim demo (cascade: peserta ikut terhapus). */
export async function deleteClaim(id: string) {
  requireSection("event");
  await prisma.demoClaim.delete({ where: { id } }).catch(() => {});
  revalidatePath("/dashboard/event");
  revalidatePath("/event");
  revalidatePath("/komunitas");
}

/** Admin toko masuk sebagai komunitas (bantu klaim demo dll). Cuma akun yang sudah di-ACC. */
export async function loginAsCommunity(id: string) {
  requireSection("event");
  const c = await prisma.community.findUnique({ where: { id }, select: { status: true } });
  if (c?.status !== "accepted") return;
  createCommunitySession(id);
  redirect("/komunitas");
}

/** Hapus akun komunitas (cascade: klaim demo & peserta ikut terhapus). */
export async function deleteCommunity(id: string) {
  requireSection("event");
  await prisma.community.delete({ where: { id } }).catch(() => {});
  revalidatePath("/dashboard/event");
  revalidatePath("/event");
}

/** ACC / tolak klaim demo komunitas → kirim WA ke penanggung jawab acara. */
export async function decideClaim(id: string, decision: "accepted" | "rejected") {
  requireSection("event");
  // Status sudah sama → klik dobel, jangan kirim WA lagi.
  const { count } = await prisma.demoClaim.updateMany({ where: { id, status: { not: decision } }, data: { status: decision } });
  if (!count) return;
  const claim = await prisma.demoClaim.findUniqueOrThrow({
    where: { id },
    include: { campaign: { select: { brand: true, title: true, productType: true } }, community: { select: { name: true, waPhone: true } } },
  });
  const tgl = claim.demoDate.toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" });
  const msg =
    decision === "accepted"
      ? `✅ *Demo DITERIMA!*\n\nAcara demo ${claim.campaign.brand} — ${claim.campaign.title}\nKomunitas: ${claim.community.name}\nLapangan: ${claim.court}\nTanggal: ${tgl}\n\nAcara sudah masuk ke dashboard komunitas & tampil di halaman Event Tirtonic. Siap-siap ya! 🎾`
      : `❌ *Demo belum bisa kami terima*\n\nPengajuan demo ${claim.campaign.brand} (${claim.community.name}) untuk ${tgl} belum bisa kami proses kali ini. Silakan hubungi admin Tirtonic untuk info lebih lanjut. Terima kasih 🙏`;
  await sendWa(claim.eventPicPhone, msg);
  if (decision === "accepted") {
    // Semua acara Open: peserta wajib daftar lewat web supaya tercatat & dapat voucher.
    const site = (process.env.NEXT_PUBLIC_SITE_URL || "https://tirtonic.com").replace(/\/$/, "");
    const link = `${site}/event/${claim.id}`;
    for (const to of new Set([claim.community.waPhone, claim.eventPicPhone])) {
      await sendWa(
        to,
        `📋 *Pendaftaran peserta demo ${claim.campaign.brand}*\n\nHalo admin ${claim.community.name}! Pendaftaran peserta untuk demo tanggal ${tgl} *wajib lewat website* ya:\n\n👉 ${link}\n\nSilakan bagikan link ini ke grup / anggota komunitas. Kenapa harus lewat web?\n✅ Data peserta langsung masuk ke dashboard komunitas (kamu tinggal terima/tolak)\n🎁 Peserta yang terdaftar dapat *voucher Rp 50.000* khusus ${claim.campaign.brand} ${claim.campaign.productType} setelah demo selesai\n\nPeserta yang tidak daftar lewat web tidak tercatat & tidak dapat voucher. Terima kasih 🙏`,
      );
    }
  }
  revalidatePath("/dashboard/event");
  revalidatePath("/event");
  revalidatePath("/komunitas");
}

/** Pengajuan demo dari komunitas: tandai selesai / hapus. */
export async function setDemoRequest(id: string, action: "done" | "pending" | "delete") {
  requireSection("event");
  if (action === "delete") await prisma.demoRequest.delete({ where: { id } }).catch(() => {});
  else await prisma.demoRequest.update({ where: { id }, data: { status: action } }).catch(() => {});
  revalidatePath("/dashboard/event");
}
