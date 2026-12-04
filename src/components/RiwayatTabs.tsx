"use client";

import { useState } from "react";

const TABS = [
  ["stringing", "Stringing"],
  ["pesanan", "Pesanan Toko"],
] as const;
type Tab = (typeof TABS)[number][0];

/** Switch Stringing / Pesanan Toko di /riwayat/[phone]. Kedua isi sudah ada di halaman ([data-tab-panel]),
 *  jadi ganti tab cukup tampil/sembunyi + ubah URL (?tab=) tanpa minta ulang ke server. */
export default function RiwayatTabs({ initial }: { initial: Tab }) {
  const [tab, setTab] = useState<Tab>(initial);

  const pilih = (k: Tab) => {
    setTab(k);
    document.querySelectorAll<HTMLElement>("[data-tab-panel]").forEach((el) => (el.hidden = el.dataset.tabPanel !== k));
    const u = new URL(location.href);
    if (k === "pesanan") u.searchParams.set("tab", "pesanan");
    else u.searchParams.delete("tab");
    history.replaceState(history.state, "", u);
  };

  return (
    <nav className="relative flex items-center rounded-2xl bg-slate-200/70 p-1">
      {/* pill putih meluncur ke tab aktif (transform, ringan di HP) */}
      <span
        aria-hidden
        className="absolute inset-y-1 left-1 w-[calc(50%-4px)] rounded-[12px] bg-white shadow-sm transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]"
        style={{ transform: tab === "pesanan" ? "translateX(100%)" : "none" }}
      />
      {TABS.map(([k, l]) => (
        <button
          key={k}
          type="button"
          onClick={() => pilih(k)}
          aria-pressed={tab === k}
          className={`relative z-10 flex-1 rounded-[12px] px-3 py-2 text-center text-xs font-semibold tracking-tight transition-colors ${tab === k ? "text-slate-900" : "text-slate-600 hover:text-slate-900"}`}
        >
          {l}
        </button>
      ))}
    </nav>
  );
}
