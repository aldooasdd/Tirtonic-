"use client";

import { useState } from "react";
import { kompresGambar } from "@/components/FileKompres";
import { uploadFotoPreorder } from "@/app/dashboard/actions";

// Input varian produk PO: UI sama seperti produk biasa (editable per-baris), tanpa
// kolom Diskon (PreorderVariant tak punya hargaDiskon). Emit field array
// v_warna / v_ukuran / v_harga / v_stok / v_fotos (JSON url[]; tiap foto di-upload langsung saat dipilih)
// — server align per index (lihat parsePreorderVariants). Checkbox "punya varian"
// → hidden hasVariants. Saat edit, varian lama di-preload lewat defaultVariants.
type Row = { key: string; warna: string; ukuran: string; harga: string; stok: string; fotos: string[]; unggah: number };
type DefaultVariant = { warna: string; ukuran: string | null; harga: number; stok: number; gambar: string | null; fotos?: string[] };
let k = 0;
const newRow = (): Row => ({ key: `v${k++}`, warna: "", ukuran: "", harga: "", stok: "", fotos: [], unggah: 0 });

export default function PreorderVariantInput({ defaultLabel = "", defaultVariants = [] }: { defaultLabel?: string; defaultVariants?: DefaultVariant[] }) {
  const init: Row[] = defaultVariants.map((v) => ({
    key: `v${k++}`, warna: v.warna, ukuran: v.ukuran ?? "", harga: String(v.harga), stok: String(v.stok),
    fotos: v.fotos?.length ? v.fotos : v.gambar ? [v.gambar] : [], unggah: 0,
  }));
  const [has, setHas] = useState(init.length > 0);
  const [label, setLabel] = useState(defaultLabel);
  const [rows, setRows] = useState<Row[]>(init.length ? init : [newRow()]);
  const [bulk, setBulk] = useState("");

  const set = (i: number, field: "warna" | "ukuran" | "harga" | "stok", val: string) =>
    setRows((prev) => prev.map((r, idx) => (idx === i ? { ...r, [field]: val } : r)));
  const ubah = (key: string, f: (r: Row) => Row) => setRows((prev) => prev.map((r) => (r.key === key ? f(r) : r)));

  // upload satu-satu (dikompres dulu) → URL masuk ke baris; urutan pilih = urutan slide
  async function tambahFoto(key: string, files: File[]) {
    ubah(key, (r) => ({ ...r, unggah: r.unggah + files.length }));
    for (const f of files) {
      const fd = new FormData();
      fd.set("file", await kompresGambar(f, 2000));
      const res = await uploadFotoPreorder(fd).catch(() => ({ error: "Upload gagal.", url: undefined }));
      ubah(key, (r) => ({ ...r, unggah: r.unggah - 1, fotos: res.url ? [...r.fotos, res.url] : r.fotos }));
      if (!res.url) alert(res.error ?? "Upload gagal.");
    }
  }
  const applyBulk = () => {
    const v = bulk.replace(/\D/g, "");
    if (v) setRows((prev) => prev.map((r) => ({ ...r, harga: v })));
  };

  return (
    <div className="rounded-lg border border-gray-200 p-4">
      <label className="flex items-center gap-2 font-semibold text-gray-900">
        <input type="checkbox" checked={has} onChange={(e) => setHas(e.target.checked)} />
        Produk punya varian (warna / ukuran)
      </label>
      {has && <input type="hidden" name="hasVariants" value="1" />}

      {has && (
        <div className="mt-4 space-y-3">
          <div>
            <label className="label">Nama atribut varian</label>
            <input name="varianLabel" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="mis. Warna / Ukuran / Edisi" className="field" />
          </div>

          <div className="flex flex-wrap items-end gap-2 rounded-lg bg-primary/5 p-3">
            <div className="flex-1">
              <label className="label">Set harga semua varian (Rp)</label>
              <input type="number" value={bulk} onChange={(e) => setBulk(e.target.value)} placeholder="mis. 150000" className="field" />
            </div>
            <button type="button" onClick={applyBulk} className="btn-green shrink-0">Terapkan ke semua</button>
          </div>

          {rows.map((v, i) => (
            <div key={v.key} className="rounded-lg border bg-gray-50 p-3">
              <div className="grid gap-2 sm:grid-cols-4">
                <div>
                  <label className="label">Warna *</label>
                  <input name="v_warna" value={v.warna} onChange={(e) => set(i, "warna", e.target.value)} placeholder="mis. Hijau" className="field" />
                </div>
                <div>
                  <label className="label">Ukuran / Size</label>
                  <input name="v_ukuran" value={v.ukuran} onChange={(e) => set(i, "ukuran", e.target.value)} placeholder="mis. L / 42" className="field" />
                </div>
                <div>
                  <label className="label">Harga (Rp) *</label>
                  <input name="v_harga" type="number" value={v.harga} onChange={(e) => set(i, "harga", e.target.value)} placeholder="174000" className="field" />
                </div>
                <div>
                  <label className="label">Stok</label>
                  <input name="v_stok" type="number" value={v.stok} onChange={(e) => set(i, "stok", e.target.value)} placeholder="16" className="field" />
                </div>
              </div>
              <input type="hidden" name="v_fotos" value={JSON.stringify(v.fotos)} />
              <div className="mt-2 flex flex-wrap items-center gap-2">
                {v.fotos.map((u, fi) => (
                  <span key={u} className="relative">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img loading="lazy" decoding="async" src={u} alt="" className={`h-14 w-14 rounded border object-cover ${fi === 0 ? "ring-2 ring-primary" : ""}`} title={fi === 0 ? "Foto utama" : undefined} />
                    <button type="button" onClick={() => ubah(v.key, (r) => ({ ...r, fotos: r.fotos.filter((x) => x !== u) }))} aria-label="Hapus foto" className="absolute -right-1.5 -top-1.5 grid h-5 w-5 place-items-center rounded-full border bg-white text-xs text-gray-600 hover:text-red-500">×</button>
                  </span>
                ))}
                <label className={`grid h-14 cursor-pointer place-items-center rounded border border-dashed px-3 text-xs text-gray-500 hover:border-primary hover:text-primary ${v.unggah ? "pointer-events-none opacity-60" : ""}`}>
                  {v.unggah ? `Mengunggah ${v.unggah}…` : "+ Foto"}
                  <input type="file" accept="image/*" multiple hidden onChange={(e) => { const fs = [...(e.target.files ?? [])]; e.target.value = ""; if (fs.length) tambahFoto(v.key, fs); }} />
                </label>
                {rows.length > 1 && (
                  <button type="button" onClick={() => setRows((prev) => prev.filter((_, idx) => idx !== i))} className="ml-auto text-xs font-semibold text-red-500 hover:underline">
                    Hapus baris
                  </button>
                )}
              </div>
            </div>
          ))}

          <button type="button" onClick={() => setRows((prev) => [...prev, newRow()])} className="rounded-full border px-4 py-2 text-sm font-semibold text-primary hover:border-primary">
            + Tambah varian
          </button>
          <p className="text-xs text-gray-400">Satu baris = satu kombinasi warna/ukuran. Tiap baris wajib ada warna + harga. Foto varian boleh banyak (jadi slide saat varian dipilih); foto pertama = foto utama.</p>
        </div>
      )}
    </div>
  );
}
