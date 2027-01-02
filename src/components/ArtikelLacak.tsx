"use client";

import { useEffect } from "react";

// Pelacak di halaman artikel: asal kunjungan, lama membaca (detik aktif), scroll terjauh, klik produk.
// Anonim: pengunjung = id acak di browser. Semua gagal diabaikan — tak pernah mengganggu tampilan.
// Sesudah membaca, "tt_art" (localStorage, 60 menit) dipakai LanjutKatalog untuk mencatat produk yang dibuka.

const API = "/api/artikel-lacak";
export const KUNCI_ARTIKEL = "tt_art";

function idPengunjung(): string {
  try {
    let v = localStorage.getItem("tt_vid");
    if (!v) {
      v = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      localStorage.setItem("tt_vid", v);
    }
    return v;
  } catch {
    return `s-${Math.random().toString(36).slice(2)}`;
  }
}

function kirim(body: object, beacon = false) {
  const json = JSON.stringify(body);
  try {
    if (beacon && navigator.sendBeacon?.(API, new Blob([json], { type: "text/plain" }))) return;
  } catch { /* lanjut fetch */ }
  fetch(API, { method: "POST", body: json, keepalive: true, headers: { "content-type": "text/plain" } }).catch(() => {});
}

export default function ArtikelLacak({ id }: { id: string }) {
  useEffect(() => {
    let visitId: string | null = null;
    let detik = 0, scroll = 0, klik = 0, terkirim = "";
    let aktif = Date.now();
    const q = new URLSearchParams(location.search);
    const utm = { src: q.get("src"), source: q.get("utm_source"), medium: q.get("utm_medium"), campaign: q.get("utm_campaign") };

    const simpanSesi = () => {
      if (!visitId) return;
      try { localStorage.setItem(KUNCI_ARTIKEL, JSON.stringify({ id: visitId, at: Date.now() })); } catch { /* abaikan */ }
    };
    const kirimBaca = (beacon = false) => {
      if (!visitId) return;
      const k = `${detik}|${scroll}|${klik}`;
      if (k === terkirim) return;
      terkirim = k;
      kirim({ t: "baca", id: visitId, d: detik, sc: scroll, k: klik }, beacon);
      simpanSesi();
    };

    fetch(API, {
      method: "POST",
      headers: { "content-type": "text/plain" },
      body: JSON.stringify({ t: "mulai", a: id, v: idPengunjung(), ref: document.referrer || null, utm }),
    })
      .then((r) => (r.ok && r.status !== 204 ? r.json() : null))
      .then((j: { id?: string } | null) => { if (j?.id) { visitId = j.id; simpanSesi(); kirimBaca(); } })
      .catch(() => {});

    const el = document.querySelector("article");
    const ukurScroll = () => {
      if (!el) return;
      const r = el.getBoundingClientRect();
      const pct = r.height > 0 ? ((window.innerHeight - r.top) / r.height) * 100 : 0;
      scroll = Math.max(scroll, Math.min(100, Math.max(0, Math.round(pct))));
    };
    const gerak = () => { aktif = Date.now(); };
    const onScroll = () => { gerak(); ukurScroll(); };
    const onKlik = (e: MouseEvent) => {
      gerak();
      const a = (e.target as HTMLElement)?.closest?.("a");
      if (a && /\/product\//.test(a.getAttribute("href") ?? "")) { klik++; kirimBaca(true); }
    };
    const onHide = () => { if (document.visibilityState === "hidden") kirimBaca(true); };
    const onPageHide = () => kirimBaca(true);

    // detik aktif: tab terlihat dan ada gerakan dalam 30 detik terakhir
    const tik = window.setInterval(() => {
      if (document.visibilityState === "visible" && Date.now() - aktif < 30_000 && detik < 3600) detik++;
    }, 1000);
    const berkala = window.setInterval(() => kirimBaca(), 15_000);

    ukurScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("mousemove", gerak, { passive: true });
    window.addEventListener("keydown", gerak);
    window.addEventListener("touchstart", gerak, { passive: true });
    document.addEventListener("click", onKlik, true);
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", onPageHide);
    return () => {
      kirimBaca(true);
      window.clearInterval(tik);
      window.clearInterval(berkala);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("mousemove", gerak);
      window.removeEventListener("keydown", gerak);
      window.removeEventListener("touchstart", gerak);
      document.removeEventListener("click", onKlik, true);
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", onPageHide);
    };
  }, [id]);
  return null;
}
