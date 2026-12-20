"use client";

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
};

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
        <p className="mt-1 text-xs text-gray-400">Pilih teks lalu klik B (tebal) / I (miring). A+ / A / a = ukuran font. Klik di paragraf lalu <b>+ Foto</b> / <b>+ Produk</b> untuk menyisipkan foto atau carousel produk sesudah paragraf itu. Semua foto tampil dengan ukuran sama (3:2).</p>
      </div>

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
