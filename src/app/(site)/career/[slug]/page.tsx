import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CABANG, DURASI_MENIT } from "@/lib/karier-info";
import { lowonganBySlug } from "@/lib/lowongan";
import { Ikon, KOPER, PIN, JAM, Kuota, tglBatas } from "../meta";
import { penuh } from "@/lib/kuota";
import Bagikan from "../Bagikan";

// Alamat cabang = salinan dari SeoBlock (sumber yang sama di situs).
const ALAMAT: Record<string, string> = {
  Jogja: "Jl. Sedan Asri No.84, Sariharjo, Ngaglik, Sleman",
  Solo: "Jl. Samratulangi No.20, Kerten, Laweyan, Surakarta",
  Semarang: "Jl. Pekunden Dalam No.19C, Pekunden, Semarang Tengah",
};

export const revalidate = 300; // + revalidatePath saat HR simpan lowongan

export async function generateMetadata({ params }: { params: { slug: string } }): Promise<Metadata> {
  const p = await lowonganBySlug(params.slug);
  return p ? { title: `${p.judul} — Career Tirtonic`, description: p.intro } : {};
}

const Bagian = ({ judul, children }: { judul: string; children: React.ReactNode }) => (
  <section>
    <h2 className="text-xl font-[650] text-neutral-950">{judul}</h2>
    <div className="mt-4 text-[15px] leading-relaxed text-neutral-700">{children}</div>
  </section>
);
const Daftar = ({ isi }: { isi: string[] }) => <ul className="list-disc space-y-2 pl-5 marker:text-neutral-400">{isi.map((x) => <li key={x}>{x}</li>)}</ul>;

const Lamar = ({ slug, tutup }: { slug: string; tutup?: boolean }) =>
  tutup ? (
    <span className="inline-flex justify-center rounded-full bg-neutral-100 px-8 py-3 text-sm font-[600] text-neutral-400">Kuota penuh</span>
  ) : (
  <Link href={`/career/lamar/${slug}`} className="inline-flex justify-center rounded-full bg-neutral-950 px-8 py-3 text-sm font-[600] text-white transition-[background-color,transform] duration-150 hover:bg-neutral-800 active:scale-[0.97]">
    Lamar
  </Link>
);

export default async function DetailLowongan({ params }: { params: { slug: string } }) {
  const p = await lowonganBySlug(params.slug);
  if (!p) notFound();

  return (
    <div className="min-h-screen bg-white px-4 pb-24 pt-10">
      <div className="mx-auto max-w-6xl">
        <Link href="/career#lowongan" className="inline-flex items-center gap-1 text-sm text-neutral-500 hover:text-neutral-900">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m15 18-6-6 6-6" /></svg>
          Career
        </Link>

        <div className="mt-6 grid gap-10 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="min-w-0">
            <header className="flex flex-col gap-5 sm:flex-row sm:gap-6">
              <div className="flex size-[88px] shrink-0 items-center justify-center rounded-2xl border border-black/[0.08] bg-white p-3">
                <Image src="/logo-wordmark.png" alt="Tirtonic" width={110} height={28} className="h-auto w-full" />
              </div>
              <div className="min-w-0">
                <h1 className="text-3xl font-[700] tracking-tight text-neutral-950 sm:text-4xl">{p.judul}</h1>
                <p className="mt-1 text-lg font-[500] text-lime-700">Tirtonic Tennis Store</p>
                <ul className="mt-5 flex flex-wrap gap-x-6 gap-y-2.5 text-sm text-neutral-600">
                  <li className="flex items-center gap-2.5">
                    <Ikon d={KOPER} />
                    <span>{p.divisi}</span>
                    <span className="size-1.5 rounded-full bg-neutral-300" aria-hidden />
                    <span>{p.tipe}</span>
                  </li>
                  <li className="flex items-center gap-2.5"><Ikon d={PIN} />{p.cabang.join(", ")}</li>
                  <li className="flex items-center gap-2.5"><Ikon d={JAM} />Batas lamar: {tglBatas(p.batas)}</li>
                  <li className="flex w-full"><Kuota kuota={p.kuota} pelamar={p.pelamar} /></li>
                </ul>
                <div className="mt-6 flex flex-wrap items-center gap-3">
                  <Lamar slug={p.slug} tutup={penuh(p)} />
                  <Bagikan slug={p.slug} judul={p.judul} label />
                </div>
              </div>
            </header>

            <hr className="my-10 border-black/[0.08]" />

            <div className="space-y-10">
              <Bagian judul="Deskripsi Pekerjaan">
                <p className="mb-4">{p.intro}</p>
                <Daftar isi={p.tugas} />
              </Bagian>
              <Bagian judul="Persyaratan"><Daftar isi={p.syarat} /></Bagian>
              {p.plus.length > 0 && <Bagian judul="Nilai Tambah"><Daftar isi={p.plus} /></Bagian>}

              <div className="flex flex-col gap-4 rounded-3xl bg-neutral-50 p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8">
                <div>
                  <p className="text-lg font-[650] text-neutral-950">Siap bergabung?</p>
                  <p className="mt-1 text-sm text-neutral-600">Setelah isi formulir, langsung assessment online ±{DURASI_MENIT} menit.</p>
                </div>
                <Lamar slug={p.slug} tutup={penuh(p)} />
              </div>
            </div>
          </div>

          <aside className="lg:sticky lg:top-24 lg:self-start">
            <div className="rounded-3xl border border-black/[0.08] p-6 sm:p-8">
              <h2 className="text-lg font-[650] text-neutral-950">Tentang Perusahaan</h2>
              <hr className="my-5 border-black/[0.08]" />
              <dl className="space-y-5 text-sm leading-relaxed">
                <div>
                  <dt className="font-[600] text-neutral-950">Tirtonic Tennis Store</dt>
                  <dd className="mt-1.5 text-neutral-600">Toko perlengkapan tenis (raket, senar, sepatu, apparel) dengan layanan stringing. Cabang di Jogja, Solo, dan Semarang, belanja online di tirtonic.com.</dd>
                </div>
                <div>
                  <dt className="font-[600] text-neutral-950">Cabang</dt>
                  <dd className="mt-1.5 space-y-2 text-neutral-600">
                    {CABANG.map((c) => <p key={c}><span className="font-[500] text-neutral-800">{c}</span>{ALAMAT[c] ? ` — ${ALAMAT[c]}` : ""}</p>)}
                  </dd>
                </div>
                <div>
                  <dt className="font-[600] text-neutral-950">Industri</dt>
                  <dd className="mt-1.5 text-neutral-600">Retail perlengkapan olahraga tenis</dd>
                </div>
                <div>
                  <dt className="font-[600] text-neutral-950">Website</dt>
                  <dd className="mt-1.5"><a href="https://www.tirtonic.com" className="text-lime-700 underline-offset-2 hover:underline">tirtonic.com</a></dd>
                </div>
              </dl>
              <hr className="my-5 border-black/[0.08]" />
              <Link href="/career#lowongan" className="block text-center text-sm font-[600] text-neutral-950 hover:text-lime-700">Lihat semua lowongan →</Link>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
