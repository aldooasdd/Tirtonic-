import "server-only";
import { timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";

/** Panggilan dari Tirtonichub: header x-hub-secret = POINTS_API_SECRET. */
export function hubAuthed(req: NextRequest): boolean {
  const secret = process.env.POINTS_API_SECRET ?? "";
  const got = req.headers.get("x-hub-secret") ?? "";
  if (!secret || got.length !== secret.length) return false;
  return timingSafeEqual(Buffer.from(got), Buffer.from(secret));
}
