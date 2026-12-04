// Kerangka saat dashboard member dimuat (muncul langsung, bukan layar diam).
export default function Loading() {
  const box = "animate-pulse rounded-3xl bg-slate-200/70";
  return (
    <div className="mx-auto min-h-screen max-w-md space-y-4 bg-[#F8FAFC] px-5 pb-28 pt-10">
      <div className="flex items-center gap-3.5">
        <div className="h-11 w-11 animate-pulse rounded-2xl bg-slate-200/70" />
        <div className="space-y-2">
          <div className="h-3 w-24 animate-pulse rounded bg-slate-200/70" />
          <div className="h-5 w-32 animate-pulse rounded bg-slate-200/70" />
        </div>
      </div>
      <div className="h-10 animate-pulse rounded-2xl bg-slate-200/70" />
      <div className={`aspect-[1.586/1] ${box}`} />
      <div className={`h-24 ${box}`} />
      <div className={`h-40 ${box}`} />
    </div>
  );
}
