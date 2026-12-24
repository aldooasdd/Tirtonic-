import { unstable_cache } from "next/cache";
import { prisma, safeQuery } from "@/lib/prisma";

// Produk toko yang di-set "Pre-Order" (Product.preorderId). Selama PO-nya aktif & masih ada stok → produk tampil
// sebagai PO (badge, tombol pesan ke halaman PO, tidak bisa masuk keranjang). PO dinonaktifkan / stok varian PO habis
// → otomatis kembali jadi produk biasa dengan stok sendiri. Tanpa cron: dihitung saat render.

export type PoInfo = { id: string; nama: string; estimasi: string | null };

/** PO masih jalan: aktif dan (tanpa varian, atau ada varian yang stoknya > 0). */
export const poAktif = (po: { isActive: boolean; variants: { stok: number }[] } | null | undefined) =>
  !!po && po.isActive && (po.variants.length === 0 || po.variants.some((v) => v.stok > 0));

/** productId → PO yang sedang aktif. Cache 2 menit (tag products & preorder). */
export const poAktifPerProduk = unstable_cache(
  async (): Promise<Record<string, PoInfo>> => {
    const rows = await safeQuery(
      () => prisma.product.findMany({
        where: { preorderId: { not: null } },
        select: { id: true, preorder: { select: { id: true, nama: true, estimasi: true, isActive: true, variants: { select: { stok: true } } } } },
      }),
      [],
    );
    const out: Record<string, PoInfo> = {};
    for (const r of rows) if (r.preorder && poAktif(r.preorder)) out[r.id] = { id: r.preorder.id, nama: r.preorder.nama, estimasi: r.preorder.estimasi };
    return out;
  },
  ["po-aktif-per-produk"],
  { revalidate: 120, tags: ["products", "preorder"] },
);

export function demo() {
  console.assert(!poAktif(null), "null");
  console.assert(!poAktif({ isActive: false, variants: [{ stok: 3 }] }), "nonaktif");
  console.assert(poAktif({ isActive: true, variants: [] }), "tanpa varian");
  console.assert(poAktif({ isActive: true, variants: [{ stok: 0 }, { stok: 1 }] }), "sisa 1");
  console.assert(!poAktif({ isActive: true, variants: [{ stok: 0 }] }), "habis");
}
