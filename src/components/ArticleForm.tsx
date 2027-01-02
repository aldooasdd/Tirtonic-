"use client";

import { useState } from "react";
import SubmitButton from "@/components/SubmitButton";
import RichText from "@/components/RichText";
import FileKompres from "@/components/FileKompres";

type ArticleInput = {
  id: string;
  judul: string;
  tag: string | null;
  penulis: string;
  tanggal: Date;
  gambar: string | null;
  gambarKet?: string | null;
  excerpt: string | null;
  konten: string;
  slug?: string | null;
  seoJudul?: string | null;
  seoDesk?: string | null;
  faq?: string | null;
};

/** Input + hitungan huruf; merah kalau lewat batas Google. */
function Hitung({ name, label, maks, defaultValue, placeholder, rows }: { name: string; label: string; maks: number; defaultValue?: string | null; placeholder?: string; rows?: number }) {
  const [n, setN] = useState((defaultValue ?? "").length);
  const props = { name, defaultValue: defaultValue ?? "", placeholder, className: "field", onChange: (e: { target: { value: string } }) => setN(e.target.value.length) };
  return (
    <div>
      <div className="flex items-baseline justify-between">
        <label className="label">{label}</label>
        <span className={`text-xs tabular-nums ${n > maks ? "font-semibold text-red-600" : "text-gray-400"}`}>{n}/{maks}{n > maks ? " · terlalu panjang, terpotong di Google" : ""}</span>
      </div>
      {rows ? <textarea rows={rows} {...props} /> : <input {...props} />}
    </div>
  );
}

function toDateInput(d: Date) {
  return new Date(d).toISOString().slice(0, 10); // YYYY-MM-DD
}

function SaveBtn({ edit }: { edit: boolean }) {
  return (
    <SubmitButton className="btn-green">{edit ? "Simpan Perubahan" : "Tambah Artikel"}</SubmitButton>
  );
}

export default function ArticleForm({
  action,
  article,
}: {
  action: (fd: FormData) => void | Promise<void>;
  article?: ArticleInput;
}) {
  const edit = Boolean(article);

  return (
    <form action={action} className="space-y-4">
      <div>
        <label className="label">Judul *</label>
        <input name="judul" required defaultValue={article?.judul} className="field" />
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <label className="label">Tag (pisah koma)</label>
          <input name="tag" defaultValue={article?.tag || ""} placeholder="News, Tips" className="field" />
        </div>
        <div>
          <label className="label">Penulis</label>
          <input name="penulis" defaultValue={article?.penulis || "admin"} className="field" />
        </div>
        <div>
          <label className="label">Tanggal</label>
          <input
            name="tanggal"
            type="date"
            defaultValue={article ? toDateInput(article.tanggal) : toDateInput(new Date())}
            className="field"
          />
        </div>
      </div>

      <div>
        <label className="label">Ringkasan (excerpt)</label>
        <textarea name="excerpt" rows={2} defaultValue={article?.excerpt || ""} className="field" />
      </div>

      <div>
        <label className="label">Konten *</label>
        <RichText name="konten" defaultValue={article?.konten || ""} />
        <p className="mt-1 text-xs text-gray-400">Pilih teks lalu klik B (tebal) / I (miring). A+ / A / a = ukuran font. Blok teks lalu klik <b>Link</b> untuk menautkan ke produk/artikel lain. Klik di posisi yang diinginkan lalu <b>+ Foto</b> / <b>+ Produk</b> / <b>+ Tabel</b> untuk menyisipkan foto, carousel produk, atau tabel. Di tabel: ketik langsung di kotak, Tab = pindah kotak, tombol di bawah tabel untuk tambah/kurangi baris & kolom; baris pertama = judul kolom. Tabel dari Google Docs/Word bisa langsung ditempel. Semua foto tampil dengan ukuran sama (3:2); isi <b>Alt</b> di bawah foto (deskripsi foto untuk Google). Nama produk yang disebut di artikel otomatis jadi link ke halaman produknya.</p>
      </div>

      <div>
        <label className="label">FAQ (opsional, tampil di akhir artikel + muncul di Google)</label>
        <textarea name="faq" rows={6} defaultValue={article?.faq || ""} className="field font-mono text-xs" placeholder={"Apakah tas tenis bisa dipakai untuk kerja?\nBisa. Pilih model backpack dengan kompartemen laptop.\n\nBerapa raket yang muat?\nUmumnya 1–2 raket."} />
        <p className="mt-1 text-xs text-gray-400">Baris pertama = pertanyaan, baris berikutnya = jawaban. Pisahkan tiap tanya-jawab dengan satu baris kosong.</p>
      </div>

      <details className="rounded-xl border border-gray-200 p-4" open={Boolean(article?.seoJudul || article?.seoDesk)}>
        <summary className="cursor-pointer text-sm font-semibold text-gray-800">SEO Google (judul, deskripsi, URL)</summary>
        <div className="mt-3 space-y-3">
          <Hitung name="seoJudul" label="Judul di Google" maks={60} defaultValue={article?.seoJudul} placeholder="Kosong = pakai judul artikel" />
          <Hitung name="seoDesk" label="Deskripsi di Google" maks={155} rows={2} defaultValue={article?.seoDesk} placeholder="Kosong = pakai ringkasan / awal artikel" />
          {edit && (
            <div>
              <label className="label">URL artikel</label>
              <div className="flex items-center gap-1 text-sm text-gray-500">
                <span className="shrink-0">tirtonic.com/articles/</span>
                <input name="slug" defaultValue={article?.slug || ""} className="field" />
              </div>
              <p className="mt-1 text-xs text-gray-400">Pendek & berisi kata kunci, mis. <i>rekomendasi-tas-tenis-multifungsi</i>. URL lama otomatis dialihkan (301) ke yang baru.</p>
            </div>
          )}
        </div>
      </details>

      <div>
        <label className="label">Gambar cover</label>
        {edit && article!.gambar && (
          <div className="mb-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img loading="lazy" decoding="async" src={article!.gambar} alt="" className="h-20 w-28 rounded-lg border object-cover" />
            <input type="hidden" name="existingGambar" value={article!.gambar} />
          </div>
        )}
        <FileKompres name="gambar" className="text-sm" />
        {edit && <p className="mt-1 text-xs text-gray-400">Kosongkan kalau tidak ingin ganti gambar.</p>}
        <input name="gambarKet" defaultValue={article?.gambarKet || ""} maxLength={200} placeholder="Keterangan / kredit foto cover (opsional)" className="field mt-2" />
      </div>

      <SaveBtn edit={edit} />
    </form>
  );
}
