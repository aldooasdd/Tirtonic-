import type { Posisi } from "@/lib/karier-info";

// Kuota pelamar penuh → tombol Lamar mati. Aman dipakai di client.
export const penuh = (l: Pick<Posisi, "kuota" | "pelamar">) => l.kuota != null && (l.pelamar ?? 0) >= l.kuota;
