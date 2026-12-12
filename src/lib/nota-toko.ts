// Nota toko offline (kasir POS Tirtonichub) milik satu nomor HP, untuk tab Pesanan Toko di /riwayat/[phone].
// Pakai env yang sama dengan Ace Points: TIRTONICHUB_POINTS_URL (…/api/points) + POINTS_API_SECRET. Hub mati → [].
export type NotaToko = {
  notaNo: string;
  soldAt: string;
  cabang: string;
  items: { name: string; qty: number; price: number; total: number }[];
  total: number;
  payments: { method: string; amount: number }[];
  discountNote: string | null;
};

export function hubUrl(params: Record<string, string>): URL | null {
  const base = process.env.TIRTONICHUB_POINTS_URL;
  if (!base || !process.env.POINTS_API_SECRET) return null;
  const u = new URL(base);
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
  return u;
}

export async function fetchNotaToko(phone: string): Promise<NotaToko[]> {
  const u = hubUrl({ mode: "nota", phone });
  if (!u) return [];
  try {
    const res = await fetch(u, { headers: { "x-points-secret": process.env.POINTS_API_SECRET! }, next: { revalidate: 60 }, signal: AbortSignal.timeout(5000) });
    if (!res.ok) return [];
    return ((await res.json()) as { nota?: NotaToko[] }).nota ?? [];
  } catch {
    return [];
  }
}
