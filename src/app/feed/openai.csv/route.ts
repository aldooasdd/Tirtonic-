import { openaiFeed, toCsv } from "@/lib/openai-feed";

export const dynamic = "force-dynamic";

// Feed produk OpenAI Ads (CSV UTF-8, tanpa BOM). Diambil Ads Manager lewat "URL yang dihosting".
export async function GET() {
  const rows = await openaiFeed();
  return new Response(toCsv(rows), {
    headers: { "content-type": "text/csv; charset=utf-8", "cache-control": "public, s-maxage=3600", "x-feed-item": String(rows.length) },
  });
}
