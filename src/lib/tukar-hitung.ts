// Aturan tukar ukuran (murni, tanpa DB) — dipakai lib/tukar-ukuran (server) & OrderHistory.
export const TUKAR_HARI = 3; // tombol Tukar Ukuran muncul ≤3 hari setelah pesanan Diterima
export const AKTIF = ["BAYAR", "DIAJUKAN", "DITERIMA", "DIKIRIM"]; // satu item hanya boleh 1 tukar yang tidak ditolak/batal

/** Selisih bayar & sisa hangus: lebih mahal bayar selisih, lebih murah sisanya hangus. */
export const hitungSelisih = (lama: number, baru: number) => ({ selisih: Math.max(0, baru - lama), hangus: Math.max(0, lama - baru) });

export const masihBoleh = (o: { status: string; deliveredAt: Date | null; updatedAt: Date }, now = Date.now()) =>
  o.status === "DELIVERED" && now - (o.deliveredAt ?? o.updatedAt).getTime() <= TUKAR_HARI * 86_400_000;
