"use client";

import type { InputHTMLAttributes } from "react";

/** Input file gambar yang dikompres di browser (WebP, sisi terpanjang ≤ maks) sebelum dikirim:
 *  server action dibatasi 4,5 MB (Vercel), PNG banner dari aplikasi desain sering lebih besar. */
export default function FileKompres({ maks = 2400, ...rest }: InputHTMLAttributes<HTMLInputElement> & { maks?: number }) {
  return (
    <input
      {...rest}
      type="file"
      accept="image/*"
      onChange={async (e) => {
        const el = e.currentTarget;
        const f = el.files?.[0];
        if (!f || f.size < 1_000_000 || f.type === "image/gif") return;
        try {
          const img = await createImageBitmap(f);
          const k = Math.min(1, maks / Math.max(img.width, img.height));
          const c = document.createElement("canvas");
          c.width = Math.round(img.width * k);
          c.height = Math.round(img.height * k);
          const ctx = c.getContext("2d")!;
          ctx.imageSmoothingQuality = "high";
          ctx.drawImage(img, 0, 0, c.width, c.height);
          img.close();
          const blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/webp", 0.9));
          if (!blob || blob.size >= f.size) return;
          const dt = new DataTransfer();
          dt.items.add(new File([blob], f.name.replace(/\.\w+$/, "") + (blob.type === "image/webp" ? ".webp" : ".png"), { type: blob.type }));
          el.files = dt.files;
        } catch {
          // gagal kompres → kirim file asli
        }
      }}
    />
  );
}
