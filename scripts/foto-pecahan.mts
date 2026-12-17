// Perbaiki foto produk hasil pisah (raket/apparel per varian) yang terlanjur pakai foto induk yang sama.
// Foto varian sendiri ke depan, foto milik pecahan saudara dibuang. Dry-run default; --apply untuk simpan.
// node --env-file=.env --import tsx scripts/foto-pecahan.mts [--apply]
import { PrismaClient } from "@prisma/client";
import { fotoPecahan } from "../src/lib/split-raket.ts";

const db = new PrismaClient();
const apply = process.argv.includes("--apply");
const ps = await db.product.findMany({ where: { atribut: { path: ["_varianAsal"], not: null as never } }, select: { id: true, nama: true, gambar: true, atribut: true, variants: { select: { gambar: true } } } });
const akar = (p: (typeof ps)[number]) => ((p.atribut as { _induk?: string[] })._induk?.[0] ?? p.id);
let n = 0;
const log: unknown[] = [];
for (const p of ps) {
  const lain = ps.filter((x) => x.id !== p.id && akar(x) === akar(p)).flatMap((x) => x.variants);
  const baru = fotoPecahan(p.gambar, p.variants, lain);
  if (baru.join() === p.gambar.join()) continue;
  n++;
  log.push({ id: p.id, nama: p.nama, lama: p.gambar, baru });
  console.log(`${p.nama}\n  ${p.gambar.length} foto → ${baru.length} foto, depan: ${baru[0].slice(-40)}`);
  if (apply) await db.product.update({ where: { id: p.id }, data: { gambar: baru } });
}
console.log(`${ps.length} produk pecahan, ${n} ${apply ? "diperbarui" : "akan diperbarui (dry-run)"}`);
if (apply) console.log("LOG " + JSON.stringify(log));
await db.$disconnect();
