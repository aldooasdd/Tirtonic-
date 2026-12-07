"use server";

import { headers } from "next/headers";
import { searchLocations, type LocationOption, type RateOption } from "@/lib/ongkir";
import { shippingOptions } from "@/lib/orders";
import { ambilChat, isiPengiriman, unggahBukti } from "@/lib/chat-order";

// ponytail: rate limit per IP di memori per instance (Vercel bisa banyak instance) — cukup untuk cegah spam ringan;
// pindah ke KV/DB kalau ada penyalahgunaan nyata.
const hit = new Map<string, number[]>();
function batas(): boolean {
  const ip = headers().get("x-forwarded-for")?.split(",")[0]?.trim() || "?";
  const now = Date.now();
  const xs = (hit.get(ip) ?? []).filter((t) => now - t < 60_000);
  xs.push(now);
  hit.set(ip, xs);
  if (hit.size > 5000) hit.clear();
  return xs.length > 40;
}
const TERLALU = { ok: false as const, error: "Terlalu banyak percobaan, coba lagi 1 menit lagi." };

export async function cariLokasi(q: string): Promise<LocationOption[]> {
  if (batas()) return [];
  return searchLocations(q.slice(0, 60));
}

export async function cekOngkir(kode: string, dest: string): Promise<RateOption[]> {
  if (batas()) return [];
  const o = await ambilChat(kode);
  if (!o || o.status !== "PENDING") return [];
  return shippingOptions(dest, o.items.map((i) => ({ productId: i.productId!, variantId: i.variantId, qty: i.qty, nama: i.nama, varian: i.varian, harga: i.harga, gambar: i.gambar, wasDiscounted: false, b1g1: false, gift: false })));
}

export async function simpanPengiriman(kode: string, d: Parameters<typeof isiPengiriman>[1]) {
  if (batas()) return TERLALU;
  return isiPengiriman(kode, d);
}

export async function kirimBukti(kode: string, fd: FormData) {
  if (batas()) return TERLALU;
  const f = fd.get("bukti");
  if (!(f instanceof File) || !f.size) return { ok: false as const, error: "Pilih file bukti transfer." };
  return unggahBukti(kode, f);
}
