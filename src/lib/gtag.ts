// Google tag (GTM-NVHS5B2T, dipasang di src/components/GoogleTag.tsx) — kirim event e-commerce GA4 / Google Ads.
// Aman dipanggil di server/SSR atau saat tag belum termuat: event masuk dataLayer dan dikirim begitu tag siap.
// meta_id = id di feed katalog Meta (id varian; produk tanpa varian = id produk). Tanpa meta_id → item_id.
export type GaItem = { item_id: string; meta_id?: string; item_name: string; item_brand?: string; item_category?: string; item_variant?: string; price: number; quantity: number };

type Fbq = ((...a: unknown[]) => void) & { queue?: unknown[]; callMethod?: (...a: unknown[]) => void; push?: unknown; loaded?: boolean; version?: string };
type W = Window & { dataLayer?: unknown[]; gtag?: (...a: unknown[]) => void; fbq?: Fbq; _fbq?: Fbq };

export const PIXEL_ID = process.env.NEXT_PUBLIC_META_PIXEL_ID || "1144864875001698"; // Meta Pixel "Tirtonic Web"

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
  if (!m || /^\/(dashboard|stringer)/.test(location.pathname)) return;
  const items = (params.items as GaItem[] | undefined) ?? [];
  const value = typeof params.value === "number" ? params.value - (Number(params.shipping) || 0) : undefined; // tanpa ongkir, sama dengan server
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
