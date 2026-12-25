"use client";
import { ATRIBUT_FORM } from "@/lib/shop-kat";

// "100 in²" → "100", "98–99 in²" → "98", "< 98 in²" → "97" (balik ke angka saat form dibuka).
const headAngka = (x: string) => { const n = Number(x.match(/\d+/)?.[0]); return Number.isFinite(n) ? String(x.trim().startsWith("<") ? n - 1 : n) : x; };

import { useState } from "react";
import SubmitButton from "@/components/SubmitButton";
import { KATEGORI } from "@/lib/constants";
import { importFromTokopedia } from "@/app/dashboard/actions";

type VariantRow = {
  key: string; // local React key
  warna: string;
  ukuran: string;
  harga: string;
  diskonPersen: string; // per-variant % override
  stok: string;
  gambar: string | null; // existing photo URL (edit mode)
};

type ProductInput = {
  id: string;
  nama: string;
  kategori: string;
  brand: string | null;
  harga: number;
  diskonPersen?: number;
  varianLabel?: string | null;
  berat?: number;
  deskripsi: string | null;
  ukuran: string[];
  gambar: string[];
  sizeChart?: string | null;
  status: "READY" | "SOLD";
  preorderId?: string | null;
  preorder?: PoData | null; // isian PO (status Pre-Order)
  stok?: number | null;
  atribut?: unknown; // koreksi filter shop {kunci: string[]}
  variants?: { warna: string; ukuran: string; harga: number; hargaDiskon?: number | null; stok: number; gambar: string | null }[];
};

type PoData = {
  isActive: boolean; tagline: string | null; slogan: string | null; launchAt: Date | null; kuota: number | null; dpMin: number; showOnLanding: boolean;
  isiBox: string[]; lunasBenefits: string[]; bonusNama: string | null; bonusDeskripsi: string | null; bonusFoto: string | null; bannersDesktop: string[]; bannersMobile: string[];
};

/** Isian PO yang muncul saat status = Pre-Order. Varian, harga, foto & stok PO ikut produk ini. */
function PoFields({ po }: { po?: PoData | null }) {
  const tgl = po?.launchAt ? new Date(po.launchAt).toISOString().slice(0, 10) : "";
  return (
    <div className="space-y-3 rounded-xl border border-amber-200 bg-amber-50/40 p-4">
      <p className="text-sm font-semibold text-gray-900">Data Pre-Order</p>
      <p className="text-xs text-gray-500">Nama, harga, foto, varian &amp; stok PO ikut produk ini (stok = slot PO). Kembalikan status ke Ready kalau PO selesai.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="label">Tanggal launching (countdown)</label>
          <input name="po_launch" type="date" defaultValue={tgl} className="field" />
        </div>
        <div>
          <label className="label">Total slot (produk tanpa varian)</label>
          <input name="po_kuota" type="number" min={1} defaultValue={po?.kuota ?? ""} placeholder="kosong = tanpa batas" className="field" />
        </div>
        <input name="po_slogan" defaultValue={po?.slogan ?? "Exclusive Launch"} placeholder="Slogan hero (mis. Exclusive Launch)" className="field" />
        <input name="po_tagline" defaultValue={po?.tagline ?? ""} placeholder="Subjudul landing (mis. Countdown is on!)" className="field" />
      </div>
      <label className="flex items-center gap-2 text-sm text-gray-700"><input type="checkbox" name="po_dpMinOn" defaultChecked={po ? po.dpMin > 0 : true} /> Pakai DP minimal Rp100.000 (tanpa centang = DP bebas)</label>
      <label className="flex items-center gap-2 text-sm text-gray-700"><input type="checkbox" name="po_showOnLanding" defaultChecked={po ? po.showOnLanding : true} /> Tampilkan di hero landing page</label>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="label">What&apos;s in the Box (satu per baris)</label>
          <textarea name="po_isiBox" rows={3} defaultValue={po?.isiBox.join("\n") ?? ""} className="field" />
        </div>
        <div>
          <label className="label">Benefit bayar LUNAS (satu per baris)</label>
          <textarea name="po_lunasBenefits" rows={3} defaultValue={po?.lunasBenefits.join("\n") ?? ""} placeholder="Kosong = benefit default" className="field" />
        </div>
        <input name="po_bonusNama" defaultValue={po?.bonusNama ?? ""} placeholder="Bonus lunas: nama (opsional)" className="field" />
        <input name="po_bonusDeskripsi" defaultValue={po?.bonusDeskripsi ?? ""} placeholder="Bonus lunas: deskripsi" className="field" />
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <label className="label">Foto bonus</label>
          <input name="po_bonusFoto" type="file" accept="image/*" className="text-sm" />
          {po?.bonusFoto && <p className="mt-1 text-xs text-gray-400">Sudah ada — kosongkan kalau tidak ganti</p>}
        </div>
        <div>
          <label className="label">Banner landing — Desktop</label>
          <input name="po_bannersDesktop" type="file" accept="image/*" multiple className="text-sm" />
          <p className="mt-1 text-xs text-gray-400">{po?.bannersDesktop.length ? `${po.bannersDesktop.length} banner — upload baru = ganti semua` : "Kosong = pakai foto produk"}</p>
        </div>
        <div>
          <label className="label">Banner landing — HP</label>
          <input name="po_bannersMobile" type="file" accept="image/*" multiple className="text-sm" />
          <p className="mt-1 text-xs text-gray-400">{po?.bannersMobile.length ? `${po.bannersMobile.length} banner — upload baru = ganti semua` : "Kosong = pakai banner desktop / foto produk"}</p>
        </div>
      </div>
    </div>
  );
}

let vkey = 0;
const newVariant = (): VariantRow => ({ key: `v${vkey++}`, warna: "", ukuran: "", harga: "", diskonPersen: "", stok: "", gambar: null });

function SaveBtn({ edit }: { edit: boolean }) {
  return (
    <SubmitButton className="btn-green">{edit ? "Simpan Perubahan" : "Tambah Produk"}</SubmitButton>
  );
}

export default function ProductForm({
  action,
  product,
}: {
  action: (fd: FormData) => void | Promise<void>;
  product?: ProductInput;
}) {
  const edit = Boolean(product);
  const [statusPilih, setStatusPilih] = useState(product?.preorder?.isActive ? "PREORDER" : product?.status || "READY");

  // Controlled fields so the Tokopedia importer can fill them in.
  const [nama, setNama] = useState(product?.nama || "");
  const [kategori, setKategori] = useState(product?.kategori || KATEGORI[0]);
  const [brand, setBrand] = useState(product?.brand || "");
  const [harga, setHarga] = useState(product?.harga ? String(product.harga) : "");
  const [diskonPersen, setDiskonPersen] = useState(product?.diskonPersen ? String(product.diskonPersen) : "");
  const [berat, setBerat] = useState(product?.berat ? String(product.berat) : "");
  const [deskripsi, setDeskripsi] = useState(product?.deskripsi || "");
  const [images, setImages] = useState<string[]>(product?.gambar || []); // existing + imported URLs
  const [sizeChart, setSizeChart] = useState<string | null>(product?.sizeChart ?? null);

  // Variants (color + size, each with own price/stock/photo)
  const initVariants: VariantRow[] = (product?.variants || []).map((v) => ({
    key: `v${vkey++}`,
    warna: v.warna,
    ukuran: v.ukuran,
    harga: String(v.harga),
    diskonPersen: v.hargaDiskon && v.harga ? String(Math.round((1 - v.hargaDiskon / v.harga) * 100)) : "",
    stok: String(v.stok),
    gambar: v.gambar,
  }));
  const [hasVariants, setHasVariants] = useState(initVariants.length > 0);
  const [variants, setVariants] = useState<VariantRow[]>(initVariants.length ? initVariants : [newVariant()]);

  const setVariant = (i: number, field: keyof VariantRow, val: string | null) =>
    setVariants((prev) => prev.map((v, idx) => (idx === i ? { ...v, [field]: val } : v)));

  // Bulk set harga semua varian (praktis buat produk impor yang variannya banyak)
  const [bulkHarga, setBulkHarga] = useState("");
  const applyBulkHarga = () => {
    const v = bulkHarga.replace(/\D/g, "");
    if (!v) return;
    setVariants((prev) => prev.map((row) => ({ ...row, harga: v })));
  };
  // Jenis varian (satu pilihan untuk semua baris). Disimpan tetap di kolom warna/ukuran:
  // varian 1 → kolom warna (isinya bisa ukuran, mis. sepatu), varian 2 → kolom ukuran (opsional).
  type Axis = "Warna" | "Ukuran" | "Type";
  const [axis1, setAxis1] = useState<Axis>(
    (["Warna", "Ukuran", "Type"].includes(product?.varianLabel ?? "") ? (product!.varianLabel as Axis) : null) ??
    (!initVariants.some((v) => v.ukuran) && (/sepatu/i.test(product?.kategori || "") || (initVariants.length > 0 && initVariants.every((v) => /^\d+([.,]\d+)?$/.test(v.warna.trim())))) ? "Ukuran" : "Warna"),
  );
  const [axis2On, setAxis2On] = useState(initVariants.some((v) => v.ukuran));
  const turnAxis2 = (on: boolean) => {
    setAxis2On(on);
    if (!on) setVariants((prev) => prev.map((row) => ({ ...row, ukuran: "" })));
  };

  // Bulk set diskon (%) semua varian; kosong = hapus diskon semua varian
  const [bulkDiskon, setBulkDiskon] = useState("");
  const applyBulkDiskon = () => {
    const d = bulkDiskon.replace(/\D/g, "");
    if (d && (+d < 1 || +d > 90)) return;
    setVariants((prev) => prev.map((row) => ({ ...row, diskonPersen: d })));
  };

  // Importer UI state
  const [url, setUrl] = useState("");
  const [importing, setImporting] = useState(false);
  const [importMsg, setImportMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function handleImport() {
    if (!url.trim()) return;
    setImporting(true);
    setImportMsg(null);
    try {
      const d = await importFromTokopedia(url.trim());
      if ("error" in d) {
        setImportMsg({ ok: false, text: d.error });
        return;
      }
      setNama(d.nama);
      setKategori(d.kategori);
      setBrand(d.brand || "");
      setHarga(String(d.harga));
      setBerat(String(d.berat));
      setDiskonPersen(""); // impor = harga Tokopedia apa adanya, tanpa diskon
      setDeskripsi(d.deskripsi || "");
      setImages((prev) => [...prev, ...d.gambar]);
      if (d.sizeChart) setSizeChart(d.sizeChart);
      if (d.variants.length) {
        setHasVariants(true);
        setVariants(
          d.variants.map((v) => ({
            key: `v${vkey++}`,
            warna: v.warna,
            ukuran: v.ukuran,
            harga: String(v.harga),
            diskonPersen: "",
            stok: String(v.stok),
            gambar: v.gambar,
          }))
        );
      }
      setImportMsg({
        ok: true,
        text: `Berhasil: ${d.nama} · ${d.gambar.length} foto${d.variants.length ? ` · ${d.variants.length} varian` : d.ukuran.length ? ` · ${d.ukuran.length} size` : ""}${d.sizeChart ? " · size chart ✓" : ""}. Cek lalu simpan.`,
      });
    } catch (e) {
      setImportMsg({ ok: false, text: e instanceof Error ? e.message : "Gagal impor." });
    } finally {
      setImporting(false);
    }
  }

  // Clear the form back to its initial state (blank when adding, original values when editing).
  function resetForm() {
    if (!confirm("Reset form? Semua data yang terisi (termasuk hasil impor) akan dihapus.")) return;
    setNama(product?.nama || "");
    setKategori(product?.kategori || KATEGORI[0]);
    setBrand(product?.brand || "");
    setHarga(product?.harga ? String(product.harga) : "");
    setDiskonPersen(product?.diskonPersen ? String(product.diskonPersen) : "");
    setBerat(product?.berat ? String(product.berat) : "");
    setDeskripsi(product?.deskripsi || "");
    setImages(product?.gambar || []);
    setSizeChart(product?.sizeChart ?? null);
    setHasVariants(initVariants.length > 0);
    setVariants(initVariants.length ? initVariants : [newVariant()]);
    setUrl("");
    setImportMsg(null);
  }

  return (
    <div className="space-y-4">
      {/* Tokopedia importer */}
      <div className="rounded-lg border border-primary/30 bg-primary/5 p-4">
        <label className="label">Impor cepat dari link Tokopedia</label>
        <div className="flex gap-2">
          <input
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://www.tokopedia.com/tirtonic/..."
            className="field flex-1"
          />
          <button
            type="button"
            onClick={handleImport}
            disabled={importing || !url.trim()}
            className="btn-green shrink-0 disabled:opacity-60"
          >
            {importing ? "Mengambil..." : "Ambil data"}
          </button>
        </div>
        {importMsg && (
          <p className={`mt-2 text-xs ${importMsg.ok ? "text-primary" : "text-red-600"}`}>{importMsg.text}</p>
        )}
        <p className="mt-1 text-xs text-gray-400">Nama, harga, deskripsi, size &amp; foto akan terisi otomatis. Kamu masih bisa edit sebelum simpan.</p>
      </div>

      <form action={action} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label">Nama Produk *</label>
            <input name="nama" required value={nama} onChange={(e) => setNama(e.target.value)} className="field" />
          </div>
          <div>
            <label className="label">Kategori *</label>
            <select name="kategori" value={kategori} onChange={(e) => setKategori(e.target.value)} className="field">
              {KATEGORI.map((k) => (
                <option key={k} value={k}>{k}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Brand</label>
            <input name="brand" value={brand} onChange={(e) => setBrand(e.target.value)} className="field" />
          </div>
          <div>
            <label className="label">Harga (Rp) {hasVariants ? "" : "*"}</label>
            <input name="harga" type="number" required={!hasVariants} value={harga} onChange={(e) => setHarga(e.target.value)} className="field" disabled={hasVariants} />
            {hasVariants && <p className="mt-1 text-xs text-gray-400">Otomatis dari harga varian termurah.</p>}
          </div>
          <div>
            <label className="label">Diskon (%)</label>
            <input name="diskonPersen" type="number" min={0} max={90} value={diskonPersen} onChange={(e) => setDiskonPersen(e.target.value)} className="field" placeholder="kosongkan jika tidak diskon" />
            {hasVariants ? (
              <p className="mt-1 text-xs text-gray-400">Berlaku ke semua varian. Mau beda per varian? Isi &quot;Harga diskon&quot; di baris varian.</p>
            ) : (
              <p className="mt-1 text-xs text-gray-400">Contoh: 20 → tampil harga coret + badge -20%.</p>
            )}
          </div>
          <div>
            <label className="label">Berat (gram)</label>
            <input name="berat" type="number" min={1} value={berat} onChange={(e) => setBerat(e.target.value)} className="field" placeholder="500" />
            <p className="mt-1 text-xs text-gray-400">Untuk hitung ongkir. Kosong = 500 gram. Auto terisi saat impor Tokopedia.</p>
          </div>
        </div>

        <div>
          <label className="label">Deskripsi</label>
          <textarea name="deskripsi" rows={4} value={deskripsi} onChange={(e) => setDeskripsi(e.target.value)} className="field" />
        </div>

        {ATRIBUT_FORM[kategori] && (
          <div className="rounded-xl border border-dashed p-3">
            <p className="text-sm font-semibold text-gray-800">Filter shop (opsional)</p>
            <p className="mb-2 text-xs text-gray-400">Kosongkan = ditebak otomatis dari nama produk. Isi kalau tebakannya salah; pisahkan dengan koma.</p>
            <div className="grid gap-3 md:grid-cols-2">
              {ATRIBUT_FORM[kategori].map((f) => (
                <div key={`${kategori}-${f.key}`}>
                  <label className="label">{f.label}</label>
                  <input name={`atr_${f.key}`} defaultValue={((product?.atribut as Record<string, string[]> | undefined)?.[f.key] ?? []).map((x) => (f.key === "head" ? headAngka(x) : x)).join(", ")} placeholder={f.contoh} className="field" />
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="flex flex-wrap gap-4">
          <div>
            <label className="label">Status Stok</label>
            <select name="status" value={statusPilih} onChange={(e) => setStatusPilih(e.target.value)} className="field w-40">
              <option value="READY">Ready</option>
              <option value="SOLD">Sold</option>
              <option value="PREORDER">Pre-Order</option>
            </select>
          </div>
          {!hasVariants && (
            <div>
              <label className="label">Stok (pcs)</label>
              <input
                type="number"
                name="stok"
                min={0}
                defaultValue={product?.stok ?? ""}
                placeholder="kosong = tak terbatas"
                className="field w-48"
              />
            </div>
          )}
        </div>
        {statusPilih === "PREORDER" && <PoFields po={product?.preorder} />}

        {/* Varian: warna + ukuran, masing-masing harga/stok/foto sendiri */}
        <div className="rounded-lg border border-gray-200 p-4">
          <label className="flex items-center gap-2 font-semibold text-gray-900">
            <input type="checkbox" checked={hasVariants} onChange={(e) => setHasVariants(e.target.checked)} />
            Produk punya varian (warna / ukuran)
          </label>

          {hasVariants && (
            <div className="mt-4 space-y-3">
              <div className="flex flex-wrap items-end gap-2 rounded-lg bg-primary/5 p-3">
                <div className="flex-1">
                  <label className="label">Set harga semua varian (Rp)</label>
                  <input
                    type="number"
                    value={bulkHarga}
                    onChange={(e) => setBulkHarga(e.target.value)}
                    placeholder="mis. 150000"
                    className="field"
                  />
                </div>
                <button type="button" onClick={applyBulkHarga} className="btn-green h-[46px] shrink-0 py-0">
                  Terapkan ke semua
                </button>
              </div>
              <div className="rounded-lg bg-red-50 p-3">
              <div className="flex flex-wrap items-end gap-2">
                <div className="flex-1">
                  <label className="label">Set diskon semua varian (%)</label>
                  <input
                    type="number"
                    min={0}
                    max={90}
                    value={bulkDiskon}
                    onChange={(e) => setBulkDiskon(e.target.value)}
                    placeholder="mis. 20 · kosongkan = hapus diskon"
                    className="field"
                  />
                </div>
                <button type="button" onClick={applyBulkDiskon} className="btn-green h-[46px] shrink-0 py-0">
                  Terapkan ke semua
                </button>
              </div>
              <p className="mt-1 text-xs text-gray-400">50% ke atas otomatis jadi promo Buy 1 Get 1 (harga normal).</p>
              </div>
              <div className="flex flex-wrap items-end gap-3 rounded-lg border border-gray-200 bg-white p-3">
                <div>
                  <label className="label">Varian 1</label>
                  <select value={axis1} onChange={(e) => { const v = e.target.value as Axis; setAxis1(v); if (v === "Ukuran") turnAxis2(false); }} className="field">
                    <option value="Warna">Warna</option>
                    <option value="Ukuran">Ukuran</option>
                    <option value="Type">Type</option>
                  </select>
                  <input type="hidden" name="varianLabel" value={axis1} />
                </div>
                {axis1 !== "Ukuran" && (
                  <div>
                    <label className="label">Varian 2</label>
                    <select value={axis2On ? "on" : "off"} onChange={(e) => turnAxis2(e.target.value === "on")} className="field">
                      <option value="off">Off</option>
                      <option value="on">Ukuran</option>
                    </select>
                  </div>
                )}
                <p className="pb-2 text-xs text-gray-400">Sepatu: pilih Varian 1 = Ukuran → muncul di filter Size shop.</p>
              </div>
              {variants.map((v, i) => (
                <div key={v.key} className="rounded-lg border bg-gray-50 p-3">
                  <div className="grid gap-2 sm:grid-cols-5">
                    <div>
                      <label className="label">{axis1} *</label>
                      <input name="v_warna" value={v.warna} onChange={(e) => setVariant(i, "warna", e.target.value)} placeholder={axis1 === "Ukuran" ? "42" : axis1 === "Type" ? "100 sq in / 300g" : "Biru"} className="field" />
                    </div>
                    {axis2On ? (
                      <div>
                        <label className="label">Ukuran</label>
                        <input name="v_ukuran" value={v.ukuran} onChange={(e) => setVariant(i, "ukuran", e.target.value)} placeholder="1.20mm" className="field" />
                      </div>
                    ) : (
                      <input type="hidden" name="v_ukuran" value="" />
                    )}
                    <div>
                      <label className="label">Harga (Rp) *</label>
                      <input name="v_harga" type="number" value={v.harga} onChange={(e) => setVariant(i, "harga", e.target.value)} placeholder="174000" className="field" />
                    </div>
                    <div>
                      <label className="label">Diskon (%)</label>
                      <input name="v_diskonpersen" type="number" min={0} max={90} value={v.diskonPersen} onChange={(e) => setVariant(i, "diskonPersen", e.target.value)} placeholder="opsional" className="field" />
                    </div>
                    <div>
                      <label className="label">Stok</label>
                      <input name="v_stok" type="number" value={v.stok} onChange={(e) => setVariant(i, "stok", e.target.value)} placeholder="16" className="field" />
                    </div>
                  </div>
                  <div className="mt-2 flex items-center gap-3">
                    {v.gambar ? (
                      <span className="flex items-center gap-2">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img loading="lazy" decoding="async" src={v.gambar} alt="" className="h-12 w-12 rounded border object-contain" />
                        <input type="hidden" name="v_existingGambar" value={v.gambar} />
                        <button type="button" onClick={() => setVariant(i, "gambar", null)} className="text-xs text-red-500 hover:underline">
                          Hapus foto
                        </button>
                      </span>
                    ) : (
                      <input type="hidden" name="v_existingGambar" value="" />
                    )}
                    <label className="text-xs text-gray-500">
                      Foto warna: <input name="v_gambar" type="file" accept="image/*" className="text-xs" />
                    </label>
                    <button
                      type="button"
                      onClick={() => setVariants((prev) => prev.filter((_, idx) => idx !== i))}
                      className="ml-auto text-xs font-semibold text-red-500 hover:underline"
                    >
                      Hapus baris
                    </button>
                  </div>
                </div>
              ))}
              <button
                type="button"
                onClick={() => setVariants((prev) => [...prev, newVariant()])}
                className="rounded-full border px-4 py-2 text-sm font-semibold text-primary hover:border-primary"
              >
                + Tambah varian
              </button>
              <p className="text-xs text-gray-400">
                Satu baris = satu kombinasi. Untuk warna yang punya beberapa ukuran, buat baris per ukuran dengan warna sama.
                Foto cukup diisi di salah satu baris tiap warna.
              </p>
            </div>
          )}
        </div>

        <div>
          <label className="label">Gambar (bisa pilih beberapa)</label>
          {images.length > 0 && (
            <div className="mb-2 flex flex-wrap gap-2">
              {images.map((g) => (
                <span key={g} className="relative">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img loading="lazy" decoding="async" src={g} alt="" className="h-16 w-16 border object-contain" />
                  <input type="hidden" name="existingGambar" value={g} />
                  <button
                    type="button"
                    onClick={() => setImages((prev) => prev.filter((x) => x !== g))}
                    className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-red-500 text-xs text-white"
                    aria-label="Hapus gambar"
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          )}
          <input name="gambar" type="file" accept="image/*" multiple className="text-sm" />
          <p className="mt-1 text-xs text-gray-400">Gambar baru akan ditambahkan ke gambar di atas.</p>
        </div>

        <div>
          <label className="label">Size Chart (muncul sebagai popup di halaman produk)</label>
          {sizeChart && (
            <div className="mb-2 flex items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img loading="lazy" decoding="async" src={sizeChart} alt="" className="h-20 w-20 rounded-lg border object-cover" />
              <input type="hidden" name="sizeChartUrl" value={sizeChart} />
              <button type="button" onClick={() => setSizeChart(null)} className="text-xs text-red-500 hover:underline">
                Hapus size chart
              </button>
            </div>
          )}
          <input name="sizeChartFile" type="file" accept="image/*" className="text-sm" />
          <p className="mt-1 text-xs text-gray-400">Otomatis terisi saat impor dari Tokopedia. Upload di sini untuk ganti/isi manual.</p>
        </div>

        <div className="flex items-center gap-3">
          <SaveBtn edit={edit} />
          <button
            type="button"
            onClick={resetForm}
            className="rounded-full border px-5 py-2.5 text-sm font-semibold text-gray-600 transition hover:border-red-400 hover:text-red-600"
          >
            Reset
          </button>
        </div>
      </form>
    </div>
  );
}
