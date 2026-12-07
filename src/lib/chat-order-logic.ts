// Logika murni pesanan dari chat (tanpa DB) — diuji di tests/chat-order-logic.test.ts.
export const CHAT_BERLAKU_JAM = 24;
export const INGAT_JAM = [6, 20] as const;
export const REKENING = [
  { bank: "BCA", nomor: "0375437703" },
  { bank: "Mandiri", nomor: "1220014575875" },
  { bank: "BRI", nomor: "203301012911507" },
] as const;
export const ATAS_NAMA = "Yupie Milenia Nisa";

/** Kode unik 1–999 yang belum dipakai pesanan lain yang menunggu bayar. null = penuh. */
export function pilihKodeUnik(dipakai: Set<number>, rnd = Math.random): number | null {
  if (dipakai.size >= 999) return null;
  for (let i = 0; i < 50; i++) {
    const k = 1 + Math.floor(rnd() * 999);
    if (!dipakai.has(k)) return k;
  }
  for (let k = 1; k <= 999; k++) if (!dipakai.has(k)) return k;
  return null;
}

/** Total transfer = subtotal + ongkir (gratis bila subtotal ≥ min) − kode unik. */
export function hitungTotal(subtotal: number, ongkir: number, kodeUnik: number, freeMin: number) {
  const gratis = ongkir > 0 && subtotal >= freeMin;
  const ongkirAkhir = gratis ? 0 : ongkir;
  return { ongkir: ongkirAkhir, gratis, total: Math.max(0, subtotal + ongkirAkhir - kodeUnik) };
}

/** Cocokkan nominal mutasi ke pesanan menunggu bayar (nominal persis). */
export function cocokMutasi<T extends { total: number }>(nominal: number, pesanan: T[]): { cocok: T | null; kandidat: T[] } {
  const k = pesanan.filter((p) => p.total === nominal);
  return { cocok: k.length === 1 ? k[0] : null, kandidat: k };
}

/** Pesan pengingat/kedaluwarsa yang jatuh tempo untuk pesanan dibuat `dibuat`. */
export function jatuhTempo(dibuat: Date, now: Date): ("ingat6" | "ingat20" | "kedaluwarsa")[] {
  const jam = (now.getTime() - dibuat.getTime()) / 3_600_000;
  if (jam >= CHAT_BERLAKU_JAM) return ["kedaluwarsa"];
  return INGAT_JAM.filter((h) => jam >= h).map((h) => (h === 6 ? "ingat6" : "ingat20"));
}

const ALFABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // tanpa 0/O/1/I biar tak salah baca
/** Kode link 8 karakter acak (kripto). */
export function kodeLink(bytes: Uint8Array): string {
  return Array.from(bytes.slice(0, 8), (b) => ALFABET[b % ALFABET.length]).join("");
}
