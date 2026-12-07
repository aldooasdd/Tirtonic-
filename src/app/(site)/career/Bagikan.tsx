"use client";

import { useState } from "react";

// Bagikan lowongan: share sheet HP, kalau tidak ada → salin link.
export default function Bagikan({ slug, judul, label = false }: { slug: string; judul: string; label?: boolean }) {
  const [salin, setSalin] = useState(false);
  const klik = async () => {
    const url = `${location.origin}/career/${slug}`;
    try {
      if (navigator.share) return void (await navigator.share({ title: `${judul} — Tirtonic`, url }));
      await navigator.clipboard.writeText(url);
      setSalin(true);
      setTimeout(() => setSalin(false), 2000);
    } catch {
      /* dibatalkan */
    }
  };
  return (
    <button
      type="button"
      onClick={klik}
      aria-label={`Bagikan lowongan ${judul}`}
      className={`inline-flex items-center gap-2 rounded-full text-sm font-[600] text-neutral-700 transition-colors hover:bg-neutral-100 hover:text-neutral-950 ${label ? "px-5 py-3" : "p-2"}`}
    >
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <circle cx="18" cy="5" r="2.5" /><circle cx="6" cy="12" r="2.5" /><circle cx="18" cy="19" r="2.5" /><path d="m8.2 10.8 7.6-4.4M8.2 13.2l7.6 4.4" />
      </svg>
      {label && (salin ? "Link disalin" : "Bagikan")}
      {!label && salin && <span className="text-xs">Disalin</span>}
    </button>
  );
}
