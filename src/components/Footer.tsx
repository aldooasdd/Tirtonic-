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

const SOSIAL = [
  { label: "Instagram", href: "https://www.instagram.com/tirtonic.id", d: "M12 2.2c3.2 0 3.6 0 4.8.1 3.3.1 4.8 1.7 4.9 4.9.1 1.3.1 1.6.1 4.8s0 3.6-.1 4.8c-.1 3.2-1.7 4.8-4.9 4.9-1.3.1-1.6.1-4.8.1s-3.6 0-4.8-.1c-3.3-.1-4.8-1.7-4.9-4.9C2.2 15.6 2.2 15.2 2.2 12s0-3.6.1-4.8C2.4 3.9 3.9 2.4 7.2 2.3 8.4 2.2 8.8 2.2 12 2.2zm0 4.9a4.9 4.9 0 1 0 0 9.8 4.9 4.9 0 0 0 0-9.8zm0 8.1a3.2 3.2 0 1 1 0-6.4 3.2 3.2 0 0 1 0 6.4zm5.1-9.4a1.2 1.2 0 1 0 0 2.3 1.2 1.2 0 0 0 0-2.3z" },
  { label: "TikTok", href: "https://www.tiktok.com/@tirtonic", d: "M19.6 6.7a4.8 4.8 0 0 1-3.8-4.2V2h-3.4v13.7a2.9 2.9 0 1 1-2-2.8V9.4a6.3 6.3 0 1 0 5.4 6.3V8.8a8.2 8.2 0 0 0 4.8 1.5V6.9l-1-.2z" },
  { label: "WhatsApp", href: WA_CS, d: "M17.5 14.4c-.3-.1-1.8-.9-2-1-.3-.1-.5-.1-.7.1-.2.3-.8 1-.9 1.2-.2.2-.3.2-.6.1-.3-.1-1.3-.5-2.4-1.5-.9-.8-1.5-1.8-1.7-2.1-.2-.3 0-.5.1-.6l.4-.5c.2-.2.2-.3.3-.5.1-.2 0-.4 0-.5l-.9-2.2c-.2-.6-.5-.5-.7-.5h-.6c-.2 0-.5.1-.8.4-.3.3-1 1-1 2.5s1.1 2.9 1.2 3.1c.1.2 2.1 3.2 5.1 4.5 2.5 1 3 .8 3.5.7.6-.1 1.8-.7 2-1.4.2-.7.2-1.3.2-1.4-.1-.1-.3-.2-.6-.4zM12 21.8a9.8 9.8 0 0 1-5-1.4l-.4-.2-3.7 1 1-3.6-.2-.4A9.8 9.8 0 1 1 12 21.8zM12 .2A11.8 11.8 0 0 0 1.8 17.8L.1 24l6.4-1.7A11.8 11.8 0 1 0 12 .2z" },
];

const MARKETPLACE = [
  { t: "Shopee", h: "https://shopee.co.id/tirtonic" },
  { t: "Tokopedia", h: "https://www.tokopedia.com/tirtonic" },
  { t: "TikTok Shop", h: "https://www.tiktok.com/@tirtonic" },
];

const chip = "rounded-full border border-primary/15 bg-white/60 px-2.5 py-1 text-[11px] font-medium text-gray-600";
const judulKolom = "mb-3 text-xs font-semibold uppercase tracking-widest text-primary";

export default async function Footer({ benefits = false }: { benefits?: boolean }) {
  const toko = await cabang();
  return (
    <footer className="relative z-10 mt-8 w-full overflow-hidden">
      {benefits && <Benefits />}
      <div className="relative px-4 pb-28 pt-16 sm:pb-8">{/* pb-28 HP: ruang bar Quick Access */}
        {/* glow latar (referensi FooterGlow, warna Tirtonic) */}
        <div className="pointer-events-none absolute inset-0 select-none" aria-hidden>
          <div className="absolute -top-32 left-1/4 h-72 w-72 rounded-full bg-primary/20 blur-3xl" />
          <div className="absolute -bottom-24 right-1/4 h-80 w-80 rounded-full bg-lime-300/30 blur-3xl" />
        </div>

        <div className="footer-glass relative mx-auto max-w-6xl rounded-2xl px-6 py-10 sm:px-10">
          <div className="grid gap-10 lg:grid-cols-[1.1fr_2fr]">
            {/* brand + kontak */}
            <div className="flex flex-col items-center text-center lg:items-start lg:text-left">
              <Link href="/" aria-label="Tirtonic">
                <Image src="/logo-wordmark.png" alt="Tirtonic" width={180} height={36} className="h-9 w-auto" />
              </Link>
              <ul className="mt-6 space-y-4 text-left">
                {toko.map((c) => (
                  <li key={c.nama}>
                    <a href={c.maps!} target="_blank" rel="noreferrer" className="group flex items-start gap-3">
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary transition group-hover:bg-primary group-hover:text-white">
                        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                          <path d="M3 9l1.6-4.5h14.8L21 9" />
                          <path d="M3 9a2.25 2.25 0 0 0 4.5 0 2.25 2.25 0 0 0 4.5 0 2.25 2.25 0 0 0 4.5 0 2.25 2.25 0 0 0 4.5 0" />
                          <path d="M4.5 11.2V20h15v-8.8" />
                          <path d="M9.5 20v-4.5h5V20" />
                        </svg>
                      </span>
                      <span className="min-w-0">
                        <span className="block text-sm font-bold uppercase tracking-wide text-gray-900 group-hover:text-primary">{c.nama}</span>
                        <span className="block text-xs text-gray-500">{alamatPendek(c.alamat)}</span>
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
              <ul className="mt-5 flex gap-4">
                {SOSIAL.map((s) => (
                  <li key={s.label}>
                    <a href={s.href} target="_blank" rel="noreferrer" aria-label={s.label} className="text-primary transition hover:text-primaryDark">
                      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden><path d={s.d} /></svg>
                    </a>
                  </li>
                ))}
              </ul>
            </div>

            {/* menu + cabang */}
            <nav className="grid grid-cols-2 gap-8 text-center sm:grid-cols-3 sm:text-left">
              {KOLOM.map((k) => (
                <div key={k.judul}>
                  <div className={judulKolom}>{k.judul}</div>
                  <ul className="space-y-2 text-sm">
                    {k.link.map((l) => (
                      <li key={l.h}><Link href={l.h} className="text-gray-600 transition hover:text-primary">{l.t}</Link></li>
                    ))}
                  </ul>
                </div>
              ))}
            </nav>
          </div>

          {/* penanda kepercayaan */}
          <div className="mt-10 grid gap-5 border-t border-primary/10 pt-6 text-center sm:grid-cols-3 sm:text-left">
            <div>
              <div className="mb-2 text-[11px] font-semibold uppercase tracking-widest text-gray-400">Pembayaran</div>
              <div className="flex flex-wrap justify-center gap-1.5 sm:justify-start">{["QRIS", "Virtual Account", "E-Wallet"].map((t) => <span key={t} className={chip}>{t}</span>)}</div>
            </div>
            <div>
              <div className="mb-2 text-[11px] font-semibold uppercase tracking-widest text-gray-400">Pengiriman</div>
              <div className="flex flex-wrap justify-center gap-1.5 sm:justify-start">{["JNE", "J&T", "Lion Parcel", "Gratis ongkir min. Rp500rb"].map((t) => <span key={t} className={chip}>{t}</span>)}</div>
            </div>
            <div>
              <div className="mb-2 text-[11px] font-semibold uppercase tracking-widest text-gray-400">Toko Resmi</div>
              <div className="flex flex-wrap justify-center gap-1.5 sm:justify-start">
                {MARKETPLACE.map((m) => <a key={m.t} href={m.h} target="_blank" rel="noreferrer" className={`${chip} transition hover:border-primary/40 hover:text-primary`}>{m.t}</a>)}
                <span className={`${chip} border-primary/30 text-primary`}>100% Authentic</span>
              </div>
            </div>
          </div>
        </div>

        {/* legal + pengaduan konsumen */}
        <div className="relative mx-auto mt-6 max-w-6xl space-y-1 text-center text-xs text-gray-500">
          <p>© 2026 PT Tirtonic Global Indonesia. All rights reserved.</p>
          <p>
            Layanan pengaduan konsumen: Customer Care Tirtonic{" "}
            <a href={WA_CS} target="_blank" rel="noreferrer" className="text-primary hover:underline">0851-1145-5113</a>
            {" · "}Direktorat Jenderal Perlindungan Konsumen dan Tertib Niaga, Kementerian Perdagangan RI, WhatsApp{" "}
            <a href="https://wa.me/6285311111010" target="_blank" rel="noreferrer" className="text-primary hover:underline">0853-1111-1010</a>
          </p>
        </div>
      </div>
    </footer>
  );
}
