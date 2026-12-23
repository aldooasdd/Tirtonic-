// Google tag (GTM-NVHS5B2T, dipasang di src/components/GoogleTag.tsx) — kirim event e-commerce GA4 / Google Ads.
// Aman dipanggil di server/SSR atau saat tag belum termuat: event masuk dataLayer dan dikirim begitu tag siap.
// meta_id = id di feed katalog Meta (id varian; produk tanpa varian = id produk). Tanpa meta_id → item_id.
export type GaItem = { item_id: string; meta_id?: string; item_name: string; item_brand?: string; item_category?: string; item_variant?: string; price: number; quantity: number };

type Fbq = ((...a: unknown[]) => void) & { queue?: unknown[]; callMethod?: (...a: unknown[]) => void; push?: unknown; loaded?: boolean; version?: string };
type W = Window & { dataLayer?: unknown[]; gtag?: (...a: unknown[]) => void; fbq?: Fbq; _fbq?: Fbq };

export const PIXEL_ID = process.env.NEXT_PUBLIC_META_PIXEL_ID || "1144864875001698"; // Meta Pixel "Tirtonic Web"
export const OAI_PIXEL_ID = process.env.NEXT_PUBLIC_OAI_PIXEL_ID || "Jumn32ndUPxTg7fyQ8MDpT"; // OpenAI Ads "Tirtonic Web – OpenAI Pixel"

/** Meta Pixel (script di src/components/GoogleTag.tsx). Stub antrean seperti kode dasar Meta: event sebelum fbevents.js termuat ikut terkirim. */
export function fbq(...a: unknown[]) {
  if (typeof window === "undefined") return;
  const w = window as W;
  if (!w.fbq) {
    const n: Fbq = function (...x: unknown[]) {
      // eslint-disable-next-line prefer-rest-params
      if (n.callMethod) n.callMethod(...x); else n.queue!.push(arguments);
    };
    n.push = n; n.loaded = true; n.version = "2.0"; n.queue = [];
    w.fbq = n;
    w._fbq ??= n;
    n("init", PIXEL_ID); // init selalu paling depan di antrean
  }
  w.fbq(...a);
}

type Oaiq = ((...a: unknown[]) => void) & { q?: unknown[] };

/** OpenAI Ads Measurement Pixel (script di src/components/GoogleTag.tsx). Stub antrean `q.q` sesuai snippet resmi; init paling depan. */
export function oaiq(...a: unknown[]) {
  if (typeof window === "undefined") return;
  const w = window as Window & { oaiq?: Oaiq };
  if (!w.oaiq) {
    const q: Oaiq = function () {
      // eslint-disable-next-line prefer-rest-params
      q.q!.push(arguments);
    };
    q.q = [];
    w.oaiq = q;
    q("init", { pixelId: OAI_PIXEL_ID });
  }
  w.oaiq(...a);
}

// ponytail: amount = minor unit ISO 4217 (IDR = 2 desimal → ×100). Docs OpenAI belum tegas soal IDR; cek nilai di Event Stream, kalau 100× kebesaran hapus ×100.
const oaiAmount = (rp: number) => Math.round(rp * 100);

// GA4 → event standar OpenAI Ads. order_created pakai event_id = invoice (dedup dengan Conversions API server).
const OAI: Record<string, string> = { view_item: "contents_viewed", add_to_cart: "items_added", begin_checkout: "checkout_started", purchase: "order_created" };

// GA4 → event standar Meta. Purchase pakai eventID = invoice (dedup dengan Conversions API server).
const META: Record<string, string> = { view_item: "ViewContent", add_to_cart: "AddToCart", begin_checkout: "InitiateCheckout", purchase: "Purchase", generate_lead: "Contact" };

export function track(event: string, params: Record<string, unknown> = {}) {
  if (typeof window === "undefined") return;
  const w = window as W;
  w.dataLayer = w.dataLayer || [];
  // gtag harus push objek `arguments` (bukan array) supaya dibaca Google tag
  // eslint-disable-next-line prefer-rest-params
  w.gtag = w.gtag || function () { w.dataLayer!.push(arguments); };
  w.gtag("event", event, params);

  const m = META[event];
  const o = OAI[event];
  if ((!m && !o) || /^\/(dashboard|stringer)/.test(location.pathname)) return;
  const items = (params.items as GaItem[] | undefined) ?? [];
  const value = typeof params.value === "number" ? params.value - (Number(params.shipping) || 0) : undefined; // tanpa ongkir, sama dengan server
  if (o) {
    const data = {
      type: "contents",
      ...(value !== undefined ? { amount: oaiAmount(value), currency: "IDR" } : {}),
      contents: items.map((i) => ({ id: i.meta_id ?? i.item_id, name: i.item_name, content_type: "product", quantity: i.quantity, amount: oaiAmount(i.price), currency: "IDR" })),
    };
    if (params.transaction_id) oaiq("measure", o, data, { event_id: String(params.transaction_id) });
    else oaiq("measure", o, data);
  }
  if (!m) return;
  const data = items.length
    ? { currency: "IDR", value, content_type: params.meta_type === "product_group" ? "product_group" : "product", content_ids: items.map((i) => i.meta_id ?? i.item_id), contents: items.map((i) => ({ id: i.meta_id ?? i.item_id, quantity: i.quantity, item_price: i.price })), num_items: items.reduce((n, i) => n + i.quantity, 0) }
    : {};
  if (params.transaction_id) fbq("track", m, data, { eventID: String(params.transaction_id) });
  else fbq("track", m, data);
}

/** Event e-commerce standar: currency IDR, value = Σ harga × qty kalau tidak diberikan. */
export function trackEcom(event: string, items: GaItem[], extra: Record<string, unknown> = {}) {
  const value = items.reduce((t, i) => t + i.price * i.quantity, 0);
  track(event, { currency: "IDR", value, items, ...extra });
}
