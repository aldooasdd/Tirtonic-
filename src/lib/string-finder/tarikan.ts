// Tarikan mesin senar per raket = main + cross + jumlah knot (tiap knot dikencangkan mesin = 1 tarikan; pre-stretch tidak dihitung).
// Dipakai sinkron counter mesin senar ↔ transaksi stringing (rekap harian di Tirtonichub).
export const PATTERN = ["16x19", "16x20", "16x18", "18x19", "18x20", "14x18", "18x16"] as const;

/** "16x19" / "16 x 19" → { main, cross }; tidak valid → null. */
export function parsePattern(s: string | null | undefined) {
  const m = /^\s*(\d{1,2})\s*[x×]\s*(\d{1,2})\s*$/i.exec(s ?? "");
  if (!m) return null;
  const main = +m[1], cross = +m[2];
  return main >= 8 && main <= 24 && cross >= 8 && cross <= 24 ? { main, cross } : null;
}

export const normPattern = (s: string | null | undefined) => {
  const p = parsePattern(s);
  return p ? `${p.main}x${p.cross}` : null;
};

export const validKnot = (v: unknown) => {
  const n = Number(v);
  return Number.isInteger(n) && n >= 1 && n <= 12 ? n : null;
};

/** Tarikan standar satu raket; data kurang → null. */
export function tarikan(pattern: string | null | undefined, knot: number | null | undefined) {
  const p = parsePattern(pattern);
  return p && knot ? p.main + p.cross + knot : null;
}

// ponytail: self-check, jalankan via tsx bila rumus berubah.
export function demo() {
  if (tarikan("16x19", 2) !== 37 || tarikan("18x20", 4) !== 42 || tarikan("14x18", 0) !== null || tarikan("abc", 2) !== null) throw new Error("tarikan salah");
  if (normPattern(" 16 X 19 ") !== "16x19" || validKnot(0) !== null || validKnot(3) !== 3) throw new Error("parse salah");
  return "ok";
}
