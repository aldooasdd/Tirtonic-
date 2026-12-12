import { NextRequest } from "next/server";
import { hubUrl } from "@/lib/nota-toko";
import { normalizePhone } from "@/lib/string-finder/phone";

// Unduh PDF nota toko: proxy ke Tirtonichub (secret tetap di server). Hub hanya kirim PDF bila nomor cocok dengan nota.
export async function GET(req: NextRequest) {
  const phone = normalizePhone(req.nextUrl.searchParams.get("phone") ?? "");
  const nota = (req.nextUrl.searchParams.get("nota") ?? "").trim().toUpperCase();
  if (!phone || !/^[A-Z0-9-]{3,30}$/.test(nota)) return new Response("Nota tidak ditemukan", { status: 404 });
  const u = hubUrl({ mode: "pdf", phone, nota });
  if (!u) return new Response("Nota tidak tersedia", { status: 503 });
  const res = await fetch(u, { headers: { "x-points-secret": process.env.POINTS_API_SECRET! }, cache: "no-store", signal: AbortSignal.timeout(15000) }).catch(() => null);
  if (!res?.ok) return new Response("Nota tidak ditemukan", { status: 404 });
  return new Response(await res.arrayBuffer(), {
    headers: { "content-type": "application/pdf", "content-disposition": `inline; filename="Nota-${nota}.pdf"`, "cache-control": "private, no-store" },
  });
}
