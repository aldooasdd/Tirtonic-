"use client";

import { useEffect, useState } from "react";

// Slide foto banner hero PO (crossfade otomatis).
// - desktop: tinggi FLEKSIBEL ikut rasio foto pertama (banner landscape dari admin).
// - mobile (cover): rasio hero tetap + object-cover, biar foto produk potret tampil rapi.
// - fit: foto produk (belum ada banner) → bingkai landscape, foto utuh di atas latar foto yang sama diburamkan.
function Slides({ imgs, alt, className, cover, fit }: { imgs: string[]; alt: string; className: string; cover?: boolean; fit?: boolean }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (imgs.length <= 1) return;
    const t = setInterval(() => setI((p) => (p + 1) % imgs.length), 4000);
    return () => clearInterval(t);
  }, [imgs.length]);
  if (imgs.length === 0) return null;
  return (
    <div className={`relative ${className}`}>
      {fit && imgs.map((src, idx) => (
        <div key={src + idx} className={`absolute inset-0 overflow-hidden transition-opacity duration-700 ${idx === i ? "opacity-100" : "opacity-0"}`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img aria-hidden src={src} alt="" className="absolute inset-0 h-full w-full scale-110 object-cover blur-2xl" />
          <div className="relative flex h-full items-center justify-center p-6">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img loading={idx === 0 ? "eager" : "lazy"} decoding="async" src={src} alt={alt} className="max-h-full max-w-full rounded-2xl object-contain shadow-lg" />
          </div>
        </div>
      ))}
      {!fit && imgs.map((src, idx) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={src + idx}
          loading={idx === 0 ? "eager" : "lazy"}
          decoding="async"
          src={src}
          alt={alt}
          className={
            (cover
              ? "absolute inset-0 h-full w-full object-cover object-center"
              : idx === 0
                ? "block h-auto w-full" // penentu tinggi (rasio asli)
                : "absolute inset-0 h-full w-full object-cover") +
            ` transition-opacity duration-700 ${idx === i ? "opacity-100" : "opacity-0"}`
          }
        />
      ))}
    </div>
  );
}

export default function PreorderHeroSlides({ desktop, mobile, alt, fit }: { desktop: string[]; mobile: string[]; alt: string; fit?: boolean }) {
  return (
    <>
      <Slides imgs={mobile} alt={alt} className={fit ? "aspect-square sm:hidden" : "aspect-[4/5] sm:hidden"} cover={!fit} fit={fit} />
      <Slides imgs={desktop} alt={alt} className={fit ? "hidden aspect-[21/9] sm:block" : "hidden sm:block"} fit={fit} />
    </>
  );
}
