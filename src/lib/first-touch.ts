import "server-only";
import { cookies, headers } from "next/headers";

// Asal kunjungan pertama dari cookie tt_first (diset components/FirstTouch).
export function readFirstTouch(): { page: string | null; source: string | null } {
  try {
    const raw = cookies().get("tt_first")?.value;
    if (!raw) return { page: null, source: null };
    const j = JSON.parse(decodeURIComponent(raw)) as { p?: string; s?: string; r?: string };
    return { page: j.p || null, source: sourceLabel(j.s, j.r) };
  } catch {
    return { page: null, source: null };
  }
}

/** ?src=/utm_source menang; selain itu tebak dari domain referrer. */
export function sourceLabel(tag?: string, ref?: string): string {
  const t = (tag || "").toLowerCase();
  if (t) {
    if (/^(ig|insta)/.test(t)) return "Instagram";
    if (/^(wa|whatsapp)/.test(t)) return "WhatsApp";
    if (/^(fb|facebook)/.test(t)) return "Facebook";
    if (/^(tt|tiktok)/.test(t)) return "TikTok";
    if (/^qr/.test(t)) return "QR";
    if (/^google/.test(t)) return "Google";
    return tag!;
  }
  const r = (ref || "").toLowerCase();
  if (!r) return "Langsung";
  if (r.includes("instagram")) return "Instagram";
  if (r.includes("google")) return "Google";
  if (r.includes("facebook") || r === "fb.me" || r.startsWith("l.facebook") || r.startsWith("m.facebook")) return "Facebook";
  if (r.includes("whatsapp") || r === "wa.me") return "WhatsApp";
  if (r.includes("tiktok")) return "TikTok";
  if (r.includes("bing") || r.includes("yahoo") || r.includes("duckduckgo")) return "Search";
  if (r.includes("tokopedia") || r.includes("shopee")) return "Marketplace";
  return r.replace(/^www\./, "");
}

// ID pengunjung Google dari cookie (diset GTM/GA4 & Conversion Linker) — dipakai Tirtonichub untuk kirim purchase ke GA4.
// _ga = GA1.1.<client_id>; _ga_8SEHXV32QQX = GS1.1.<session_id>.… atau GS2.1.s<session_id>$…; _gcl_aw = GCL.<ts>.<gclid>
export function parseGa(ga?: string, sesi?: string, gcl?: string) {
  return {
    gaClientId: ga?.match(/^GA\d\.\d\.(\d+\.\d+)$/)?.[1] ?? null,
    gaSessionId: sesi?.match(/^GS\d\.\d\.s?(\d+)/)?.[1] ?? null,
    gclid: gcl?.split(".").slice(2).join(".") || null,
  };
}
export function readGa() {
  try {
    const c = cookies();
    return parseGa(c.get("_ga")?.value, c.get("_ga_8SEHXV32QQX")?.value, c.get("_gcl_aw")?.value);
  } catch {
    return parseGa();
  }
}

// Cookie Meta Pixel (_fbp, _fbc) + OpenAI Ads Pixel (__oppref klik iklan ChatGPT, __obref browser) + IP & user agent pembeli
// → dicocokkan Meta (CAPI web) dan OpenAI (Conversions API dari Tirtonichub) saat Purchase.
export function readMeta() {
  try {
    const c = cookies();
    const h = headers();
    return {
      fbp: c.get("_fbp")?.value ?? null,
      fbc: c.get("_fbc")?.value ?? null,
      oppref: c.get("__oppref")?.value ?? null,
      obref: c.get("__obref")?.value ?? null,
      ip: h.get("x-forwarded-for")?.split(",")[0].trim() || h.get("x-real-ip") || null,
      ua: h.get("user-agent"),
    };
  } catch {
    return null;
  }
}

/** Kode ref sales: isian checkout, kalau kosong dari cookie tt_ref (link ?ref=). Huruf besar, huruf/angka saja. */
export function readSalesRef(isian?: string): string | null {
  let v = isian || "";
  if (!v.trim()) try { v = cookies().get("tt_ref")?.value ?? ""; } catch {}
  return v.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 20) || null;
}
