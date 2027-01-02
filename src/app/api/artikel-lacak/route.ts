import { prisma } from "@/lib/prisma";
import { batas, hostDari, isBot, lokasiDari, pendek, perangkatDari, sumberArtikel } from "@/lib/artikel-lacak";

export const dynamic = "force-dynamic";

// Pelacak artikel (components/ArtikelLacak + LanjutKatalog). Tiga jenis kiriman:
//   mulai  → artikel dibuka: catat asal, kota, perangkat → balas { id }
//   baca   → detik membaca, scroll terjauh, jumlah klik produk (dikirim berkala & saat tab ditutup)
//   lanjut → pembaca membuka halaman produk / shop ≤60 menit sesudah membaca
// Anonim: tanpa IP, nama, atau nomor. Gagal apa pun → 204, tak pernah mengganggu halaman.

const UMUR_MAKS = 6 * 3600_000; // baris lebih tua dari ini tidak bisa diubah lagi
const ok = () => new Response(null, { status: 204 });
const idOk = (v: unknown): v is string => typeof v === "string" && /^[a-z0-9]{20,40}$/.test(v);

export async function POST(req: Request) {
  const ua = req.headers.get("user-agent") ?? "";
  if (isBot(ua)) return ok();
  let b: Record<string, unknown>;
  try {
    b = JSON.parse(await req.text());
  } catch {
    return ok();
  }

  try {
    if (b.t === "mulai") {
      if (!idOk(b.a) || typeof b.v !== "string") return ok();
      const ada = await prisma.article.findUnique({ where: { id: b.a }, select: { id: true } });
      if (!ada) return ok();
      const refHost = hostDari(pendek(b.ref, 500));
      const utm = (b.utm ?? {}) as Record<string, unknown>;
      const loc = lokasiDari(req.headers);
      const v = await prisma.articleVisit.create({
        data: {
          articleId: b.a,
          pengunjung: b.v.slice(0, 64),
          sumber: sumberArtikel(pendek(utm.src) ?? pendek(utm.source), refHost),
          referrer: refHost,
          utmSource: pendek(utm.source),
          utmMedium: pendek(utm.medium),
          utmCampaign: pendek(utm.campaign),
          ...loc,
          perangkat: perangkatDari(ua),
        },
        select: { id: true },
      });
      return Response.json({ id: v.id });
    }

    if (!idOk(b.id)) return ok();
    const baru = { createdAt: { gte: new Date(Date.now() - UMUR_MAKS) } };

    if (b.t === "baca") {
      const cur = await prisma.articleVisit.findFirst({ where: { id: b.id, ...baru }, select: { detikBaca: true, scrollMaks: true, klikProduk: true } });
      if (!cur) return ok();
      // hanya naik (kiriman terlambat/dobel tak menurunkan angka)
      await prisma.articleVisit.update({
        where: { id: b.id },
        data: {
          detikBaca: Math.max(cur.detikBaca, batas(b.d, 0, 3600)),
          scrollMaks: Math.max(cur.scrollMaks, batas(b.sc, 0, 100)),
          klikProduk: Math.max(cur.klikProduk, batas(b.k, 0, 100)),
        },
      });
      return ok();
    }

    if (b.t === "lanjut") {
      const path = pendek(b.path, 300) ?? "";
      const cur = await prisma.articleVisit.findFirst({ where: { id: b.id, ...baru }, select: { produkDibuka: true } });
      if (!cur) return ok();
      let produkId: string | null = null;
      const m = /^\/product\/([^/?#]+)/.exec(path);
      if (m) {
        const param = decodeURIComponent(m[1]);
        const p = await prisma.product.findFirst({ where: { OR: [{ slug: param }, { id: param }] }, select: { id: true } });
        produkId = p?.id ?? null;
      }
      const daftar = produkId && !cur.produkDibuka.includes(produkId) && cur.produkDibuka.length < 20 ? [...cur.produkDibuka, produkId] : cur.produkDibuka;
      await prisma.articleVisit.update({ where: { id: b.id }, data: { bukaKatalog: true, produkDibuka: daftar } });
      return ok();
    }
  } catch {
    // tabel belum ada (db push belum dijalankan) / DB sibuk → diam
  }
  return ok();
}
