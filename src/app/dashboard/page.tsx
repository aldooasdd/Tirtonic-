import Link from "next/link";
import SubmitButton from "@/components/SubmitButton";
import { redirect } from "next/navigation";
import { isAuthed, currentRole, can } from "@/lib/auth";
import { prisma, safeQuery } from "@/lib/prisma";
import { rupiah } from "@/lib/format";
import { createProduct, createHeroSlide, deleteHeroSlide, createStore, deleteStore, createPopularBrand, deletePopularBrand, createArticle, createCoupon, deleteCoupon, toggleCoupon, createPreorderProduct, deletePreorderProduct, togglePreorderProduct } from "./actions";
import ProductForm from "@/components/ProductForm";
import ProductList from "@/components/ProductList";
import CouponManager from "@/components/CouponManager";
import PreorderVariantInput from "@/components/PreorderVariantInput";
import ArticleForm from "@/components/ArticleForm";
import ArticleRowActions from "@/components/ArticleRowActions";
import SponsorshipDeleteButton from "@/components/SponsorshipDeleteButton";
import { PageHeader, StatCard, Icon, card, btnPrimary } from "@/components/dashboard/ui";
import TopViewedChart from "@/components/dashboard/TopViewedChart";
import FileKompres from "@/components/FileKompres";

export const dynamic = "force-dynamic";
// Tokopedia import via the residential proxy can take longer than the default limit.
export const maxDuration = 60;
export const metadata = { title: "Dashboard Admin — Tirtonic" };

export default async function AdminDashboard() {
  if (!isAuthed()) redirect("/dashboard/login");
  const role = currentRole();
  const hasPanel = (["produk", "kupon", "artikel", "hero", "store", "brand", "sponsor"] as const).some((x) => can(x));

  // Role tanpa panel di halaman ini (mis. Stringer) → langsung ke halaman kerjanya.
  const NAV_ROUTE: Record<string, string> = { stringing: "/dashboard/stringing", pesanan: "/dashboard/orders", trafik: "/dashboard/trafik" };
  if (!hasPanel && role && role.sections !== "all") {
    const target = role.sections.map((s) => NAV_ROUTE[s]).find(Boolean);
    if (target) redirect(target);
  }

  const [products, slides, stores, brands, articles, sponsorships, coupons] = await Promise.all([
    safeQuery(() => prisma.product.findMany({ orderBy: { createdAt: "desc" }, include: { variants: { select: { stok: true, warna: true, ukuran: true }, orderBy: { urutan: "asc" } } } }), []),
    safeQuery(() => prisma.heroSlide.findMany({ orderBy: [{ urutan: "asc" }, { createdAt: "asc" }] }), []),
    safeQuery(() => prisma.store.findMany({ orderBy: [{ urutan: "asc" }, { nama: "asc" }] }), []),
    safeQuery(() => prisma.popularBrand.findMany({ orderBy: [{ urutan: "asc" }, { nama: "asc" }] }), []),
    safeQuery(() => prisma.article.findMany({ orderBy: { tanggal: "desc" } }), []),
    safeQuery(() => prisma.sponsorshipSubmission.findMany({ orderBy: { createdAt: "desc" } }), []),
    safeQuery(() => prisma.coupon.findMany({ orderBy: { createdAt: "desc" } }), []),
  ]);
  const poProducts = await safeQuery(() => prisma.preorderProduct.findMany({ orderBy: { createdAt: "desc" } }), []);

  const ready = products.filter((p) => p.status === "READY").length;
  const isHabis = (p: (typeof products)[number]) => p.status === "SOLD" || (p.variants.length ? p.variants.every((v) => v.stok <= 0) : p.stok != null && p.stok <= 0);
  const habisCount = products.filter(isHabis).length;
  const fmtDate = (d: Date) => new Date(d).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });
  const prodName = new Map(products.map((p) => [p.id, p.nama]));

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <PageHeader title={`Halo, ${role?.label ?? "Admin"}`} desc="Kelola katalog, konten, dan promo tirtonic.com — semua di satu tempat.">
        {can("produk") && <a href="#produk-baru" className={btnPrimary}><Icon name="box" /> Tambah Produk</a>}
      </PageHeader>
        {/* stats */}
        {hasPanel ? (
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
            <StatCard icon="box" label="Total Produk" value={products.length} note="di katalog web" />
            <StatCard icon="check" label="Ready" value={ready} tone="green" note="tampil di shop" />
            <StatCard icon="x" label="Stok Habis" value={habisCount} tone="red" note="semua varian 0 / Sold" />
            <StatCard icon="file" label="Artikel" value={articles.length} note={`${slides.length} hero slide`} />
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed bg-white p-8 text-center">
            <p className="font-semibold text-gray-700">Halo, {role?.label}.</p>
            <p className="mt-1 text-sm text-gray-500">Pilih menu di samping untuk mulai kerja.</p>
          </div>
        )}

        {can("trafik") && <TopViewedChart products={products} />}

        {/* add product */}
        {can("produk") && (
        <details id="produk-baru" className={`group scroll-mt-20 overflow-hidden ${card}`}>
          <summary className="flex cursor-pointer items-center justify-between px-5 py-4 text-[15px] font-semibold text-[#0F1F1A]">
            <span className="flex items-center gap-2">Tambah Produk</span>
            <span className="text-xs font-normal text-gray-400 group-open:hidden">klik untuk buka</span>
          </summary>
          <div className="border-t p-5">
            <ProductForm action={createProduct} poList={poProducts.map((x) => ({ id: x.id, nama: x.nama, isActive: x.isActive }))} />
          </div>
        </details>
        )}

        {/* add article */}
        {can("artikel") && (
        <details id="artikel" className={`group scroll-mt-20 overflow-hidden ${card}`}>
          <summary className="flex cursor-pointer items-center justify-between px-5 py-4 text-[15px] font-semibold text-[#0F1F1A]">
            <span className="flex items-center gap-2">Tambah Artikel</span>
            <span className="text-xs font-normal text-gray-400">{articles.length} artikel</span>
          </summary>
          <div className="border-t p-5">
            <ArticleForm action={createArticle} />
          </div>
          <div className="border-t">
            <div className="flex items-center justify-between px-5 py-3">
              <h2 className="font-bold text-gray-900">Daftar Artikel</h2>
              <span className="text-xs text-gray-400">{articles.length} item</span>
            </div>
            {articles.length === 0 ? (
              <p className="px-5 py-12 text-center text-gray-400">Belum ada artikel.</p>
            ) : (
              <ul className="divide-y border-t">
                {articles.map((a) => (
                  <li key={a.id} className="flex items-center gap-3 px-5 py-3">
                    {a.gambar ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img loading="lazy" decoding="async" src={a.gambar} alt="" className="h-11 w-11 shrink-0 rounded-lg border object-cover" />
                    ) : (
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border bg-gray-100 text-[9px] text-gray-300">
                        no img
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium text-gray-900">{a.judul}</div>
                      <div className="text-xs text-gray-400">{fmtDate(a.tanggal)}{a.tag ? ` · ${a.tag}` : ""}</div>
                    </div>
                    <ArticleRowActions id={a.id} />
                  </li>
                ))}
              </ul>
            )}
          </div>
        </details>
        )}

        {/* hero banner */}
        {can("hero") && (

        <details id="hero" className={`group scroll-mt-20 overflow-hidden ${card}`}>
          <summary className="flex cursor-pointer items-center justify-between px-5 py-4 text-[15px] font-semibold text-[#0F1F1A]">
            <span className="flex items-center gap-2">Hero Banner (Home)</span>
            <span className="text-xs font-normal text-gray-400">{slides.filter((s) => !s.posisi.startsWith("tools")).length} banner</span>
          </summary>
          <div className="space-y-4 border-t p-5">
            <form action={createHeroSlide} className="flex flex-wrap items-end gap-3">
              <div>
                <label className="label">Posisi</label>
                <select name="posisi" className="field w-56">
                  <option value="utama">Slider besar (1600×970)</option>
                  <option value="samping">Banner samping (1070×470)</option>
                </select>
              </div>
              <div>
                <label className="label">Gambar * (sesuai ukuran posisi)</label>
                <FileKompres name="gambar" required className="text-sm" />
              </div>
              <div>
                <label className="label">Gambar HP (opsional, slider saja, kotak 1080×1080)</label>
                <FileKompres name="gambarMobile" className="text-sm" />
              </div>
              <div>
                <label className="label">Link (opsional)</label>
                <input name="link" placeholder="/shop" className="field w-40" />
              </div>
              <div>
                <label className="label">Urutan</label>
                <input name="urutan" type="number" defaultValue={0} className="field w-20" />
              </div>
              <SubmitButton className="btn-green">Tambah Slide</SubmitButton>
            </form>

            {slides.filter((s) => !s.posisi.startsWith("tools")).length === 0 ? (
              <p className="text-sm text-gray-400">Belum ada banner. Home memakai banner default.</p>
            ) : (
              <>
              <p className="text-xs text-gray-500">Banner samping yang tampil hanya 2 pertama (urutan terkecil): atas lalu bawah. Gambar HP slider dipakai kalau semua slide punya.</p>
              {(["utama", "samping"] as const).map((pos) => (
              <div key={pos}>
              <p className="mb-2 text-sm font-semibold text-gray-700">{pos === "utama" ? "Slider besar" : "Banner samping"}</p>
              <div className="flex flex-wrap gap-3">
                {slides.filter((s) => s.posisi === pos).map((s) => (
                  <div key={s.id} className="relative">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img loading="lazy" decoding="async" src={s.gambar} alt="" className="h-20 w-36 rounded-lg border object-cover" />
                    {s.gambarMobile && (
                      <span className="absolute bottom-1 left-1 rounded bg-black/60 px-1.5 py-0.5 text-[10px] font-bold text-white">+ mobile</span>
                    )}
                    <form action={deleteHeroSlide.bind(null, s.id)}>
                      <button className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-red-500 text-xs font-bold text-white shadow">×</button>
                    </form>
                  </div>
                ))}
              </div>
              </div>
              ))}
              </>
            )}
          </div>
        </details>
        )}

        {/* exclusive tools (Match & Compare) di bawah Best Deal — terpisah dari hero, simpan di HeroSlide posisi tools-* */}
        {can("hero") && (
        <details id="tools" className={`group scroll-mt-20 overflow-hidden ${card}`}>
          <summary className="flex cursor-pointer items-center justify-between px-5 py-4 text-[15px] font-semibold text-[#0F1F1A]">
            <span className="flex items-center gap-2">Exclusive Tools (Home)</span>
            <span className="text-xs font-normal text-gray-400">{slides.filter((s) => s.posisi.startsWith("tools")).length} / 2 foto</span>
          </summary>
          <div className="space-y-4 border-t p-5">
            <p className="text-xs text-gray-500">Muncul di bawah Best Deal setelah fotonya diupload. Ukuran 1200×600, tanpa tombol (tombol Discover ditambahkan otomatis). Upload ulang = foto lama diganti.</p>
            <div className="grid gap-4 sm:grid-cols-2">
              {([["tools-match", "Match", "/match"], ["tools-compare", "Compare", "/bandingkan"]] as const).map(([pos, nama, href]) => {
                const ada = slides.filter((s) => s.posisi === pos).at(-1);
                return (
                  <div key={pos} className="space-y-2 rounded-xl border p-3">
                    <p className="text-sm font-semibold text-gray-800">{nama} <span className="font-normal text-gray-400">→ {href}</span></p>
                    {ada ? (
                      <div className="relative">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img loading="lazy" decoding="async" src={ada.gambar} alt="" className="aspect-[2/1] w-full rounded-lg border object-cover" />
                        <form action={deleteHeroSlide.bind(null, ada.id)}>
                          <button className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-red-500 text-xs font-bold text-white shadow">×</button>
                        </form>
                      </div>
                    ) : (
                      <div className="flex aspect-[2/1] w-full items-center justify-center rounded-lg border border-dashed text-xs text-gray-400">Belum ada foto (belum tampil)</div>
                    )}
                    <form action={createHeroSlide} className="flex flex-wrap items-end gap-2">
                      <input type="hidden" name="posisi" value={pos} />
                      <input name="gambar" type="file" accept="image/*" required className="text-sm" />
                      <SubmitButton className="btn-green">{ada ? "Ganti" : "Upload"}</SubmitButton>
                    </form>
                  </div>
                );
              })}
            </div>
          </div>
        </details>
        )}

        {/* our store (cabang) */}
        {can("store") && (

        <details id="store" className={`group scroll-mt-20 overflow-hidden ${card}`}>
          <summary className="flex cursor-pointer items-center justify-between px-5 py-4 text-[15px] font-semibold text-[#0F1F1A]">
            <span className="flex items-center gap-2">Our Store (Cabang)</span>
            <span className="text-xs font-normal text-gray-400">{stores.length} store</span>
          </summary>
          <div className="space-y-4 border-t p-5">
            <form action={createStore} className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="label">Nama store * (mis. Yogyakarta)</label>
                <input name="nama" required className="field" placeholder="Yogyakarta" />
              </div>
              <div>
                <label className="label">Alamat *</label>
                <input name="alamat" required className="field" placeholder="Jl. Sedan Asri No.84, Sleman" />
              </div>
              <div>
                <label className="label">Jam buka (opsional)</label>
                <input name="jam" className="field" placeholder="Everyday | 9am-7pm" />
              </div>
              <div>
                <label className="label">Link Google Maps (opsional)</label>
                <input name="maps" className="field" placeholder="https://maps.app.goo.gl/..." />
              </div>
              <div>
                <label className="label">Foto store (kotak 1:1, mis. 1080×1080)</label>
                <input name="gambar" type="file" accept="image/*" className="text-sm" />
              </div>
              <div>
                <label className="label">Urutan</label>
                <input name="urutan" type="number" defaultValue={0} className="field w-24" />
              </div>
              <div className="sm:col-span-2">
                <SubmitButton className="btn-green">Tambah Store</SubmitButton>
              </div>
            </form>

            {stores.length === 0 ? (
              <p className="text-sm text-gray-400">Belum ada store.</p>
            ) : (
              <div className="flex flex-wrap gap-3">
                {stores.map((s) => (
                  <div key={s.id} className="relative w-40 rounded-xl border p-2">
                    {s.foto ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img loading="lazy" decoding="async" src={s.foto} alt="" className="mb-2 h-28 w-full rounded-lg border object-cover" />
                    ) : (
                      <div className="mb-2 flex h-28 w-full items-center justify-center rounded-lg border bg-gray-50 text-xs text-gray-300">Tanpa foto</div>
                    )}
                    <p className="truncate text-sm font-semibold text-gray-900">{s.nama}</p>
                    <p className="line-clamp-2 text-xs text-gray-500">{s.alamat}</p>
                    {s.maps && (
                      <a href={s.maps} target="_blank" rel="noreferrer" className="mt-1 inline-block text-xs font-semibold text-primary hover:underline">
                        Lihat Maps ↗
                      </a>
                    )}
                    <form action={deleteStore.bind(null, s.id)}>
                      <button className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-red-500 text-xs font-bold text-white shadow">×</button>
                    </form>
                  </div>
                ))}
              </div>
            )}
          </div>
        </details>
        )}

        {can("brand") && (

        <details id="brand" className={`group scroll-mt-20 overflow-hidden ${card}`}>
          <summary className="flex cursor-pointer items-center justify-between px-5 py-4 text-[15px] font-semibold text-[#0F1F1A]">
            <span className="flex items-center gap-2">Brand Popular (Home)</span>
            <span className="text-xs font-normal text-gray-400">{brands.length} brand</span>
          </summary>
          <div className="space-y-4 border-t p-5">
            <p className="text-xs text-gray-500">Ukuran foto: <span className="font-semibold">2160×1440 px</span> (rasio 3:2, landscape).</p>
            <form action={createPopularBrand} className="flex flex-wrap items-end gap-3">
              <div>
                <label className="label">Nama brand * (mis. NIKE)</label>
                <input name="nama" required className="field" placeholder="NIKE" />
              </div>
              <div>
                <label className="label">Foto brand * (2160×1440 px, 3:2)</label>
                <input name="gambar" type="file" accept="image/*" required className="text-sm" />
              </div>
              <div>
                <label className="label">Urutan</label>
                <input name="urutan" type="number" defaultValue={0} className="field w-24" />
              </div>
              <SubmitButton className="btn-green">Tambah Brand</SubmitButton>
            </form>

            {brands.length === 0 ? (
              <p className="text-sm text-gray-400">Belum ada brand.</p>
            ) : (
              <div className="flex flex-wrap gap-3">
                {brands.map((b) => (
                  <div key={b.id} className="relative w-40 rounded-xl border p-2">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img loading="lazy" decoding="async" src={b.foto} alt="" className="mb-2 h-28 w-full rounded-lg border object-cover" />
                    <p className="truncate text-sm font-semibold text-gray-900">{b.nama}</p>
                    <a href={`/shop?brand=${encodeURIComponent(b.nama)}`} target="_blank" rel="noreferrer" className="mt-1 inline-block text-xs font-semibold text-primary hover:underline">
                      Lihat di Shop ↗
                    </a>
                    <form action={deletePopularBrand.bind(null, b.id)}>
                      <button className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-red-500 text-xs font-bold text-white shadow">×</button>
                    </form>
                  </div>
                ))}
              </div>
            )}
          </div>
        </details>
        )}

        {/* sponsorship submissions */}
        {can("sponsor") && (

        <details id="sponsor" className={`group scroll-mt-20 overflow-hidden ${card}`}>
          <summary className="flex cursor-pointer items-center justify-between px-5 py-4 text-[15px] font-semibold text-[#0F1F1A]">
            <span className="flex items-center gap-2">Pengajuan Sponsorship</span>
            <span className="text-xs font-normal text-gray-400">{sponsorships.length} pengajuan</span>
          </summary>
          <div className="space-y-3 border-t p-5">
            {sponsorships.length === 0 ? (
              <p className="text-sm text-gray-400">Belum ada pengajuan sponsorship.</p>
            ) : (
              sponsorships.map((s) => (
                <div key={s.id} className="rounded-xl border p-4 text-sm">
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <span className="font-semibold text-gray-900">{s.organisasi}</span>
                    <span className="flex shrink-0 items-center gap-2">
                      <span className="text-xs text-gray-400">{fmtDate(s.createdAt)}</span>
                      <SponsorshipDeleteButton id={s.id} />
                    </span>
                  </div>
                  <p className="text-gray-600">
                    {s.penanggungJawab}
                    {" · "}
                    <a href={`https://wa.me/${s.noWa.replace(/\D/g, "").replace(/^0/, "62")}`} target="_blank" rel="noreferrer" className="text-primary hover:underline">{s.noWa}</a>
                    {" · "}
                    <a href={`mailto:${s.email}`} className="text-primary hover:underline">{s.email}</a>
                  </p>
                  {[s.namaEvent, s.jenisEvent.join(", "), s.tanggalEvent, s.kota].filter(Boolean).length > 0 && (
                    <p className="mt-1 text-gray-600">
                      {[s.namaEvent, s.jenisEvent.join(", "), s.tanggalEvent, s.kota].filter(Boolean).join(" · ")}
                    </p>
                  )}
                  {s.bentuk.length > 0 && (
                    <p className="mt-1 text-gray-500"><span className="text-gray-400">Bentuk:</span> {s.bentuk.join(", ")}</p>
                  )}
                  {s.ringkasan && <p className="mt-1 whitespace-pre-line text-gray-500">{s.ringkasan}</p>}
                  {s.proposalFile && (
                    <a href={s.proposalFile} target="_blank" rel="noreferrer" className="mt-2 inline-block rounded-md border px-3 py-1 text-xs font-semibold text-primary transition hover:border-primary">
                      📎 Lihat Proposal
                    </a>
                  )}
                </div>
              ))
            )}
          </div>
        </details>
        )}

        {/* produk pre-order */}
        {can("pesanan") && (

        <details id="po-produk" className={`group scroll-mt-20 overflow-hidden ${card}`}>
          <summary className="flex cursor-pointer items-center justify-between px-5 py-4 text-[15px] font-semibold text-[#0F1F1A]">
            <span className="flex items-center gap-2">Produk Pre-Order</span>
            <span className="text-xs font-normal text-gray-400">{poProducts.length} produk</span>
          </summary>
          <div className="space-y-5 border-t p-5">
            <form action={createPreorderProduct} className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <input name="nama" required placeholder="Nama produk *" className="field" />
                <input name="harga" type="number" min={1} required placeholder="Harga (Rp) *" className="field" />
              </div>
              <input name="tagline" placeholder="Subjudul landing (mis. Hello, hello.)" className="field" />
              <input name="slogan" placeholder="Slogan di bawah nama produk (hero)" className="field" />
              <input name="kuota" type="number" min={1} placeholder="Total slot PO (mis. 100) — kosong = tanpa batas" className="field" />
              <label className="flex items-center gap-2 text-sm text-gray-700"><input type="checkbox" name="dpMinOn" defaultChecked /> Pakai DP minimal Rp100.000 (hilangkan centang = DP bebas / tanpa minimum)</label>
              <label className="flex items-center gap-2 text-sm text-gray-700"><input type="checkbox" name="showOnLanding" defaultChecked /> Tampilkan di landing page (hilangkan centang = cuma muncul di halaman Pre-Order)</label>
              <div>
                <label className="label">Estimasi tiba</label>
                <input name="estimasi" type="date" className="field" />
              </div>
              <textarea name="deskripsi" rows={3} placeholder="Deskripsi (opsional)" className="field" />
              <div>
                <label className="label">What&apos;s in the Box (satu item per baris)</label>
                <textarea name="isiBox" rows={3} placeholder={"Contoh:\nRaket Tenis\nCover Raket\nKartu Garansi"} className="field" />
              </div>
              <div className="rounded-lg border border-amber-200 bg-amber-50/50 p-4">
                <p className="mb-2 text-sm font-semibold text-gray-900">Benefit kalau bayar LUNAS (satu per baris)</p>
                <textarea name="lunasBenefits" rows={4} placeholder={"Contoh:\nPrioritas pengiriman\nGratis pasang senar\nGratis overgrip & dampener"} className="field" />
                <p className="mt-1.5 text-xs text-gray-400">Tampil di kartu &quot;Bayar Lunas&quot; halaman detail. Kosongkan = pakai benefit default.</p>
              </div>

              <PreorderVariantInput />
              <div>
                <label className="label">Panduan ukuran / size chart (opsional)</label>
                <input name="sizeChart" type="file" accept="image/*" className="text-sm" />
                <p className="mt-1 text-xs text-gray-400">Foto tabel ukuran. Muncul sebagai tombol &quot;Panduan Ukuran&quot; samping pilih ukuran.</p>
              </div>
              <div>
                <label className="label">Foto produk (galeri halaman detail, bisa beberapa)</label>
                <input name="gambar" type="file" accept="image/*" multiple className="text-sm" />
                <p className="mt-1 text-xs text-gray-400">Foto produk biasa (persegi). Tampil di katalog & halaman detail.</p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="label">Foto banner landing — Desktop (bisa beberapa, auto-slide)</label>
                  <input name="bannersDesktop" type="file" accept="image/*" multiple className="text-sm" />
                  <p className="mt-1 text-xs text-gray-400">Ukuran <b>bebas</b> — tinggi banner ikut rasio foto. Kalau beberapa foto, samakan rasionya. Teks & tombol menimpa kiri-bawah & kanan-bawah.</p>
                </div>
                <div>
                  <label className="label">Foto banner landing — HP (bisa beberapa, auto-slide)</label>
                  <input name="bannersMobile" type="file" accept="image/*" multiple className="text-sm" />
                  <p className="mt-1 text-xs text-gray-400">Ukuran <b>bebas</b> — tinggi ikut rasio foto. Samakan rasio kalau beberapa. Idealnya lebih tegak untuk HP.</p>
                </div>
              </div>
              <SubmitButton className="btn-green">Tambah Produk PO</SubmitButton>
            </form>

            {poProducts.length === 0 ? (
              <p className="text-sm text-gray-400">Belum ada produk pre-order.</p>
            ) : (
              <div className="divide-y rounded-xl border">
                {poProducts.map((p) => (
                  <div key={p.id} className="flex items-center gap-3 px-4 py-3 text-sm">
                    <div className="h-10 w-10 shrink-0 overflow-hidden rounded border bg-gray-100">
                      {p.gambar[0] && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img loading="lazy" decoding="async" src={p.gambar[0]} alt="" className="h-full w-full object-cover" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className={`truncate font-medium ${p.isActive ? "text-gray-900" : "text-gray-400 line-through"}`}>{p.nama}</p>
                      <p className="text-xs text-gray-400">{rupiah(p.harga)}{p.estimasi ? ` · ${p.estimasi}` : ""}</p>
                    </div>
                    <Link href={`/dashboard/preorder/${p.id}/edit`} className="rounded-full border px-3 py-1 text-xs font-semibold text-gray-600 transition hover:border-primary hover:text-primary">Edit</Link>
                    <form action={togglePreorderProduct.bind(null, p.id)}>
                      <button className="rounded-full border px-3 py-1 text-xs font-semibold text-gray-600 transition hover:border-primary hover:text-primary">{p.isActive ? "Nonaktifkan" : "Aktifkan"}</button>
                    </form>
                    <form action={deletePreorderProduct.bind(null, p.id)}>
                      <button className="rounded-full border px-3 py-1 text-xs font-semibold text-gray-500 transition hover:border-red-400 hover:text-red-600">Hapus</button>
                    </form>
                  </div>
                ))}
              </div>
            )}
          </div>
        </details>

        )}

        {/* kupon diskon */}
        {can("kupon") && (

        <details id="kupon" className={`group scroll-mt-20 overflow-hidden ${card}`}>
          <summary className="flex cursor-pointer items-center justify-between px-5 py-4 text-[15px] font-semibold text-[#0F1F1A]">
            <span className="flex items-center gap-2">Kupon Diskon</span>
            <span className="text-xs font-normal text-gray-400">{coupons.length} kupon</span>
          </summary>
          <div className="space-y-5 border-t p-5">
            <CouponManager action={createCoupon} products={products.map((p) => ({ id: p.id, nama: p.nama, kategori: p.kategori }))} />

            {coupons.length === 0 ? (
              <p className="text-sm text-gray-400">Belum ada kupon.</p>
            ) : (
              <div className="divide-y rounded-xl border">
                {coupons.map((c) => {
                  const nama = c.productIds.map((id) => prodName.get(id)).filter(Boolean) as string[];
                  return (
                    <div key={c.id} className="flex items-center gap-3 px-4 py-3 text-sm">
                      <span className={`rounded-md px-2 py-0.5 font-mono text-xs font-bold ${c.active ? "bg-primary/10 text-primary" : "bg-gray-100 text-gray-400 line-through"}`}>{c.code}</span>
                      <span className="font-semibold text-gray-900">{c.type === "amount" ? rupiah(c.value) : `${c.value}%`}</span>
                      <span className="min-w-0 flex-1 truncate text-xs text-gray-500">
                        {c.categories.length > 0
                          ? `Kategori: ${c.categories.join(", ")}`
                          : c.productIds.length === 0
                            ? "Semua produk"
                            : `${c.productIds.length} produk: ${nama.join(", ") || "—"}`}
                      </span>
                      <form action={toggleCoupon.bind(null, c.id)}>
                        <button className="rounded-full border px-3 py-1 text-xs font-semibold text-gray-600 transition hover:border-primary hover:text-primary">
                          {c.active ? "Nonaktifkan" : "Aktifkan"}
                        </button>
                      </form>
                      <form action={deleteCoupon.bind(null, c.id)}>
                        <button className="rounded-full border px-3 py-1 text-xs font-semibold text-gray-500 transition hover:border-red-400 hover:text-red-600">Hapus</button>
                      </form>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </details>
        )}

        {/* product list (search live di client) */}
        {can("produk") && (
        <details id="produk" className={`group scroll-mt-20 overflow-hidden ${card}`}>
          <summary className="flex cursor-pointer items-center justify-between px-5 py-4 text-[15px] font-semibold text-[#0F1F1A]">
            <span className="flex items-center gap-2">Daftar Produk</span>
            <span className="text-xs font-normal text-gray-400">{products.length} produk</span>
          </summary>
          <div className="border-t">
            <ProductList
              products={products.map((p) => ({
                id: p.id,
                nama: p.nama,
                kategori: p.kategori,
                harga: p.harga,
                status: p.status,
                gambar: p.gambar,
                habis: isHabis(p),
                stok: p.variants.length ? p.variants.reduce((a, v) => a + Math.max(0, v.stok), 0) : p.stok,
                varian: p.variants.map((v) => ({ nama: [v.warna, v.ukuran].filter(Boolean).join(" "), stok: v.stok })),
              }))}
            />
          </div>
        </details>
        )}

        <p className="text-center text-xs text-gray-400">
          Perubahan status Ready/Sold langsung tercermin di halaman Shop &amp; detail produk.
        </p>
    </div>
  );
}
