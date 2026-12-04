// Pisah SEMUA raket lama per varian (logika di src/lib/split-raket.ts; export baru dari Tirtonichub dipisah otomatis).
//
// Pakai: npx tsx --env-file=.env --tsconfig tsconfig.json scripts/split-raket.ts          → dry run
//        npx tsx --env-file=.env --tsconfig tsconfig.json scripts/split-raket.ts --apply  → jalankan
import { writeFileSync } from "node:fs";
import { PrismaClient } from "@prisma/client";
import { demo, grupRaket, namaVarian, pisahRaket, varianBaru } from "@/lib/split-raket";

const db = new PrismaClient();
const APPLY = process.argv.includes("--apply");

(async () => {
  demo();
  const ps = await db.product.findMany({
    where: { kategori: "Raket Tenis" },
    include: { variants: { orderBy: { urutan: "asc" } }, compareItems: true },
    orderBy: { nama: "asc" },
  });
  const rencana = ps.flatMap((produk) => {
    const grup = grupRaket(produk);
    return grup ? [{ produk, grup }] : [];
  });

  console.log(`${rencana.length} raket dipisah jadi ${rencana.reduce((n, r) => n + r.grup.length, 0)} produk${APPLY ? "" : " (dry run)"}`);
  for (const { produk, grup } of rencana) {
    console.log(`\n${produk.nama}`);
    for (const [i, g] of grup.entries()) console.log(`  ${i ? "+ baru " : "= lama "} ${namaVarian(produk.nama, g.nama)}  [${g.vs.map((v) => varianBaru(v, g.nama).warna).join(", ")}]`);
  }
  if (!APPLY) return db.$disconnect();

  // backup sebelum mengubah apa pun
  writeFileSync(`split-raket-backup-${Date.now()}.json`, JSON.stringify(rencana.map((r) => r.produk), null, 1));
  for (const { produk, grup } of rencana) for (const n of await pisahRaket(db, produk, grup)) console.log(`dipisah  ${n}`);
  await db.$disconnect();
})();
