import { metaFeed, toCsv } from "@/lib/meta-feed";

export const dynamic = "force-dynamic";

// Feed katalog Meta (CSV UTF-8). ?uji=1 → 20 produk campuran. Jadwal ambil diatur di Commerce Manager (harian 03.30 WIB).
export async function GET(req: Request) {
  const { rows, produk, dilewati } = await metaFeed(new URL(req.url).searchParams.has("uji"));
  return new Response(toCsv(rows), {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "cache-control": "public, s-maxage=3600",
      "x-feed-item": String(rows.length), "x-feed-produk": String(produk), "x-feed-dilewati": String(dilewati),
    },
  });
}
