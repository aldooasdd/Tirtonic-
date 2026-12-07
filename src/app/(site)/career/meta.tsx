// Ikon garis + format batas lamar, dipakai kartu lowongan & halaman detail.

export const tglBatas = (b?: string) =>
  b ? new Date(b + "T00:00:00+07:00").toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Jakarta" }) : "sampai posisi terisi";

export const Ikon = ({ d }: { d: string }) => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 text-neutral-400" aria-hidden>
    <path d={d} />
  </svg>
);
export const KOPER = "M4 8h16v11H4zM9 8V5h6v3M4 13h16";
export const JAM = "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2";
export const ORANG = "M16 19v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 4 17.5V19M10 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM20 19v-1.5a3.5 3.5 0 0 0-2.5-3.35M15.5 4.2a3.5 3.5 0 0 1 0 6.6";

/** "12 dari 50 pelamar" + bar tipis. Tanpa kuota → jumlah pelamar saja. */
export const Kuota = ({ kuota, pelamar = 0 }: { kuota?: number | null; pelamar?: number }) => {
  const isi = kuota != null && pelamar >= kuota;
  return (
    <div className="flex min-w-0 flex-1 items-center gap-2.5">
      <Ikon d={ORANG} />
      <div className="min-w-0 flex-1">
        <p className={isi ? "font-[600] text-red-600" : ""}>
          {kuota != null ? (isi ? "Kuota pelamar penuh" : <><span className="tabular-nums">{pelamar}</span> dari <span className="tabular-nums">{kuota}</span> kuota pelamar</>) : <><span className="tabular-nums">{pelamar}</span> pelamar</>}
        </p>
        {kuota != null && kuota > 0 && (
          <div className="mt-1.5 h-1 max-w-[200px] overflow-hidden rounded-full bg-neutral-100">
            <div className={`h-full rounded-full ${isi ? "bg-red-500" : "bg-lime-500"}`} style={{ width: `${Math.min(100, (pelamar / kuota) * 100)}%` }} />
          </div>
        )}
      </div>
    </div>
  );
};

export const PIN = "M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11zM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z";
