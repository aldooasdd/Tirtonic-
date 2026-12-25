import { hubAuthed } from "@/lib/hub-auth";
import { uniqueProductSlug } from "@/lib/product-slug";
import { type NextRequest, NextResponse } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";
import { prisma } from "@/lib/prisma";
import { markOrderShipped, markOrderDelivered } from "@/lib/orders";
import { markPreorderShipped } from "@/lib/preorder";
import { normalizePhone } from "@/lib/string-finder/phone";
import { tarikan } from "@/lib/string-finder/tarikan";
import { detectKategori } from "@/lib/tokopedia";
import { formProduk, simpanProduk, uploadFoto, type SimpanProduk } from "@/lib/hub-produk";

// metaAtribusi (diset saat checkout) → data atribusi OpenAI Ads untuk Conversions API di Tirtonichub.
const oai = (m: unknown) => {
  const a = (m ?? {}) as { oppref?: string | null; obref?: string | null; ip?: string | null; ua?: string | null };
  return { oppref: a.oppref ?? null, obref: a.obref ?? null, ip: a.ip ?? null, ua: a.ua ?? null };
};
import { fotoBeda, grupRaket, pisahRaket, UKURAN } from "@/lib/split-raket";
import { uploadFromUrl } from "@/lib/storage";
import { buatChatOrder, setujuiTransfer, tolakTransfer, tickChat } from "@/lib/chat-order";
import { fetchAcePoints } from "@/lib/tirtonichub-points";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// API untuk Tirtonichub (Tirtonic Channel): tarik pesanan & produk, isi resi, ubah stok/harga.
// Kunci: header x-hub-secret = POINTS_API_SECRET (rahasia yang sama dengan integrasi Ace Points).

const authed = hubAuthed;
const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });
const effective = (harga: number, diskon: number | null) => (diskon != null && diskon > 0 && diskon < harga ? diskon : harga);
const latest = (...d: (Date | null)[]) => new Date(Math.max(...d.map((x) => x?.getTime() ?? 0)));

export async function GET(req: NextRequest) {
  if (!authed(req)) return bad("unauthorized", 401);
  const type = req.nextUrl.searchParams.get("type");

  // Kasir Tirtonichub: saldo Ace Points pelanggan (earned + referral − terpakai), sama dengan halaman riwayat.
  if (type === "poin") {
    const phone = normalizePhone(req.nextUrl.searchParams.get("phone") ?? "");
    if (!phone) return bad("nomor tidak valid");
    const a = await fetchAcePoints(phone);
    return NextResponse.json({ balance: a.balance, tierLabel: a.tierLabel });
  }

  if (type === "orders") {
    const since = new Date(req.nextUrl.searchParams.get("since") ?? Date.now() - 7 * 86_400_000);
    if (Number.isNaN(since.getTime())) return bad("since tidak valid");
    // PENDING (belum bayar) dilewati: dihapus otomatis setelah jendela bayar habis.
    const [orders, pre] = await Promise.all([
      prisma.order.findMany({ where: { updatedAt: { gte: since }, status: { not: "PENDING" } }, include: { items: true }, take: 1000 }),
      prisma.preorderOrder.findMany({
        where: {
          status: { not: "PENDING_DP" },
          OR: [{ createdAt: { gte: since } }, { dpPaidAt: { gte: since } }, { readyAt: { gte: since } }, { lunasAt: { gte: since } }, { arrivedAt: { gte: since } }, { shippedAt: { gte: since } }],
        },
        take: 1000,
      }),
    ]);
    const addr = (o: { alamat: string; kota: string; provinsi: string; kodePos: string | null }) => [o.alamat, o.kota, o.provinsi, o.kodePos].filter(Boolean).join(", ");
    return NextResponse.json({
      orders: [
        ...orders.map((o) => ({
          sn: o.invoice,
          kind: "order",
          status: o.status,
          buyer: o.nama,
          phone: o.telepon,
          address: addr(o),
          courier: o.kurir,
          resi: o.resi,
          note: o.catatan,
          payment: o.sumber === "CHAT" ? `Chat · ${o.metodeBayar ?? "Transfer"}` : o.metodeBayar,
          channel: o.sumber, // WEB | CHAT (pesanan dari Inbox)
          kupon: o.kupon, diskon: o.diskon, // kabar grup online order di Hub
          total: o.total,
          ongkir: o.ongkir,
          paidAt: o.paidAt,
          ga: { clientId: o.gaClientId, sessionId: o.gaSessionId, gclid: o.gclid, email: o.email || null, ...oai(o.metaAtribusi) }, // Tirtonichub: GA4 MP + upload konversi Google Ads + OpenAI Ads
          items: o.items.map((i) => ({ id: i.productId, name: i.varian ? `${i.nama} - ${i.varian}` : i.nama, qty: i.qty, price: i.harga, image: i.gambar })),
          createdAt: o.createdAt,
          updatedAt: o.updatedAt,
        })),
        ...pre.map((o) => ({
          sn: o.invoice,
          kind: "preorder",
          status: o.status,
          buyer: o.nama,
          phone: o.telepon,
          address: addr(o),
          courier: o.kurir,
          resi: o.resi,
          note: o.catatan,
          payment: `Pre-order · DP ${o.dp}`,
          total: o.total,
          items: [{ name: o.varian ? `${o.productNama} - ${o.varian}` : o.productNama, qty: o.qty, price: o.harga, image: o.gambar }],
          createdAt: o.createdAt,
          updatedAt: latest(o.createdAt, o.dpPaidAt, o.readyAt, o.lunasAt, o.arrivedAt, o.shippedAt),
        })),
      ],
    });
  }

  if (type === "products") {
    const products = await prisma.product.findMany({ include: { variants: { orderBy: { urutan: "asc" } } }, orderBy: { nama: "asc" } });
    const refOf = new Map(products.map((p) => [p.id, p.sourceRef]));
    const atr = (p: (typeof products)[number]) => (p.atribut ?? {}) as { _induk?: string[]; _varianAsal?: string[] };
    return NextResponse.json({
      products: products.map((p) => ({
        id: p.id,
        // asal impor (mis. "TOKOPEDIA:<id>"), null = dibuat di web. Raket pecahan ikut ref induknya.
        ref: p.sourceRef ?? refOf.get(atr(p)._induk?.[0] ?? "") ?? null,
        pecahan: !!atr(p)._varianAsal, // raket hasil pisah per varian: nama jangan ditimpa Produk Master
        name: p.nama,
        slug: p.slug, // halaman detail /product/<slug> (null → id)
        brand: p.brand,
        category: p.kategori,
        status: p.status,
        image: p.gambar[0] ?? null,
        price: effective(p.harga, p.hargaDiskon),
        stock: p.stok, // null = tak terbatas
        variants: p.variants.map((v) => ({
          id: v.id,
          label: [v.warna, v.ukuran].filter(Boolean).join(" / "),
          price: effective(v.harga, v.hargaDiskon),
          stock: v.stok,
          image: v.gambar,
        })),
      })),
    });
  }
  // Kasir Tirtonichub: pesanan yang bisa diambil di toko (pre-order & raket stringing) untuk 1 nomor WA.
  if (type === "ambil") {
    const p = normalizePhone(req.nextUrl.searchParams.get("phone") ?? "");
    if (!p) return bad("nomor tidak valid");
    const rest = p.slice(2);
    const [pre, sf, chat] = await Promise.all([
      prisma.preorderOrder.findMany({
        where: { telepon: { in: [p, "0" + rest, "+" + p, rest] }, status: { in: ["DP_PAID", "WAITING_LUNAS", "LUNAS"] } },
        orderBy: { createdAt: "desc" },
        take: 20,
      }),
      prisma.sfOrder.findMany({
        where: { phone: p, status: { not: "batal" }, pickedUpAt: null, createdAt: { gte: new Date(Date.now() - 90 * 86_400_000) } },
        include: { branch: { select: { name: true } } },
        orderBy: { createdAt: "desc" },
        take: 20,
      }),
      // Pesanan chat "ambil di toko" yang sudah lunas, belum diserahkan.
      prisma.order.findMany({
        where: { sumber: "CHAT", status: "PAID", alamat: { startsWith: "AMBIL DI TOKO" }, telepon: { in: [p, "0" + rest, "+" + p, rest] } },
        include: { items: true },
        orderBy: { createdAt: "desc" },
        take: 20,
      }),
    ]);
    return NextResponse.json({
      preorders: pre.map((o) => ({
        sn: o.invoice, nama: o.nama, produk: o.varian ? `${o.productNama} - ${o.varian}` : o.productNama, qty: o.qty, total: o.total, dp: o.dp,
        kekurangan: o.kekurangan ?? Math.max(0, o.total - o.dp), status: o.status, tiba: !!(o.arrivedAt || o.readyAt), lunasUrl: o.lunasUrl, estimasi: o.estimasi,
      })),
      stringing: sf.map((o) => ({
        id: o.id, kode: o.resultCode, nama: o.customerName, raket: o.racket, senar: o.chosenString, tension: o.tensionLbs ? `${o.tensionLbs}/${o.tensionCrossLbs ?? o.tensionLbs} lbs` : null,
        stringer: o.stringerName, harga: o.price, status: o.status, cabang: o.branch.name, createdAt: o.createdAt, finishedAt: o.finishedAt,
      })),
      orders: chat.map((o) => ({
        sn: o.invoice, nama: o.nama, cabang: o.kota, total: o.total, paidAt: o.paidAt,
        produk: o.items.map((i) => `${i.qty}× ${i.varian ? `${i.nama} - ${i.varian}` : i.nama}`).join(", "),
      })),
    });
  }

  // Pesanan dari chat: daftar aktif + kedaluwarsakan yang lewat 24 jam (dipanggil berkala oleh Tirtonichub).
  // Sinkron counter mesin senar (Tirtonichub): raket selesai disenar per cabang pada tanggal WIB + tarikan standar (main + cross + knot).
  if (type === "stringing-harian") {
    const tq = req.nextUrl.searchParams.get("tanggal") ?? "";
    const tgl = /^\d{4}-\d{2}-\d{2}$/.test(tq) ? tq : null;
    if (!tgl) return bad("tanggal wajib (YYYY-MM-DD)");
    const dari = new Date(`${tgl}T00:00:00+07:00`), sampai = new Date(dari.getTime() + 86_400_000);
    const rows = await prisma.sfOrder.findMany({
      where: { finishedAt: { gte: dari, lt: sampai }, status: { not: "batal" } },
      select: { pattern: true, knot: true, branch: { select: { name: true, slug: true } } },
    });
    const per = new Map<string, { cabang: string; slug: string; raket: number; tarikanStandar: number; tanpaData: number }>();
    for (const r of rows) {
      const x = per.get(r.branch.slug) ?? { cabang: r.branch.name, slug: r.branch.slug, raket: 0, tarikanStandar: 0, tanpaData: 0 };
      const t = tarikan(r.pattern, r.knot);
      x.raket++;
      if (t) x.tarikanStandar += t; else x.tanpaData++;
      per.set(r.branch.slug, x);
    }
    return NextResponse.json({ tanggal: tgl, cabang: [...per.values()] });
  }
  // PO hasil impor (ref "SHOPEE:<id>") → disinkron ulang tiap jam oleh Tirtonichub.
  if (type === "po-refs") {
    const rows = await prisma.preorderProduct.findMany({ where: { sourceRef: { not: null } }, select: { sourceRef: true } });
    return NextResponse.json({ refs: rows.map((r) => r.sourceRef) });
  }
  if (type === "chat-orders") return NextResponse.json({ orders: await tickChat() });

  if (type === "form") return NextResponse.json({ kategori: await formProduk() });

  // Semua pembeli lunas (web + chat) + pelanggan stringing → Custom Audience Meta "Pelanggan Tirtonic" (disinkron harian oleh Tirtonichub).
  if (type === "pembeli") {
    const rows = await prisma.order.findMany({ where: { paidAt: { not: null } }, select: { telepon: true, email: true, nama: true, kota: true }, orderBy: { paidAt: "desc" } });
    const seen = new Set<string>();
    const pembeli = rows.filter((r) => {
      const k = normalizePhone(r.telepon) ?? r.email.toLowerCase();
      if (!k || seen.has(k)) return false;
      seen.add(k);
      return true;
    }).map((r) => ({ phone: normalizePhone(r.telepon), email: r.email || null, nama: r.nama, kota: r.kota }));
    // Pelanggan stringing (SfOrder) juga masuk audiens.
    const sf = await prisma.sfOrder.findMany({ select: { phone: true, customerName: true }, orderBy: { createdAt: "desc" } });
    for (const o of sf) {
      const ph = normalizePhone(o.phone);
      if (!ph || seen.has(ph)) continue;
      seen.add(ph);
      pembeli.push({ phone: ph, email: null, nama: o.customerName ?? "", kota: "" });
    }
    return NextResponse.json({ pembeli });
  }
  return bad("type harus orders, products, atau form");
}

export async function POST(req: NextRequest) {
  if (!authed(req)) return bad("unauthorized", 401);
  let body: { action?: string; kode?: string; alasan?: string; metode?: string; chat?: Parameters<typeof buatChatOrder>[0]; sn?: string; resi?: string; kurir?: string; productId?: string; variantId?: string; stock?: number; price?: number; name?: string; product?: ImportProduct & { po?: boolean; daysToShip?: number | null }; weights?: WeightRow[]; produk?: SimpanProduk; foto?: { nama: string; tipe: string; data: string } };
  try {
    body = await req.json();
  } catch {
    return bad("body bukan JSON");
  }

  if (body.action === "ship") {
    const resi = body.resi?.trim() ?? "";
    if (!body.sn || !resi) return bad("sn & resi wajib");
    const order = await prisma.order.findUnique({ where: { invoice: body.sn }, select: { id: true, status: true } });
    if (order) {
      if (order.status !== "PAID" && order.status !== "SHIPPED") return bad("Pesanan belum dibayar / sudah selesai.");
      await markOrderShipped(order.id, resi, body.kurir?.trim() || undefined);
      return NextResponse.json({ ok: true });
    }
    const pre = await prisma.preorderOrder.findUnique({ where: { invoice: body.sn }, select: { id: true } });
    if (!pre) return bad("Pesanan tidak ditemukan.", 404);
    const r = await markPreorderShipped(pre.id, resi, body.kurir);
    return r.ok ? NextResponse.json({ ok: true }) : bad(r.error ?? "Gagal.");
  }

  if (body.action === "update") {
    const stock = body.stock == null ? undefined : Math.max(0, Math.round(body.stock));
    const price = body.price == null ? undefined : Math.round(body.price);
    if (price != null && price <= 0) return bad("Harga harus lebih dari 0.");
    // Ganti nama produk (dari Produk Master Tirtonichub).
    const name = body.name?.replace(/\s+/g, " ").trim();
    if (body.name != null) {
      if (!name || name.length < 3 || name.length > 255) return bad("Nama 3–255 huruf.");
      const p = await prisma.product.findUnique({ where: { id: body.productId ?? "" }, select: { id: true } });
      if (!p) return bad("Produk tidak ditemukan.", 404);
      await prisma.product.update({ where: { id: p.id }, data: { nama: name } });
      if (stock == null && price == null) return NextResponse.json({ ok: true });
    }
    // Harga yang tampil = harga diskon bila ada → ubah harga diskon; kalau tidak, harga normal.
    if (body.variantId) {
      const v = await prisma.productVariant.findUnique({ where: { id: body.variantId } });
      if (!v || v.productId !== body.productId) return bad("Varian tidak ditemukan.", 404);
      const disc = v.hargaDiskon != null && v.hargaDiskon > 0 && v.hargaDiskon < v.harga;
      await prisma.productVariant.update({
        where: { id: v.id },
        data: { ...(stock != null ? { stok: stock } : {}), ...(price != null ? (disc && price < v.harga ? { hargaDiskon: price } : { harga: price, hargaDiskon: null }) : {}) },
      });
    } else {
      const p = await prisma.product.findUnique({ where: { id: body.productId ?? "" } });
      if (!p) return bad("Produk tidak ditemukan.", 404);
      const disc = p.hargaDiskon != null && p.hargaDiskon > 0 && p.hargaDiskon < p.harga;
      await prisma.product.update({
        where: { id: p.id },
        data: { ...(stock != null ? { stok: stock } : {}), ...(price != null ? (disc && price < p.harga ? { hargaDiskon: price } : { harga: price, hargaDiskon: null }) : {}) },
      });
    }
    return NextResponse.json({ ok: true });
  }
  if (body.action === "weights") {
    if (!Array.isArray(body.weights)) return bad("weights wajib");
    return NextResponse.json({ ok: true, ...(await syncWeights(body.weights)) });
  }
  if (body.action === "import") {
    if (!body.product) return bad("product wajib");
    const r = await importProduct(body.product);
    return "error" in r ? bad(r.error) : NextResponse.json(r);
  }
  if (body.action === "importPo") {
    if (!body.product) return bad("product wajib");
    const r = await importPo(body.product);
    return "error" in r ? bad(r.error) : NextResponse.json(r);
  }
  if (body.action === "upload") {
    if (!body.foto?.data) return bad("foto wajib");
    try {
      return NextResponse.json({ url: await uploadFoto(body.foto.nama, body.foto.tipe, body.foto.data) });
    } catch (e) {
      return bad(e instanceof Error ? e.message : "Upload gagal");
    }
  }
  if (body.action === "simpan") {
    if (!body.produk) return bad("produk wajib");
    const r = await simpanProduk(body.produk);
    return "error" in r ? bad(r.error) : NextResponse.json({ ok: true, ...r });
  }
  // Pesanan dari chat (Inbox Tirtonichub).
  if (body.action === "chatOrder") {
    if (!body.chat?.items?.length) return bad("chat.items wajib");
    const r = await buatChatOrder(body.chat);
    return r.ok ? NextResponse.json(r) : bad(r.error);
  }
  if (body.action === "setujuiTransfer" || body.action === "tolakTransfer") {
    if (!body.kode) return bad("kode wajib");
    const r = body.action === "setujuiTransfer" ? await setujuiTransfer(body.kode, body.metode) : await tolakTransfer(body.kode, body.alasan ?? "");
    return r.ok ? NextResponse.json({ ok: true }) : bad(r.error);
  }
  // Kurir (Biteship) lapor paket diterima.
  if (body.action === "delivered") {
    const o = await prisma.order.findUnique({ where: { invoice: body.sn ?? "" }, select: { id: true } });
    if (!o) return bad("Pesanan tidak ditemukan.", 404);
    return NextResponse.json({ ok: await markOrderDelivered(o.id) });
  }

  // Kasir Tirtonichub: serahkan pre-order (diambil di toko) / raket stringing ke pelanggan.
  if (body.action === "ambil") {
    const b = body as { kind?: string; id?: string; sn?: string };
    if (b.kind === "preorder") {
      const pre = await prisma.preorderOrder.findUnique({ where: { invoice: b.sn ?? "" }, select: { id: true } });
      if (!pre) return bad("Pre-order tidak ditemukan.", 404);
      const r = await markPreorderShipped(pre.id, ""); // tanpa resi = diambil di toko, tanpa notif kirim
      return r.ok ? NextResponse.json({ ok: true }) : bad(r.error ?? "Gagal.");
    }
    if (b.kind === "order") {
      const o = await prisma.order.findUnique({ where: { invoice: b.sn ?? "" }, select: { id: true, sumber: true, alamat: true } });
      if (!o || o.sumber !== "CHAT" || !o.alamat.startsWith("AMBIL DI TOKO")) return bad("Pesanan ambil di toko tidak ditemukan.", 404);
      return (await markOrderDelivered(o.id)) ? NextResponse.json({ ok: true }) : bad("Pesanan belum lunas / sudah diserahkan.");
    }
    if (b.kind === "stringing") {
      const r = await prisma.sfOrder.updateMany({ where: { id: b.id ?? "", status: "selesai", pickedUpAt: null }, data: { pickedUpAt: new Date() } });
      return r.count ? NextResponse.json({ ok: true }) : bad("Raket belum selesai dipasang / sudah diambil.");
    }
    return bad("kind harus preorder, order, atau stringing");
  }

  // Kasir Tirtonichub: pakai Ace Points sebagai potongan nota → langsung tercatat terpakai (kind "kasir").
  if (body.action === "tukarPoin") {
    const b = body as { phone?: string; points?: number; note?: string; by?: string };
    const phone = normalizePhone(b.phone ?? "");
    const p = Math.floor(Number(b.points));
    if (!phone || !Number.isFinite(p) || p <= 0) return bad("nomor / poin tidak valid");
    const a = await fetchAcePoints(phone);
    if (p > a.balance) return bad(`Poin tidak cukup (saldo ${a.balance}).`);
    const r = await prisma.pointRedemption.create({
      data: { phone, points: p, rupiah: p * 1000, kind: "kasir", note: b.note?.slice(0, 120) || null, status: "used", usedAt: new Date(), usedBy: b.by?.slice(0, 60) || "Kasir Tirtonichub" },
    });
    return NextResponse.json({ ok: true, id: r.id });
  }
  // Nota kasir gagal tersimpan setelah poin dipotong → kembalikan (hanya penukaran kasir < 1 jam).
  if (body.action === "batalTukar") {
    const id = (body as { id?: string }).id ?? "";
    const r = await prisma.pointRedemption.deleteMany({ where: { id, kind: "kasir", createdAt: { gte: new Date(Date.now() - 3_600_000) } } });
    return NextResponse.json({ ok: r.count > 0 });
  }

  return bad("action harus ship, update, import, weights, upload, simpan, ambil, chatOrder, setujuiTransfer, tolakTransfer, delivered, tukarPoin, atau batalTukar");
}

// --- Impor produk dari Produk Master Tirtonichub (mis. semua produk Tokopedia) ---
type ImportProduct = {
  ref: string; // "TOKOPEDIA:<productId>" — kunci upsert
  name: string;
  brand?: string | null;
  category?: string | null; // rantai kategori marketplace (petunjuk kategori)
  description?: string | null; // HTML marketplace
  weightGram?: number | null;
  images?: string[];
  price?: number; // produk tanpa varian
  stock?: number;
  variants?: { warna: string; ukuran?: string; price: number; stock: number; image?: string | null }[];
};

// HTML deskripsi marketplace → teks biasa (baris dipertahankan).
const htmlToText = (h: string) =>
  h
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|h\d)>/gi, "\n")
    .replace(/<li[^>]*>/gi, "• ")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

// Kunci nama: huruf kecil, hanya huruf/angka, spasi tunggal (sama dengan productKey di Tirtonichub).
const nameKey = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

async function importProduct(p: ImportProduct): Promise<{ ok: true; id: string; created: boolean } | { error: string }> {
  const ref = p.ref?.trim();
  const nama = p.name?.trim();
  if (!ref || !nama) return { error: "ref & name wajib" };
  const variants = (p.variants ?? [])
    .filter((v) => v.warna?.trim() && v.price > 0)
    .map((v, i) => ({ warna: v.warna.trim(), ukuran: (v.ukuran ?? "").trim(), harga: Math.round(v.price), stok: Math.max(0, Math.round(v.stock)), gambar: v.image ?? null, urutan: i }));
  const harga = variants.length ? Math.min(...variants.map((v) => v.harga)) : Math.round(p.price ?? 0);
  if (harga <= 0) return { error: `Harga ${nama} kosong` };
  const stokTotal = variants.length ? variants.reduce((n, v) => n + v.stok, 0) : Math.max(0, Math.round(p.stock ?? 0));
  const kat = detectKategori(`${nama} ${p.category ?? ""}`);

  const data = {
    nama,
    brand: p.brand?.trim() || null,
    kategori: kat,
    harga,
    berat: kat === "Sepatu Tenis" ? 2000 : p.weightGram && p.weightGram > 0 ? Math.round(p.weightGram) : 500, // sepatu selalu 2 kg
    deskripsi: p.description ? htmlToText(p.description) || null : null,
    status: stokTotal > 0 ? ("READY" as const) : ("SOLD" as const),
    stok: variants.length ? null : stokTotal,
  };

  let existing = await prisma.product.findUnique({ where: { sourceRef: ref }, include: { variants: true } });
  if (!existing) {
    // Produk web yang sudah ada (dibuat manual) dengan nama sama → ditimpa dengan data Tokopedia
    // & ditandai ref ini (export berikutnya langsung update, tak bikin dobel).
    const manual = await prisma.product.findMany({ where: { sourceRef: null }, select: { id: true, nama: true } });
    const dup = manual.find((m) => nameKey(m.nama) === nameKey(nama));
    if (dup) existing = await prisma.product.update({ where: { id: dup.id }, data: { sourceRef: ref }, include: { variants: true } });
  }
  // raket yang sudah dipisah per varian (scripts/split-raket.ts): jangan sinkron ulang varian, nanti varian lain balik lagi
  if (existing && (existing.atribut as Record<string, unknown> | null)?._varianAsal) return { ok: true, id: existing.id, created: false };

  // CDN marketplace (ibyteimg dll.) sering menolak hotlink → foto disalin ke storage sendiri.
  // ponytail: foto yang sudah tersalin tak diperbarui dari marketplace lagi (hindari upload ulang tiap sinkron).
  const sudah = (u?: string | null) => !!u && !CDN.test(u);
  // Dulu semua varian dapat foto produk yang sama (Shopee); kalau sekarang foto varian berbeda-beda → salin ulang.
  const seragam = !!existing && new Set(existing.variants.map((v) => v.gambar)).size <= 1 && new Set(variants.map((v) => v.gambar).filter(Boolean)).size > 1;
  const lama = new Map(seragam ? [] : existing?.variants.map((v) => [`${v.warna}|${v.ukuran}`.toLowerCase(), v.gambar]));
  for (const v of variants) {
    const o = lama.get(`${v.warna}|${v.ukuran}`.toLowerCase());
    if (v.gambar) v.gambar = sudah(o) ? o! : await salinFoto(v.gambar);
  }
  const gambar = existing?.gambar.length && existing.gambar.every(sudah) ? existing.gambar : await Promise.all((p.images ?? []).filter(Boolean).slice(0, 10).map(salinFoto));
  if (!existing) {
    const slug = await uniqueProductSlug(String(data.nama), async (x) => !!(await prisma.product.findUnique({ where: { slug: x }, select: { id: true } })));
    const created = await prisma.product.create({ data: { ...data, gambar, slug, sourceRef: ref, variants: { create: variants } } });
    await pisahOtomatis(created.id);
    return { ok: true, id: created.id, created: true };
  }

  // Update: varian dicocokkan per warna+ukuran (id lama tetap → keranjang/pesanan aman).
  // Harga diskon manual di web dibiarkan; harga normal & stok ikut marketplace.
  const key = (w: string, u: string) => `${w.toLowerCase()}|${u.toLowerCase()}`;
  const old = new Map(existing.variants.map((v) => [key(v.warna, v.ukuran), v]));
  const keep = new Set<string>();
  await prisma.$transaction([
    prisma.product.update({ where: { id: existing.id }, data: { ...data, gambar } }),
    ...variants.map((v) => {
      const o = old.get(key(v.warna, v.ukuran));
      if (o) {
        keep.add(o.id);
        return prisma.productVariant.update({ where: { id: o.id }, data: { harga: v.harga, stok: v.stok, gambar: v.gambar ?? o.gambar, urutan: v.urutan } });
      }
      return prisma.productVariant.create({ data: { ...v, productId: existing.id } });
    }),
  ]);
  const stale = existing.variants.filter((v) => !keep.has(v.id)).map((v) => v.id);
  if (stale.length) await prisma.productVariant.deleteMany({ where: { id: { in: stale } } });
  await pisahOtomatis(existing.id);
  return { ok: true, id: existing.id, created: false };
}

// --- Impor produk Pre-Order dari Tirtonichub (listing Shopee berstatus PO) ---
// Data utama (nama, harga, foto, deskripsi, varian+stok) ikut hub; isian landing (banner, DP, bonus, kuota…) tetap diatur di web.
async function importPo(p: ImportProduct & { po?: boolean; daysToShip?: number | null }): Promise<{ ok: true; id: string; created: boolean } | { error: string }> {
  const ref = p.ref?.trim();
  const nama = p.name?.trim();
  if (!ref || !nama) return { error: "ref & name wajib" };
  const variants = (p.variants ?? [])
    .filter((v) => v.warna?.trim() && v.price > 0)
    .map((v, i) => ({ warna: v.warna.trim(), ukuran: v.ukuran?.trim() || null, harga: Math.round(v.price), stok: Math.max(0, Math.round(v.stock)), gambar: v.image ?? null, urutan: i }));
  const harga = variants.length ? Math.min(...variants.map((v) => v.harga)) : Math.round(p.price ?? 0);
  if (harga <= 0) return { error: `Harga ${nama} kosong` };
  const estimasi = p.daysToShip && p.daysToShip > 0 ? `Dikirim ±${p.daysToShip} hari setelah pesan` : null;
  const launchAt = p.daysToShip && p.daysToShip > 0 ? new Date(Date.now() + p.daysToShip * 86_400_000) : null; // countdown di hero landing

  const existing = await prisma.preorderProduct.findUnique({ where: { sourceRef: ref }, include: { variants: true } });
  const sudah = (u?: string | null) => !!u && !CDN.test(u);
  const key = (w: string, u: string | null) => `${w}|${u ?? ""}`.toLowerCase();
  const old = new Map(existing?.variants.map((v) => [key(v.warna, v.ukuran), v]));
  for (const v of variants) {
    const o = old.get(key(v.warna, v.ukuran));
    if (v.gambar) v.gambar = sudah(o?.gambar) ? o!.gambar : await salinFoto(v.gambar);
  }
  const gambar = existing?.gambar.length && existing.gambar.every(sudah) ? existing.gambar : await Promise.all((p.images ?? []).filter(Boolean).slice(0, 10).map(salinFoto));
  const data = { nama, harga, gambar, deskripsi: p.description ? htmlToText(p.description) || null : null };
  const segar = () => {
    revalidateTag("preorder");
    revalidateTag("products");
    revalidatePath("/preorder");
  };

  if (!existing) {
    const po = await prisma.preorderProduct.create({
      data: { ...data, sourceRef: ref, estimasi, launchAt, isActive: p.po !== false, variants: { create: variants.map((v) => ({ ...v, fotos: v.gambar ? [v.gambar] : [] })) } },
    });
    // Produk toko yang sama (ref sama / nama sama) langsung ditautkan → tampil & dipesan sebagai PO.
    const nk = nameKey(nama);
    const toko = await prisma.product.findMany({ where: { preorderId: null }, select: { id: true, nama: true, sourceRef: true } });
    const ids = toko.filter((t) => t.sourceRef === ref || nameKey(t.nama) === nk).map((t) => t.id);
    if (ids.length) await prisma.product.updateMany({ where: { id: { in: ids } }, data: { preorderId: po.id } });
    segar();
    return { ok: true, id: po.id, created: true };
  }

  // Update: varian dicocokkan per warna+ukuran (id tetap). Foto varian yang diunggah di web dipertahankan.
  const keep = new Set<string>();
  await prisma.$transaction([
    prisma.preorderProduct.update({
      where: { id: existing.id },
      data: { ...data, ...(existing.estimasi ? {} : { estimasi }), ...(existing.launchAt ? {} : { launchAt }), ...(p.po === false ? { isActive: false } : {}) }, // PO di Shopee selesai → PO web nonaktif
    }),
    ...variants.map((v) => {
      const o = old.get(key(v.warna, v.ukuran));
      if (o) {
        keep.add(o.id);
        return prisma.preorderVariant.update({ where: { id: o.id }, data: { harga: v.harga, stok: v.stok, urutan: v.urutan, ...(o.fotos.length > 1 ? {} : { gambar: v.gambar ?? o.gambar, fotos: v.gambar ? [v.gambar] : o.fotos }) } });
      }
      return prisma.preorderVariant.create({ data: { ...v, fotos: v.gambar ? [v.gambar] : [], productId: existing.id } });
    }),
  ]);
  const stale = existing.variants.filter((v) => !keep.has(v.id)).map((v) => v.id);
  if (stale.length) await prisma.preorderVariant.deleteMany({ where: { id: { in: stale } } });
  segar();
  return { ok: true, id: existing.id, created: false };
}

const CDN = /ibyteimg\.com|shopee\.co\.id|tokopedia\.net|tokopedia-static/;
/** Versi 1000px dari foto TikTok/Tokopedia (~80 KB vs 1–2 MB asli: unduh lebih cepat, hemat egress). */
const kecil = (u: string) => u.replace(/~tplv-([a-z0-9]+)-[^?]+(\?.*)?$/, "~tplv-$1-resize-jpeg:1000:1000.jpeg");
/** Salin foto CDN marketplace ke storage sendiri; gagal → tetap pakai URL asli. */
async function salinFoto(u: string) {
  if (!CDN.test(u)) return u;
  return uploadFromUrl(kecil(u), "products").catch(() => uploadFromUrl(u, "products")).catch(() => u);
}

// Raket dengan varian ukuran/berat (98 / 305g, 100 / 300g, …) → produk sendiri per varian, sama seperti shop web sekarang.
// Apparel dengan warna berbeda → produk sendiri per warna (ukuran tetap jadi pilihan varian).
// Kategori lain: dipisah bila tiap varian (warna) punya foto sendiri yang berbeda (mis. sepatu beda warna).
async function pisahOtomatis(id: string) {
  const p = await prisma.product.findUnique({ where: { id }, include: { variants: true, compareItems: true } });
  if (!p) return;
  if (p.kategori === "Raket Tenis") return void (await pisahRaket(prisma, p));
  const g = grupRaket(p);
  if (!g || g.some((x) => UKURAN.test(x.nama))) return; // "warna" berisi ukuran (S/M/L/40) → jangan pisah
  if (p.kategori === "Apparel" || fotoBeda(g)) await pisahRaket(prisma, p, g);
}

// --- Sinkron berat produk dari Tirtonichub (hanya kolom berat; data lain tak disentuh) ---
type WeightRow = { ref: string; names: string[]; gram: number };

/** Cocokkan per sourceRef dulu, lalu per nama (produk dibuat manual). Hanya tulis yang beda. */
async function syncWeights(rows: WeightRow[]) {
  // Sepatu dikecualikan: berat tetap 2 kg per produk (aturan toko), tidak ikut berat marketplace.
  const ps = await prisma.product.findMany({ where: { kategori: { not: "Sepatu Tenis" } }, select: { id: true, nama: true, sourceRef: true, berat: true } });
  const byRef = new Map(ps.filter((p) => p.sourceRef).map((p) => [p.sourceRef!, p]));
  const byName = new Map(ps.map((p) => [nameKey(p.nama), p]));
  const target = new Map<string, number>(); // productId → gram
  for (const r of rows) {
    const gram = Math.round(Number(r.gram));
    if (!(gram > 0 && gram < 100_000)) continue;
    const p = byRef.get(r.ref) ?? (r.names ?? []).map((n) => byName.get(nameKey(n))).find(Boolean);
    if (p && p.berat !== gram && !target.has(p.id)) target.set(p.id, gram);
  }
  const groups = new Map<number, string[]>();
  for (const [id, g] of target) groups.set(g, [...(groups.get(g) ?? []), id]);
  for (const [g, ids] of groups) await prisma.product.updateMany({ where: { id: { in: ids } }, data: { berat: g } });
  return { updated: target.size };
}
