"use client";

import Link from "next/link";
import { useLayoutEffect, useRef, useState } from "react";
import { KATS } from "@/lib/shop-kat";

const KEY = "shoptab_box"; // posisi pill terakhir: halaman baru mulai dari situ lalu meluncur ke tab aktif

/** Bar kategori shop gaya dock kaca (sama dengan filter kota di /event). Pill hitam meluncur ke tab yang diklik. Kategori kosong disembunyikan. */
export default function ShopTabs({ aktif, jumlah }: { aktif?: string; jumlah: Record<string, number> }) {
  const [on, setOn] = useState(aktif ?? "");
  const nav = useRef<HTMLElement>(null);
  const [box, setBox] = useState<{ left: number; width: number; anim: boolean } | null>(null);

  useLayoutEffect(() => setOn(aktif ?? ""), [aktif]);

  useLayoutEffect(() => {
    const measure = (anim: boolean) => {
      const el = nav.current?.querySelector<HTMLElement>(`[data-key="${CSS.escape(on)}"]`);
      if (!el) return;
      const b = { left: el.offsetLeft, width: el.offsetWidth };
      setBox({ ...b, anim });
      try { sessionStorage.setItem(KEY, JSON.stringify(b)); } catch {}
    };
    let prev: { left: number; width: number } | null = null;
    try { prev = JSON.parse(sessionStorage.getItem(KEY) || "null"); } catch {}
    if (prev && !box) {
      setBox({ ...prev, anim: false }); // mulai dari posisi halaman sebelumnya
      requestAnimationFrame(() => requestAnimationFrame(() => measure(true)));
    } else measure(!!box);
    document.fonts?.ready.then(() => measure(false));
    const onResize = () => measure(false);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [on]); // eslint-disable-line react-hooks/exhaustive-deps

  const pil = (k: string) =>
    `relative z-10 whitespace-nowrap rounded-full px-4 py-2 text-sm font-[600] transition-colors duration-300 active:scale-95 ${on === k ? "text-white" : "text-neutral-700 hover:bg-white/50 hover:text-neutral-950"}`;
  const tabs = [{ k: "", href: "/shop", label: "Semua" }, ...KATS.filter((k) => jumlah[k.db] || !Object.keys(jumlah).length).map((k) => ({ k: k.slug, href: `/shop/${k.slug}`, label: k.label }))];

  return (
    <div className="relative z-20 mx-auto mt-4 max-w-[1400px] px-4 sm:px-6">
      {/* warna di belakang kaca supaya efek liquid glass kelihatan */}
      <div aria-hidden className="pointer-events-none absolute inset-x-10 inset-y-1 -z-10 rounded-full bg-gradient-to-r from-lime-300/50 via-emerald-200/40 to-sky-300/50 blur-2xl" />
      <div className="liquid-tabs rounded-full p-1.5">
        <nav ref={nav} className="relative flex gap-1 overflow-x-auto [scrollbar-width:none] [&>a:first-of-type]:ml-auto [&>a:last-of-type]:mr-auto">
          {tabs.map((t) => (
            <Link key={t.k} data-key={t.k} href={t.href} onClick={() => setOn(t.k)} className={pil(t.k)}>{t.label}</Link>
          ))}
          <span
            aria-hidden
            className={`liquid-tab-on pointer-events-none absolute inset-y-0 rounded-full ${box?.anim ? "transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]" : ""}`}
            style={{ left: box?.left ?? 0, width: box?.width ?? 0, opacity: box ? 1 : 0 }}
          />
        </nav>
      </div>
    </div>
  );
}
