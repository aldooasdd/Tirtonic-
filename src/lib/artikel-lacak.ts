// Pelacak artikel: aturan murni (tanpa DB) untuk asal kunjungan, perangkat, bot, dan lokasi.
// Dipakai /api/artikel-lacak. Lokasi dari header geo Vercel (kota/provinsi) — IP tidak disimpan.

/** Asal kunjungan: tag ?src= / utm_source menang; selain itu dari domain referrer. */
export function sumberArtikel(tag: string | null | undefined, refHost: string | null | undefined, hostSendiri = "tirtonic.com"): string {
  const t = (tag || "").toLowerCase().trim();
  if (t) {
    if (/^(ig|insta)/.test(t)) return "Instagram";
    if (/^(wa|whatsapp)/.test(t)) return "WhatsApp";
    if (/^(fb|facebook|meta)/.test(t)) return "Facebook";
    if (/^(tt|tiktok)/.test(t)) return "TikTok";
    if (/^(yt|youtube)/.test(t)) return "YouTube";
    if (/^qr/.test(t)) return "QR";
    if (/chatgpt|openai/.test(t)) return "ChatGPT";
    if (/perplexity/.test(t)) return "Perplexity";
    if (/gemini/.test(t)) return "Gemini";
    if (/copilot/.test(t)) return "Copilot";
    if (/claude/.test(t)) return "Claude";
    if (/^google/.test(t)) return "Google";
    if (/^(email|newsletter)/.test(t)) return "Email";
    return t.slice(0, 40);
  }
  const r = (refHost || "").toLowerCase().replace(/^www\./, "");
  if (!r) return "Langsung";
  if (r === hostSendiri || r.endsWith(`.${hostSendiri}`)) return "Internal";
  if (r.includes("chatgpt.com") || r.includes("openai.com")) return "ChatGPT";
  if (r.includes("perplexity")) return "Perplexity";
  if (r.startsWith("gemini.google") || r.startsWith("bard.google")) return "Gemini";
  if (r.includes("copilot.microsoft")) return "Copilot";
  if (r.includes("claude.ai")) return "Claude";
  if (/(^|\.)google\./.test(r) || r.startsWith("google.")) return "Google";
  if (/(bing|yahoo|duckduckgo|yandex|ecosia|brave)\./.test(r)) return "Mesin pencari lain";
  if (r.includes("instagram")) return "Instagram";
  if (r.includes("facebook") || r === "fb.me" || r === "fb.com") return "Facebook";
  if (r.includes("whatsapp") || r === "wa.me") return "WhatsApp";
  if (r.includes("tiktok")) return "TikTok";
  if (r.includes("youtube") || r === "youtu.be") return "YouTube";
  if (r === "t.co" || r.includes("twitter") || r === "x.com") return "X (Twitter)";
  if (r.includes("threads")) return "Threads";
  if (r.includes("linktr.ee")) return "Linktree";
  if (r.includes("tokopedia") || r.includes("shopee")) return "Marketplace";
  return r.slice(0, 60);
}

/** Domain dari URL referrer (tanpa path/query, supaya tak menyimpan data pribadi). */
export function hostDari(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, "") || null;
  } catch {
    return null;
  }
}

export function perangkatDari(ua: string): "HP" | "Tablet" | "Desktop" {
  if (/iPad|Tablet|PlayBook|Silk|Kindle/i.test(ua) || (/Android/i.test(ua) && !/Mobi/i.test(ua))) return "Tablet";
  if (/Mobi|iPhone|iPod|Android|Windows Phone/i.test(ua)) return "HP";
  return "Desktop";
}

export const isBot = (ua: string) =>
  !ua || /bot|crawl|spider|slurp|facebookexternalhit|embedly|preview|headless|lighthouse|pagespeed|python|curl|wget|axios|node-fetch|go-http/i.test(ua);

// Kode provinsi ISO 3166-2:ID (header x-vercel-ip-country-region) → nama.
const PROVINSI: Record<string, string> = {
  AC: "Aceh", BA: "Bali", BB: "Kep. Bangka Belitung", BE: "Bengkulu", BT: "Banten", GO: "Gorontalo", JA: "Jambi",
  JB: "Jawa Barat", JI: "Jawa Timur", JK: "DKI Jakarta", JT: "Jawa Tengah", KB: "Kalimantan Barat", KI: "Kalimantan Timur",
  KR: "Kepulauan Riau", KS: "Kalimantan Selatan", KT: "Kalimantan Tengah", KU: "Kalimantan Utara", LA: "Lampung",
  MA: "Maluku", MU: "Maluku Utara", NB: "Nusa Tenggara Barat", NT: "Nusa Tenggara Timur", PA: "Papua", PB: "Papua Barat",
  PD: "Papua Barat Daya", PE: "Papua Pegunungan", PS: "Papua Selatan", PT: "Papua Tengah", RI: "Riau", SA: "Sulawesi Utara",
  SB: "Sumatera Barat", SG: "Sulawesi Tenggara", SN: "Sulawesi Selatan", SR: "Sulawesi Barat", SS: "Sumatera Selatan",
  ST: "Sulawesi Tengah", SU: "Sumatera Utara", YO: "DI Yogyakarta",
};

/** Lokasi dari header geo Vercel. Kota di-encode URI oleh Vercel. */
export function lokasiDari(h: { get(n: string): string | null }): { kota: string | null; provinsi: string | null; negara: string | null } {
  const dec = (v: string | null) => {
    if (!v) return null;
    try { return decodeURIComponent(v).slice(0, 80); } catch { return v.slice(0, 80); }
  };
  const negara = h.get("x-vercel-ip-country")?.slice(0, 2) || null;
  const reg = h.get("x-vercel-ip-country-region")?.slice(0, 8) || null;
  return {
    kota: dec(h.get("x-vercel-ip-city")),
    provinsi: reg ? (negara === "ID" ? PROVINSI[reg.toUpperCase()] ?? reg : reg) : null,
    negara,
  };
}

/** Angka aman dalam rentang. */
export const batas = (v: unknown, min: number, max: number) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : min;
};

/** Teks pendek aman (utm dll.). */
export const pendek = (v: unknown, max = 80) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);
