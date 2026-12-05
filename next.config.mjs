/** @type {import('next').NextConfig} */
const nextConfig = {
  // /karier lama → /career
  async redirects() {
    return [{ source: "/karier/:path*", destination: "/career/:path*", permanent: true }, { source: "/karier", destination: "/career", permanent: true }];
  },
  // CV + portofolio pelamar /career (PDF ≤2 MB masing-masing) lewat server action; default limit 1 MB, Vercel maks 4,5 MB.
  experimental: { serverActions: { bodySizeLimit: "4.5mb" } },
  images: {
    // ponytail: Vercel Image Optimization kena limit kuota (HTTP 402 OPTIMIZED_IMAGE_
    // REQUEST_PAYMENT_REQUIRED) → gambar baru gagal render. Lewati optimizer, muat
    // langsung dari Supabase (file-nya publik & 200 OK). Hidupkan lagi (hapus unoptimized)
    // kalau sudah upgrade plan Vercel / kuota optimization-nya cukup.
    unoptimized: true,
    remotePatterns: [{ protocol: "https", hostname: "*.supabase.co" }],
  },
};

export default nextConfig;
