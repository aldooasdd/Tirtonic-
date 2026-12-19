import { revalidateTag } from "next/cache";
import { prisma } from "@/lib/prisma";
import { cocokkan } from "@/lib/terjual";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

// Cron harian: hitung ulang Product.terjual = Shopee + Tokopedia + nota toko offline (Tirtonichub /api/web/terjual,
// dicocokkan per nama) + pesanan web yang sudah dibayar (per produk, varian yang sudah pindah produk ikut). Diamankan CRON_SECRET.
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get("authorization") !== `Bearer ${secret}`) return new Response("Unauthorized", { status: 401 });
  const raw = process.env.TIRTONICHUB_POINTS_URL, key = process.env.POINTS_API_SECRET;
  if (!raw || !key) return Response.json({ ok: false, error: "TIRTONICHUB_POINTS_URL / POINTS_API_SECRET belum diisi" });

  const r = await fetch(`${new URL(raw).origin}/api/web/terjual`, { headers: { "x-points-secret": key }, cache: "no-store", signal: AbortSignal.timeout(60_000) });
  // hub mati → jangan nolkan angka lama
  if (!r.ok) return Response.json({ ok: false, error: `hub HTTP ${r.status}` });
  const { baris } = (await r.json()) as { baris: { n: string; q: number }[] };

  const produk = await prisma.product.findMany({ select: { id: true, nama: true, terjual: true } });
  const total = cocokkan(produk, baris);

  const items = await prisma.orderItem.findMany({
    where: { order: { status: { in: ["PAID", "SHIPPED", "DELIVERED"] } } },
    select: { productId: true, variantId: true, qty: true },
  });
  const varianKe = new Map((await prisma.productVariant.findMany({ select: { id: true, productId: true } })).map((v) => [v.id, v.productId]));
  for (const i of items) {
    const id = (i.variantId && varianKe.get(i.variantId)) || i.productId; // produk yang dipecah: varian sudah pindah ke produk barunya
    if (id) total.set(id, (total.get(id) ?? 0) + i.qty);
  }

  const ubah = produk.filter((p) => (total.get(p.id) ?? 0) !== p.terjual);
  // SQL langsung: prisma.update menggeser @updatedAt → urutan carousel Best Deal/Event (orderBy updatedAt) ikut berubah.
  // ponytail: satu UPDATE per produk dalam batch 50; cukup untuk ribuan produk sekali sehari
  for (let i = 0; i < ubah.length; i += 50) {
    await prisma.$transaction(ubah.slice(i, i + 50).map((p) => prisma.$executeRaw`UPDATE "Product" SET "terjual" = ${total.get(p.id) ?? 0} WHERE "id" = ${p.id}`));
  }
  if (ubah.length) revalidateTag("products");
  return Response.json({ ok: true, barisHub: baris.length, produkTerjual: [...total.values()].filter(Boolean).length, diubah: ubah.length });
}
