import "server-only";
import { createHash } from "crypto";
import { normalizePhone } from "@/lib/string-finder/phone";

// Meta Conversions API: Purchase dari server saat pesanan web LUNAS (dobel dengan Pixel browser → dedup via event_id = invoice).
// Env: META_CAPI_TOKEN (token Conversions API Pixel). Kosong = tidak kirim. META_TEST_EVENT_CODE = uji di Events Manager.
const PIXEL_ID = process.env.NEXT_PUBLIC_META_PIXEL_ID || "1144864875001698";
const h = (v?: string | null) => (v ? createHash("sha256").update(v.trim().toLowerCase()).digest("hex") : undefined);

type Atribusi = { fbp?: string | null; fbc?: string | null; ip?: string | null; ua?: string | null };
type O = {
  invoice: string; nama: string; email: string; telepon: string; kota: string; kodePos: string | null;
  subtotal: number; diskon: number; paidAt: Date | null; landingPage: string | null; metaAtribusi: unknown;
  items: { productId: string | null; variantId: string | null; qty: number }[];
};

export async function capiPurchase(o: O): Promise<void> {
  const token = process.env.META_CAPI_TOKEN;
  if (!token) return;
  const a = (o.metaAtribusi ?? {}) as Atribusi;
  const ph = normalizePhone(o.telepon);
  const event = {
    event_name: "Purchase",
    event_time: Math.floor((o.paidAt ?? new Date()).getTime() / 1000),
    event_id: o.invoice,
    action_source: "website",
    event_source_url: `https://www.tirtonic.com${o.landingPage?.startsWith("/") ? o.landingPage : "/checkout"}`,
    user_data: {
      ph: h(ph), em: h(o.email || null), fn: h(o.nama.split(/\s+/)[0]), ct: h(o.kota.replace(/^(kota|kabupaten|kab\.?)\s+/i, "").replace(/\s+/g, "")),
      zp: h(o.kodePos), country: h("id"), external_id: h(ph),
      fbp: a.fbp ?? undefined, fbc: a.fbc ?? undefined, client_ip_address: a.ip ?? undefined, client_user_agent: a.ua ?? undefined,
    },
    custom_data: {
      currency: "IDR", value: Math.max(0, o.subtotal - o.diskon), order_id: o.invoice, content_type: "product",
      content_ids: o.items.map((i) => i.variantId ?? i.productId).filter(Boolean), // = kolom id feed katalog (src/lib/meta-feed.ts) num_items: o.items.reduce((n, i) => n + i.qty, 0),
    },
  };
  try {
    const r = await fetch(`https://graph.facebook.com/v23.0/${PIXEL_ID}/events?access_token=${encodeURIComponent(token)}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ data: [event], ...(process.env.META_TEST_EVENT_CODE ? { test_event_code: process.env.META_TEST_EVENT_CODE } : {}) }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!r.ok) console.error("[meta-capi]", o.invoice, r.status, await r.text().catch(() => ""));
  } catch (e) {
    console.error("[meta-capi]", o.invoice, e); // ponytail: gagal = hilang 1 event, tidak diulang
  }
}
