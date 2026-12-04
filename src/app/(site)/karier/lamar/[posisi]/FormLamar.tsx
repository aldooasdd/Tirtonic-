"use client";

import { useFormState, useFormStatus } from "react-dom";
import { lamar } from "@/app/karier/actions";

const inp = "mt-1.5 w-full rounded-xl border border-black/10 bg-white px-4 py-3 text-base outline-none transition focus:border-neutral-900 focus:ring-4 focus:ring-neutral-900/5";
const lbl = "block text-sm font-[600] text-neutral-800";

function Kirim({ talent }: { talent: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button disabled={pending} className="w-full rounded-full bg-neutral-950 px-6 py-3.5 text-sm font-[700] text-white transition hover:bg-neutral-800 active:scale-[0.98] disabled:opacity-60">
      {pending ? "Mengirim…" : talent ? "Kirim CV" : "Lanjut ke assessment"}
    </button>
  );
}

export default function FormLamar({ posisi, cabang, portofolio }: { posisi: string; cabang: string[]; portofolio: boolean }) {
  const [st, act] = useFormState(lamar, undefined);
  const talent = posisi === "talent";

  return (
    <form action={act} className="mt-8 space-y-5 rounded-3xl border border-black/[0.07] bg-white p-6 sm:p-8">
      <input type="hidden" name="posisi" value={posisi} />
      <input name="situs" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />

      <label className={lbl}>Nama lengkap<input name="nama" required autoComplete="name" className={inp} /></label>
      <div className="grid gap-5 sm:grid-cols-2">
        <label className={lbl}>Nomor WhatsApp<input name="telepon" required inputMode="tel" autoComplete="tel" placeholder="08…" className={inp} /></label>
        <label className={lbl}>Email<input name="email" type="email" required autoComplete="email" className={inp} /></label>
      </div>
      <label className={lbl}>
        Cabang yang diminati
        <select name="cabang" required defaultValue="" className={inp}>
          <option value="" disabled>Pilih cabang</option>
          {cabang.map((c) => <option key={c}>{c}</option>)}
        </select>
      </label>
      <label className={lbl}>
        CV <span className="font-[400] text-neutral-500">(PDF, maks. 2 MB)</span>
        <input name="cv" type="file" required accept="application/pdf,.pdf" className={`${inp} file:mr-3 file:rounded-full file:border-0 file:bg-neutral-100 file:px-4 file:py-1.5 file:text-sm file:font-[600]`} />
      </label>
      {(portofolio || talent) && (
        <label className={lbl}>
          Portofolio <span className="font-[400] text-neutral-500">(opsional, PDF, maks. 2 MB)</span>
          <input name="portofolio" type="file" accept="application/pdf,.pdf" className={`${inp} file:mr-3 file:rounded-full file:border-0 file:bg-neutral-100 file:px-4 file:py-1.5 file:text-sm file:font-[600]`} />
        </label>
      )}
      {talent && (
        <label className={lbl}>
          Posisi yang Anda minati <span className="font-[400] text-neutral-500">(opsional)</span>
          <textarea name="pesan" rows={3} className={inp} />
        </label>
      )}

      <label className="flex gap-3 rounded-2xl bg-neutral-50 p-4 text-sm text-neutral-700">
        <input type="checkbox" name="setuju" required className="mt-0.5 h-5 w-5 shrink-0 accent-neutral-950" />
        <span>Saya menyetujui Tirtonic menyimpan dan menggunakan data saya untuk keperluan rekrutmen selama 12 bulan. Saya dapat meminta penghapusan data kapan saja melalui WhatsApp resmi Tirtonic.</span>
      </label>

      {st?.error && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{st.error}</p>}
      <Kirim talent={talent} />
    </form>
  );
}
