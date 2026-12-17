// Normalisasi nomor WhatsApp ke format internasional tanpa "+" (62xxxxxxxxxx untuk Indonesia).
// Indonesia: 08xx, 8xx, +62xx, 62xx, dengan spasi/strip.
// Luar negeri: +<kode negara>… / 00<kode negara>… / kode negara langsung (mis. 61412…) → digit apa adanya.
// Null kalau tidak valid.
export function normalizePhone(input: string): string | null {
  const raw = (input || "").trim();
  let n = raw.replace(/[^\d]/g, "");
  if (!n) return null;
  const intl = raw.startsWith("+") || n.startsWith("00");
  if (n.startsWith("00")) n = n.slice(2);
  if (!intl && n.startsWith("0")) n = "62" + n.slice(1);
  else if (!intl && n.startsWith("8")) n = "62" + n;
  else if (n.startsWith("620")) n = "62" + n.slice(3);
  if (n.startsWith("62")) {
    const rest = n.slice(2);
    if (!rest.startsWith("8")) return null;
    if (rest.length < 8 || rest.length > 13) return null; // panjang wajar
    return n;
  }
  // ponytail: nomor asing cuma dicek panjang E.164 (10–15 digit termasuk kode negara), tanpa tabel kode negara
  if (n.startsWith("0") || n.length < 10 || n.length > 15) return null;
  return n;
}

// Format tampilan: 0812… untuk Indonesia, +<kode negara>… untuk nomor asing.
export function displayPhone(n: string): string {
  if (n.startsWith("62")) return "0" + n.slice(2);
  return /^\d{10,15}$/.test(n) ? "+" + n : n;
}
