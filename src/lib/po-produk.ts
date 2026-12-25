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

const efektif = (h: number, d: number | null) => (d != null && d > 0 && d < h ? d : h);
const kunci = (w: string, u: string | null) => `${w}|${u ?? ""}`.trim().toLowerCase();

/** Samakan data PO dengan produk tokonya: nama, harga, foto, deskripsi, size chart, varian + stok.
 *  Dipanggil tiap produk disimpan / stoknya diubah (dashboard, sinkron hub). Varian dicocokkan per warna+ukuran
 *  (id & urutan lama tetap); foto varian PO yang lebih dari 1 (diunggah manual) dipertahankan. */
export async function samakanPo(productId: string) {
  const p = await prisma.product.findUnique({ where: { id: productId }, include: { variants: { orderBy: { urutan: "asc" } } } });
  if (!p?.preorderId) return;
  const po = await prisma.preorderProduct.findUnique({ where: { id: p.preorderId }, include: { variants: true } });
  if (!po) return;
  const vs = p.variants.map((v) => ({ warna: v.warna, ukuran: v.ukuran || null, harga: efektif(v.harga, v.hargaDiskon), stok: v.stok, gambar: v.gambar }));
  const old = new Map(po.variants.map((v) => [kunci(v.warna, v.ukuran), v]));
  const keep = new Set<string>();
  let urut = po.variants.reduce((m, v) => Math.max(m, v.urutan), -1);
  await prisma.$transaction([
    prisma.preorderProduct.update({
      where: { id: po.id },
      data: {
        nama: p.nama,
        harga: vs.length ? Math.min(...vs.map((v) => v.harga)) : efektif(p.harga, p.hargaDiskon),
        gambar: p.gambar,
        deskripsi: p.deskripsi,
        sizeChart: p.sizeChart ?? po.sizeChart,
        varianLabel: p.varianLabel ?? po.varianLabel,
      },
    }),
    ...vs.map((v) => {
      const o = old.get(kunci(v.warna, v.ukuran));
      if (o) {
        keep.add(o.id);
        return prisma.preorderVariant.update({ where: { id: o.id }, data: { harga: v.harga, stok: v.stok, ...(o.fotos.length > 1 ? {} : { gambar: v.gambar ?? o.gambar, fotos: v.gambar ? [v.gambar] : o.fotos }) } });
      }
      return prisma.preorderVariant.create({ data: { ...v, fotos: v.gambar ? [v.gambar] : [], urutan: ++urut, productId: po.id } });
    }),
  ]);
  const stale = po.variants.filter((v) => !keep.has(v.id)).map((v) => v.id);
  if (stale.length) await prisma.preorderVariant.deleteMany({ where: { id: { in: stale } } });
}

export function demo() {
  console.assert(!poAktif(null), "null");
  console.assert(!poAktif({ isActive: false, variants: [{ stok: 3 }] }), "nonaktif");
  console.assert(poAktif({ isActive: true, variants: [] }), "tanpa varian");
  console.assert(poAktif({ isActive: true, variants: [{ stok: 0 }, { stok: 1 }] }), "sisa 1");
  console.assert(!poAktif({ isActive: true, variants: [{ stok: 0 }] }), "habis");
}
