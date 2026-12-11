// Salin foto produk yang masih di-hotlink dari CDN marketplace (ibyteimg/shopee) ke Supabase Storage.
// Jalankan: set -a; . ./.env; set +a; DATABASE_URL="$DIRECT_URL" npx tsx scripts/salin-foto-cdn.ts
// URL yang gagal diunduh tetap dibiarkan (jalankan ulang nanti). Backup URL lama: scripts/salin-foto-cdn.backup.json
import { writeFileSync } from "node:fs";
import { PrismaClient } from "@prisma/client";
import { uploadFromUrl } from "../src/lib/storage";

const kecil = (u: string) => u.replace(/~tplv-([a-z0-9]+)-[^?]+(\?.*)?$/, "~tplv-$1-resize-jpeg:1000:1000.jpeg");

const p = new PrismaClient();
const CDN = /ibyteimg\.com|shopee\.co\.id|tokopedia\.net|tokopedia-static/;
const cache = new Map<string, string>();
let ok = 0, gagal = 0;

async function ulang<T>(f: () => Promise<T>): Promise<T> {
  for (let i = 0; ; i++) {
    try {
      return await f();
    } catch (e) {
      if (i >= 5) throw e;
      await new Promise((r) => setTimeout(r, 5000 * (i + 1)));
    }
  }
}

async function salin(u: string): Promise<string> {
  if (!CDN.test(u)) return u;
  if (cache.has(u)) return cache.get(u)!;
  for (let i = 0; i < 6; i++) {
    try {
      const baru = await uploadFromUrl(i % 2 ? u : kecil(u), "products");
      cache.set(u, baru);
      ok++;
      return baru;
    } catch {
      await new Promise((r) => setTimeout(r, 1500 * (i + 1)));
    }
  }
  gagal++;
  return u;
}

(async () => {
  const produk = await ulang(() => p.product.findMany({ select: { id: true, nama: true, gambar: true, sizeChart: true, variants: { select: { id: true, gambar: true } } } }));
  const target = produk.filter((x) => x.gambar.some((u) => CDN.test(u)) || (x.sizeChart && CDN.test(x.sizeChart)) || x.variants.some((v) => v.gambar && CDN.test(v.gambar)));
  writeFileSync(`scripts/salin-foto-cdn.backup-${Date.now()}.json`, JSON.stringify(target, null, 1));
  console.log("produk target", target.length);
  let n = 0;
  const kerja = async () => {
    for (let x = target.shift(); x; x = target.shift()) {
      const gambar: string[] = [];
      for (const u of x.gambar) gambar.push(await salin(u));
      const sizeChart = x.sizeChart ? await salin(x.sizeChart) : x.sizeChart;
      await ulang(() => p.product.update({ where: { id: x.id }, data: { gambar, sizeChart } }));
      for (const v of x.variants) if (v.gambar && CDN.test(v.gambar)) { const g = await salin(v.gambar); await ulang(() => p.productVariant.update({ where: { id: v.id }, data: { gambar: g } })); }
      if (++n % 20 === 0) console.log(n, "produk", { ok, gagal });
    }
  };
  await Promise.all(Array.from({ length: 3 }, kerja));
  console.log("selesai", { ok, gagal });
  await p.$disconnect();
})();
