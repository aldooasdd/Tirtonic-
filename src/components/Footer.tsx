import Link from "next/link";
import Image from "next/image";
import { unstable_cache } from "next/cache";
import { prisma } from "@/lib/prisma";
import Reveal from "./Reveal";

const IC = "h-8 w-8";
const ICONS: Record<string, React.ReactNode> = {
  smile: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className={IC}>
      <circle cx="12" cy="12" r="10" />
      <path d="M8 14s1.5 2 4 2 4-2 4-2" />
      <line x1="9" y1="9" x2="9.01" y2="9" />
      <line x1="15" y1="9" x2="15.01" y2="9" />
    </svg>
  ),
  return: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className={IC}>
      <polyline points="1 4 1 10 7 10" />
      <path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10" />
    </svg>
  ),
  globe: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className={IC}>
      <circle cx="12" cy="12" r="10" />
      <line x1="2" y1="12" x2="22" y2="12" />
      <path d="M12 2a15.3 15.3 0 0 1 0 20 15.3 15.3 0 0 1 0-20z" />
    </svg>
  ),
  award: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className={IC}>
      <circle cx="12" cy="8" r="7" />
      <polyline points="8.21 13.89 7 23 12 20 17 23 15.79 13.88" />
    </svg>
  ),
  bag: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className={IC}>
      <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" />
      <line x1="3" y1="6" x2="21" y2="6" />
      <path d="M16 10a4 4 0 0 1-8 0" />
    </svg>
  ),
};

const BENEFITS = [
  { icon: "smile", title: "Garansi Puas", desc: "Kami garansi Anda puas dengan setiap produk berkualitas kami." },
  { icon: "return", title: "7 Hari Pengembalian", desc: "Belanja dengan tenang di berbagai cabang kami." },
  { icon: "globe", title: "Gratis Ongkir Min. Rp500rb", desc: "Pengiriman aman dan cepat ke seluruh Indonesia." },
  { icon: "award", title: "100% Authentic", desc: "Seluruh produk dijamin asli (authentic) dengan garansi uang kembali." },
];

export function Benefits() {
  return (
    <section className="bg-gray-50">
      <div className="mx-auto grid max-w-site gap-8 px-4 py-5 sm:grid-cols-2 lg:grid-cols-4">
        {BENEFITS.map((b, idx) => (
          <Reveal key={b.title} delay={idx * 90} className="flex flex-col items-center text-center">
            <div className="mb-3 text-[#2b3a42]">{ICONS[b.icon]}</div>
            <div className="mb-1 font-semibold text-[#2b3a42]">{b.title}</div>
            <p className="text-sm text-gray-500">{b.desc}</p>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

// Cabang dari tabel Store (dashboard) → cabang baru otomatis ikut. Cache 1 jam.
const cabang = unstable_cache(
  async () => prisma.store.findMany({ where: { maps: { not: null } } /* "Visit Us" = kartu judul carousel beranda, bukan cabang */, orderBy: [{ urutan: "asc" }, { nama: "asc" }], select: { nama: true, alamat: true, jam: true, maps: true } }).catch(() => []),
  ["footer-cabang"],
  { revalidate: 3600 }
);

const WA_CS = "https://wa.me/6285111455113";
/** "Jl. Sedan Asri No.84, Waras, Sariharjo, …" → "Jl. Sedan Asri No.84" */
const alamatPendek = (a: string) => a.split(",")[0].trim();
const KOLOM: { judul: string; link: { t: string; h: string }[] }[] = [
  {
    judul: "Belanja",
    link: [
      { t: "Raket Tenis", h: "/shop/raket" },
      { t: "Senar", h: "/shop/senar" },
      { t: "Sepatu", h: "/shop/sepatu" },
      { t: "Apparel", h: "/shop/apparel" },
      { t: "Tas & Grip", h: "/shop/tas" },
      { t: "Best Deal", h: "/shop?deal=1" },
      { t: "Pre-Order", h: "/preorder" },
    ],
  },
  {
    judul: "Layanan",
    link: [
      { t: "String Finder", h: "/string-finder" },
      { t: "Bandingkan Raket", h: "/bandingkan" },
      { t: "Kuis Match", h: "/match" },
      { t: "Cek Pesanan", h: "/pesanan-saya" },
      { t: "Komunitas & Demo", h: "/komunitas" },
      { t: "Leaderboard", h: "/leaderboard" },
    ],
  },
  {
    judul: "Tirtonic",
    link: [
      { t: "Kontak", h: "/contact" },
      { t: "Artikel", h: "/articles" },
      { t: "Career", h: "/career" },
      { t: "Sponsorship", h: "/sponsorship" },
      { t: "Syarat & Ketentuan", h: "/syarat-ketentuan" },
      { t: "Kebijakan Pengembalian", h: "/kebijakan-pengembalian" },
    ],
  },
];

// satu set ikon garis (18px, stroke 1.5), warna ikut teks muted
const SOSIAL: { label: string; href: string; ikon: React.ReactNode }[] = [
  { label: "Instagram", href: "https://www.instagram.com/tirtonic.id", ikon: <><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><path d="M17.5 6.5h.01" /></> },
  { label: "TikTok", href: "https://www.tiktok.com/@tirtonic", ikon: <path d="M9 12a4 4 0 1 0 4 4V3c.5 2.6 2.4 4.5 5 5" /> },
  { label: "WhatsApp", href: WA_CS, ikon: <><path d="M3.5 20.5l1.3-4A8.5 8.5 0 1 1 8 19.4z" /><path d="M9 9.5c0 3 2.5 5.5 5.5 5.5l1-1.5-2-1-1 1c-1-.5-2-1.5-2.5-2.5l1-1-1-2z" /></> },
];


const judulKolom = "mb-3 text-sm font-medium text-gray-900";

export default async function Footer({ benefits = false }: { benefits?: boolean }) {
  const toko = await cabang();
  return (
    <footer className="relative z-10 mt-8 w-full overflow-hidden">
      {benefits && <Benefits />}
      <div className="relative p-4 pb-28 sm:p-6">{/* jarak kartu sama di 4 sisi; HP pb-28 = ruang bar Quick Access */}
        {/* glow latar (referensi FooterGlow, warna Tirtonic) */}
        <div className="pointer-events-none absolute inset-0 select-none" aria-hidden>
          <div className="absolute -bottom-24 -right-16 h-80 w-[36rem] max-w-full rounded-full bg-lime-200/50 blur-3xl" />
        </div>

        <div className="footer-glass relative rounded-2xl px-6 py-8 sm:px-10">
          <div className="grid gap-10 lg:grid-cols-[1.1fr_2fr]">
            {/* brand + kontak */}
            <div className="flex flex-col items-start text-left">
              <Link href="/" aria-label="Tirtonic">
                <Image src="/logo-wordmark.png" alt="Tirtonic" width={180} height={36} className="h-9 w-auto" />
              </Link>
              <ul className="mt-6 space-y-4 text-left">
                {toko.map((c) => (
                  <li key={c.nama}>
                    <a href={c.maps!} target="_blank" rel="noreferrer" className="group flex items-start gap-3">
                      <span className="glass-tile grid h-10 w-10 shrink-0 place-items-center rounded-xl text-gray-500 transition-colors group-hover:text-primary">
                        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                          <path d="M3 9l1.6-4.5h14.8L21 9" />
                          <path d="M3 9a2.25 2.25 0 0 0 4.5 0 2.25 2.25 0 0 0 4.5 0 2.25 2.25 0 0 0 4.5 0 2.25 2.25 0 0 0 4.5 0" />
                          <path d="M4.5 11.2V20h15v-8.8" />
                          <path d="M9.5 20v-4.5h5V20" />
                        </svg>
                      </span>
                      <span className="min-w-0">
                        <span className="block text-sm font-medium text-gray-900 transition-colors group-hover:text-primary">{c.nama.replace(/\s+-\s+/, " · ")}</span>
                        <span className="block text-xs text-gray-500">{alamatPendek(c.alamat)}</span>
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
              <ul className="mt-6 flex gap-4">
                {SOSIAL.map((s) => (
                  <li key={s.label}>
                    <a href={s.href} target="_blank" rel="noreferrer" aria-label={s.label} className="text-gray-500 transition-colors hover:text-gray-900">
                      <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden>{s.ikon}</svg>
                    </a>
                  </li>
                ))}
              </ul>
            </div>

            {/* menu + cabang */}
            <nav className="grid grid-cols-1 gap-8 text-left sm:grid-cols-3">
              {KOLOM.map((k) => (
                <div key={k.judul} className={k.judul === "Tirtonic" ? "" : "hidden sm:block"} /* HP: cuma kolom Tirtonic */>
                  <div className={judulKolom}>{k.judul}</div>
                  <ul className="space-y-2 text-sm">
                    {k.link.map((l) => (
                      <li key={l.h}><Link href={l.h} className="text-gray-600 transition-colors hover:text-gray-900">{l.t}</Link></li>
                    ))}
                  </ul>
                </div>
              ))}
            </nav>
          </div>

          {/* bawah: logo pembayaran kiri, copyright kanan */}
          <div className="mt-8 flex flex-col items-start gap-3 border-t border-gray-900/[0.08] pt-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2.5 text-sm text-gray-600">
              <svg viewBox="0 0 24 24" className="h-[18px] w-[18px] text-gray-500" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M12 3l7 3v5c0 4.5-3 8.5-7 10-4-1.5-7-5.5-7-10V6z" />
                <rect x="9" y="11" width="6" height="5" rx="1" />
                <path d="M10.5 11V9.5a1.5 1.5 0 0 1 3 0V11" />
              </svg>
              3D Secure Authentication
            </div>
            <p className="text-xs text-gray-500 sm:text-right">© 2026 PT Tirtonic Global Indonesia</p>
          </div>
        </div>

      </div>
    </footer>
  );
}
