"use client";

import type { InputHTMLAttributes } from "react";

/** Kompres foto di browser: sisi terpanjang ≤ maks, WebP (Safari: JPEG). File kecil/GIF/gagal → file asli. */
export async function kompresGambar(f: File, maks = 2400): Promise<File> {
  if (f.size < 1_000_000 || f.type === "image/gif") return f;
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
    const toBlob = (t: string, q: number) => new Promise<Blob | null>((r) => c.toBlob(r, t, q));
    let blob = await toBlob("image/webp", 0.9);
    // Safari tak bisa encode WebP → toBlob diam-diam kasih PNG (lebih besar dari foto asli) → pakai JPEG.
    if (blob && blob.type !== "image/webp") blob = await toBlob("image/jpeg", 0.85);
    if (!blob || blob.size >= f.size) return f;
    return new File([blob], f.name.replace(/\.\w+$/, "") + (blob.type === "image/webp" ? ".webp" : ".jpg"), { type: blob.type });
  } catch {
    return f; // gagal kompres → kirim file asli
  }
}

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
        const k = await kompresGambar(f, maks);
        if (k !== f) {
          const dt = new DataTransfer();
          dt.items.add(k);
          el.files = dt.files;
        }
        if ((el.files?.[0]?.size ?? 0) > 4_300_000) {
          alert("Gambar terlalu besar (maks ~4 MB). Kecilkan dulu atau pilih gambar lain.");
          el.value = "";
        }
      }}
    />
  );
}
