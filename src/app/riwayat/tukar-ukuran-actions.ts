"use server";

import { revalidatePath } from "next/cache";
import { ajukanTukar, batalTukar, opsiTukar } from "@/lib/tukar-ukuran";

// Publik (tanpa login, seperti penilaian): diverifikasi nomor HP + order Diterima ≤3 hari di lib/tukar-ukuran.
export async function ambilOpsiTukar(orderId: string, itemId: string, phone: string) {
  return opsiTukar(orderId, itemId, phone);
}

export async function kirimTukar(input: { orderId: string; itemId: string; phone: string; productId: string; variantId: string | null; alasan?: string }) {
  const r = await ajukanTukar(input);
  if (r.ok) revalidatePath(`/riwayat/${input.phone}`);
  return r;
}

export async function batalkanTukar(id: string, phone: string) {
  const ok = await batalTukar(id, phone);
  revalidatePath(`/riwayat/${phone}`);
  return ok;
}

// Refund: publik seperti tukar ukuran — diverifikasi nomor HP + tombol dibuka admin (lib/refund).
export async function kirimRefund(input: { orderId: string; phone: string; alasan: string; jenis?: string; nama?: string; nomor?: string; pemilik?: string }) {
  const { ajukanRefund } = await import("@/lib/refund");
  const r = await ajukanRefund(input);
  if (r.ok) revalidatePath(`/riwayat/${input.phone}`);
  return r;
}
