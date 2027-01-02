"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

// Sesudah membaca artikel (≤60 menit, lihat ArtikelLacak): catat halaman produk / shop yang dibuka,
// supaya Insight Artikel di Tirtonichub tahu pembaca lanjut ke katalog atau tidak.
const BATAS = 60 * 60_000;

export default function LanjutKatalog() {
  const path = usePathname();
  useEffect(() => {
    if (!path || !/^\/(product\/|shop)/.test(path)) return;
    try {
      const s = JSON.parse(localStorage.getItem("tt_art") ?? "null") as { id?: string; at?: number } | null;
      if (!s?.id || !s.at || Date.now() - s.at > BATAS) return;
      const kunci = `tt_lanjut:${s.id}:${path}`;
      if (sessionStorage.getItem(kunci)) return;
      sessionStorage.setItem(kunci, "1");
      fetch("/api/artikel-lacak", {
        method: "POST",
        keepalive: true,
        headers: { "content-type": "text/plain" },
        body: JSON.stringify({ t: "lanjut", id: s.id, path }),
      }).catch(() => {});
    } catch { /* abaikan */ }
  }, [path]);
  return null;
}
