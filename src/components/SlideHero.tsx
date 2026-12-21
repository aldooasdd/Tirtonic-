"use client";

import { Children, useEffect, useRef, useState, type ReactNode } from "react";

// Slider horizontal untuk beberapa hero (mis. beberapa produk pre-order di landing): geser/swipe (scroll-snap),
// titik di bawah, pindah otomatis tiap 6 dtk — berhenti saat disentuh/di-hover. 1 item → tampil biasa.
export default function SlideHero({ children, label }: { children: ReactNode; label: string }) {
  const items = Children.toArray(children);
  const ref = useRef<HTMLDivElement>(null);
  const [aktif, setAktif] = useState(0);
  const jeda = useRef(false);

  const ke = (i: number) => {
    const el = ref.current;
    if (el) el.scrollTo({ left: i * el.clientWidth, behavior: "smooth" });
  };

  useEffect(() => {
    if (items.length <= 1) return;
    const t = setInterval(() => { if (!jeda.current) ke((aktif + 1) % items.length); }, 6000);
    return () => clearInterval(t);
  }, [aktif, items.length]);

  if (items.length <= 1) return <>{items}</>;
  return (
    <div
      aria-roledescription="carousel"
      aria-label={label}
      onMouseEnter={() => { jeda.current = true; }}
      onMouseLeave={() => { jeda.current = false; }}
      onTouchStart={() => { jeda.current = true; }}
      onTouchEnd={() => { jeda.current = false; }}
    >
      <div
        ref={ref}
        onScroll={(e) => { const el = e.currentTarget; setAktif(Math.round(el.scrollLeft / el.clientWidth)); }}
        className="flex snap-x snap-mandatory items-start overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {items.map((c, i) => (
          <div key={i} className="w-full shrink-0 snap-center" aria-hidden={i !== aktif}>{c}</div>
        ))}
      </div>
      <div className="mt-3 flex justify-center gap-2">
        {items.map((_, i) => (
          <button key={i} type="button" onClick={() => ke(i)} aria-label={`Slide ${i + 1}`} className={`h-1.5 rounded-full transition-[width,background-color] ${i === aktif ? "w-6 bg-gray-800" : "w-1.5 bg-gray-300"}`} />
        ))}
      </div>
    </div>
  );
}
