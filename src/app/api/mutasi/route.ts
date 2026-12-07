import { createHmac, timingSafeEqual } from "node:crypto";
import { type NextRequest, NextResponse } from "next/server";
import { terimaMutasi } from "@/lib/chat-order";

export const dynamic = "force-dynamic";

// Webhook mutasi rekening (format Moota: array mutasi, header "Signature" = HMAC-SHA256(body, MOOTA_SECRET)).
// Mati (404) selama MOOTA_SECRET belum diset → verifikasi transfer manual lewat Cek Transfer di Tirtonichub.
export async function POST(req: NextRequest) {
  const secret = process.env.MOOTA_SECRET;
  if (!secret) return NextResponse.json({ error: "nonaktif" }, { status: 404 });
  const raw = await req.text();
  const sig = Buffer.from(req.headers.get("signature") ?? "");
  const want = Buffer.from(createHmac("sha256", secret).update(raw).digest("hex"));
  if (sig.length !== want.length || !timingSafeEqual(sig, want)) return NextResponse.json({ error: "signature" }, { status: 401 });
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "json" }, { status: 400 });
  }
  type M = { mutation_id?: string; id?: string; amount?: number | string; type?: string; bank_type?: string; bank?: { bank_type?: string } };
  const list = (Array.isArray(data) ? (data as M[]) : [])
    .filter((m) => (m.type ?? "CR").toUpperCase() === "CR") // hanya uang masuk
    .map((m) => ({ id: String(m.mutation_id ?? m.id ?? ""), nominal: Math.round(Number(m.amount)), bank: (m.bank?.bank_type ?? m.bank_type ?? "").toUpperCase() || undefined }));
  return NextResponse.json({ ok: true, ...(await terimaMutasi(list)) });
}
