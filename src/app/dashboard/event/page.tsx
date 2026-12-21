import Link from "next/link";
import { redirect } from "next/navigation";
import { isAuthed, can } from "@/lib/auth";
import { prisma, safeQuery } from "@/lib/prisma";
import ConfirmSubmit from "@/components/ConfirmSubmit";
import DemoPhotosAdmin from "@/components/DemoPhotosAdmin";
import { hubDemoPhotos } from "@/lib/demo-photos";
import { createCampaign, updateCampaign, toggleCampaign, approveCampaign, unapproveCampaign, deleteCampaign, decideClaim, deleteClaim, decideCommunity, deleteCommunity, loginAsCommunity, setDemoRequest, markPickedUp, markReturned } from "../actions";
import { pickupToken, returnToken } from "@/lib/pickup-token";
import { phaseOf, PHASE_META } from "@/lib/event-phase";
import { displayPhone } from "@/lib/string-finder/phone";
import SubmitButton from "@/components/SubmitButton";
import { PageHeader, StatCard, Icon, card, btn, btnPrimary } from "@/components/dashboard/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Event Demo — Tirtonic Admin" };

export default async function AdminEvent() {
  if (!isAuthed()) redirect("/dashboard/login");
  if (!can("event")) redirect("/dashboard");

  const [campaigns, claims, communities] = await Promise.all([
    safeQuery(() => prisma.demoCampaign.findMany({ orderBy: { createdAt: "desc" } }), []),
    safeQuery(
      () =>
        prisma.demoClaim.findMany({
          orderBy: [{ status: "asc" }, { createdAt: "desc" }],
          include: {
            campaign: { select: { brand: true, title: true, location: true } },
            community: { select: { name: true, instagram: true, waPhone: true } },
            participants: { select: { status: true } },
          },
        }),
      [],
    ),
    safeQuery(() => prisma.community.findMany({ orderBy: { createdAt: "desc" }, include: { _count: { select: { claims: true } } } }), []),
  ]);
  const requests = await safeQuery(() => prisma.demoRequest.findMany({ orderBy: [{ status: "desc" }, { createdAt: "desc" }], take: 50 }), []);
  const openReq = requests.filter((r) => r.status === "pending").length;
  const returnedIds = claims.filter((c) => c.returnedAt).map((c) => c.id);
  const photos = returnedIds.length ? await hubDemoPhotos(returnedIds) : {};
  const slug = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

  const pendingCommunities = communities.filter((k) => k.status === "pending");
  const otherCommunities = communities.filter((k) => k.status !== "pending");
  const pendingClaims = claims.filter((c) => c.status === "pending");
  const otherClaims = claims.filter((c) => c.status !== "pending");
  const fmt = (d: Date) => new Date(d).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });
  const todayStr = new Date().toISOString().slice(0, 10);

  const tombolScan = "inline-flex items-center gap-1 rounded-full border border-dashed border-gray-300 bg-white px-2 py-0.5 text-[11px] font-bold text-gray-500 hover:border-primary hover:text-primary";

  // Daerah klub: lokasi kampanye; kalau kosong → kota terdekat dari koordinat lapangan.
  const KOTA: [string, number, number][] = [["Jogja", -7.8, 110.37], ["Solo", -7.57, 110.82], ["Semarang", -6.99, 110.42]];
  const daerah = (c: (typeof claims)[number]) =>
    c.campaign.location ||
    (c.lat != null && c.lng != null ? KOTA.reduce((a, b) => (Math.hypot(b[1] - c.lat!, b[2] - c.lng!) < Math.hypot(a[1] - c.lat!, a[2] - c.lng!) ? b : a))[0] : null);

  const ClaimRow = ({ c }: { c: (typeof claims)[number] }) => {
    const phase = phaseOf(c);
    const meta = PHASE_META[phase];
    const accepted = c.participants.filter((p) => p.status === "accepted").length;
    return (
      <div className="rounded-xl border p-4 text-sm">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap gap-1.5">
              <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-bold uppercase text-primary">{c.campaign.brand}</span>
              {daerah(c) && <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-bold uppercase text-sky-700">📍 {daerah(c)}</span>}
            </div>
            <p className="mt-1 font-bold text-gray-900">{c.campaign.title}</p>
            <p className="text-xs text-gray-500">{c.community.name} · @{c.community.instagram}</p>
          </div>
          <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold ${meta.chip}`}>
            <span className={`h-1.5 w-1.5 rounded-full ${meta.dot}`} />
            {meta.label}
          </span>
        </div>
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-500">
          <span>📅 {fmt(c.demoDate)}{c.time ? ` · ${c.time}${c.timeEnd ? `–${c.timeEnd}` : ""}` : ""}</span>
          <span>📍 {c.court}</span>
          <span>{c.quotaType === "open" ? `👥 Open · ${accepted}/${c.quota}` : `👥 Closed · ${c.quota}`}</span>
          <a href={`https://wa.me/${c.eventPicPhone}`} target="_blank" rel="noreferrer" className="font-semibold text-primary hover:underline">PIC: {displayPhone(c.eventPicPhone)} ↗</a>
        </div>
        {c.status === "accepted" && (
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {c.pickedUpAt ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-green-100 px-2 py-0.5 text-[11px] font-bold text-green-700">📦 Diambil {fmt(c.pickedUpAt)}</span>
            ) : (
              <form action={markPickedUp.bind(null, pickupToken(c.id))}>
                <ConfirmSubmit message={`Tandai produk demo ${c.community.name} sudah DIAMBIL (tanpa scan QR)?`} className={tombolScan}>📦 Belum diambil · Tandai diambil</ConfirmSubmit>
              </form>
            )}
            {c.pickedUpAt && (c.returnedAt ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-green-100 px-2 py-0.5 text-[11px] font-bold text-green-700">↩️ Dikembalikan {fmt(c.returnedAt)}</span>
            ) : (
              <form action={markReturned.bind(null, returnToken(c.id))}>
                <ConfirmSubmit message={`Tandai produk demo ${c.community.name} sudah DIKEMBALIKAN (tanpa scan QR)? WA terima kasih + link upload foto langsung terkirim.`} className={tombolScan}>↩️ Belum dikembalikan · Tandai kembali</ConfirmSubmit>
              </form>
            ))}
          </div>
        )}
        {c.returnedAt && (
          photos === null ? (
            <p className="mt-3 text-xs text-amber-700">Server foto (PC hub) tidak bisa dihubungi — foto dokumentasi belum bisa ditampilkan.</p>
          ) : photos[c.id]?.length ? (
            <DemoPhotosAdmin photos={photos[c.id]} baseName={`${slug(c.community.name)}-${new Date(c.demoDate).toISOString().slice(0, 10)}`} />
          ) : (
            <p className="mt-3 inline-flex rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-bold text-amber-800">📷 Belum upload foto dokumentasi</p>
          )
        )}
        <div className="mt-3 flex gap-2">
          {c.status === "pending" && (
            <>
              <form action={decideClaim.bind(null, c.id, "accepted")}>
                <SubmitButton className="rounded-full bg-primary px-4 py-1.5 text-xs font-bold text-white hover:bg-primaryDark">Terima</SubmitButton>
              </form>
              <form action={decideClaim.bind(null, c.id, "rejected")}>
                <SubmitButton className="rounded-full border px-4 py-1.5 text-xs font-semibold text-gray-600 hover:border-red-400 hover:text-red-600">Tolak</SubmitButton>
              </form>
            </>
          )}
          <form action={deleteClaim.bind(null, c.id)} className="ml-auto">
            <ConfirmSubmit message={`Hapus permanen demo ${c.community.name}? Peserta ikut terhapus & tidak bisa dikembalikan.`} className="rounded-full border px-4 py-1.5 text-xs font-semibold text-gray-500 hover:border-red-400 hover:text-red-600">Hapus</ConfirmSubmit>
          </form>
        </div>
      </div>
    );
  };

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <PageHeader title="Event Demo Produk" desc="Kampanye demo raket, klaim peserta, dan komunitas.">
        <Link href="/dashboard/stringing/reward" className={btnPrimary}><Icon name="scan" /> Scan QR</Link>
        <Link href="/event" target="_blank" rel="noreferrer" className={btn}><Icon name="external" /> Lihat landing</Link>
      </PageHeader>
        {/* Pengajuan demo dari komunitas (form Ajukan Demo di /event) */}
        {requests.length > 0 && (
          <div className="overflow-hidden rounded-2xl border border-lime-200 bg-white shadow-sm">
            <div className="flex items-center justify-between border-b border-lime-100 bg-lime-50/60 px-5 py-4">
              <h2 className="font-bold text-gray-900">Pengajuan demo komunitas</h2>
              <span className="text-xs font-semibold text-lime-700">{openReq} baru</span>
            </div>
            <ul className="divide-y">
              {requests.map((r) => (
                <li key={r.id} className={`flex flex-wrap items-center gap-3 px-5 py-3 ${r.status === "done" ? "opacity-50" : ""}`}>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-gray-900">{r.name} <span className="text-xs font-normal text-gray-400">· {r.city} · {fmt(r.createdAt)}</span></p>
                    <p className="text-sm text-gray-600"><span className="font-semibold text-primary">{r.brand}</span> — {r.kategori}</p>
                    {r.note && <p className="mt-0.5 text-xs text-gray-500">“{r.note}”</p>}
                    <a href={`https://wa.me/${r.waPhone}`} target="_blank" rel="noreferrer" className="text-xs text-primary hover:underline">WA 0{r.waPhone.replace(/^62/, "")} ↗</a>
                  </div>
                  <div className="flex gap-2">
                    <form action={setDemoRequest.bind(null, r.id, r.status === "done" ? "pending" : "done")}>
                      <SubmitButton className="rounded-full bg-primary px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-primaryDark">{r.status === "done" ? "Buka lagi" : "Selesai"}</SubmitButton>
                    </form>
                    <form action={setDemoRequest.bind(null, r.id, "delete")}>
                      <SubmitButton className="rounded-full border px-3.5 py-1.5 text-xs font-semibold text-gray-500 hover:border-red-400 hover:text-red-600">Hapus</SubmitButton>
                    </form>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Komunitas baru — perlu di-ACC */}
        {pendingCommunities.length > 0 && (
          <div className="overflow-hidden rounded-2xl border border-amber-200 bg-amber-50/50 shadow-sm">
            <div className="flex items-center justify-between border-b border-amber-100 px-5 py-4">
              <h2 className="font-bold text-gray-900">Komunitas baru — perlu disetujui</h2>
              <span className="text-xs font-semibold text-amber-600">{pendingCommunities.length} menunggu</span>
            </div>
            <ul className="divide-y divide-amber-100">
              {pendingCommunities.map((k) => (
                <li key={k.id} className="flex items-center gap-3 px-5 py-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-primaryDark to-primary">
                    {k.logo ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img loading="lazy" decoding="async" src={k.logo} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <span className="text-[10px] font-bold uppercase text-white">{k.name.slice(0, 3)}</span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium text-gray-900">{k.name}</p>
                    <p className="text-xs text-gray-500">
                      @{k.instagram} · <a href={`https://wa.me/${k.waPhone}`} target="_blank" rel="noreferrer" className="font-semibold text-primary hover:underline">{displayPhone(k.waPhone)} ↗</a>
                    </p>
                  </div>
                  <form action={decideCommunity.bind(null, k.id, "accepted")}>
                    <SubmitButton className="rounded-full bg-primary px-4 py-1.5 text-xs font-bold text-white hover:bg-primaryDark">Setujui</SubmitButton>
                  </form>
                  <form action={decideCommunity.bind(null, k.id, "rejected")}>
                    <SubmitButton className="rounded-full border px-4 py-1.5 text-xs font-semibold text-gray-600 hover:border-red-400 hover:text-red-600">Tolak</SubmitButton>
                  </form>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Komunitas terdaftar — kelola / hapus akun */}
        {otherCommunities.length > 0 && (
          <div className="overflow-hidden rounded-2xl border bg-white shadow-sm">
            <div className="flex items-center justify-between border-b px-5 py-4">
              <h2 className="font-bold text-gray-900">Komunitas terdaftar</h2>
              <span className="text-xs text-gray-400">{otherCommunities.length} akun</span>
            </div>
            <ul className="divide-y">
              {otherCommunities.map((k) => (
                <li key={k.id} className="flex items-center gap-3 px-5 py-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-primaryDark to-primary">
                    {k.logo ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img loading="lazy" decoding="async" src={k.logo} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <span className="text-[10px] font-bold uppercase text-white">{k.name.slice(0, 3)}</span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium text-gray-900">{k.name}</p>
                    <p className="text-xs text-gray-500">
                      @{k.instagram} · <a href={`https://wa.me/${k.waPhone}`} target="_blank" rel="noreferrer" className="font-semibold text-primary hover:underline">{displayPhone(k.waPhone)} ↗</a> · {k._count.claims} demo
                    </p>
                  </div>
                  {k.status === "rejected" && <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-bold text-gray-400">Ditolak</span>}
                  {k.status === "accepted" && (
                    <form action={loginAsCommunity.bind(null, k.id)}>
                      <SubmitButton className="rounded-full border border-primary/40 px-4 py-1.5 text-xs font-semibold text-primary hover:bg-primary/5">Login</SubmitButton>
                    </form>
                  )}
                  <form action={deleteCommunity.bind(null, k.id)}>
                    <ConfirmSubmit message={`Hapus akun ${k.name}? SEMUA demo & peserta komunitas ini ikut terhapus permanen.`} className="rounded-full border px-4 py-1.5 text-xs font-semibold text-gray-500 hover:border-red-400 hover:text-red-600">Hapus akun</ConfirmSubmit>
                  </form>
                </li>
              ))}
            </ul>
            <p className="border-t px-5 py-2.5 text-[11px] text-gray-400">Hapus akun otomatis menghapus semua demo &amp; peserta komunitas tsb.</p>
          </div>
        )}

        {/* Buat kampanye */}
        <details className="group overflow-hidden rounded-2xl border bg-white shadow-sm" open>
          <summary className="cursor-pointer px-5 py-4 font-bold text-gray-900">Buat kampanye demo</summary>
          <div className="border-t p-5">
            <form action={createCampaign} className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="label">Brand *</label>
                <input name="brand" required className="field" placeholder="Yonex" />
              </div>
              <div>
                <label className="label">Jenis produk didemokan *</label>
                <input name="productType" required className="field" placeholder="Raket Ezone 2026" />
              </div>
              <div className="sm:col-span-2">
                <label className="label">Judul *</label>
                <input name="title" required className="field" placeholder="Demo Raket Yonex Ezone Series 2026" />
              </div>
              <div>
                <label className="label">Lokasi</label>
                <select name="location" className="field">
                  <option value="">— Pilih lokasi —</option>
                  <option value="Jogja">Jogja</option>
                  <option value="Solo">Solo</option>
                  <option value="Semarang">Semarang</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="label">Deskripsi</label>
                <textarea name="description" rows={3} className="field" placeholder="Coba langsung raket terbaru Yonex..." />
              </div>
              <div className="sm:col-span-2">
                <label className="label">Banner (opsional, landscape ~2:1)</label>
                <input name="gambar" type="file" accept="image/*" className="text-sm" />
              </div>
              <p className="sm:col-span-2 text-xs text-gray-400">Periode tanggal diisi nanti saat ACC Brand.</p>
              <div className="sm:col-span-2">
                <SubmitButton className="btn-green">Buat kampanye</SubmitButton>
              </div>
            </form>
          </div>
        </details>

        {/* Daftar kampanye */}
        <div className="overflow-hidden rounded-2xl border bg-white shadow-sm">
          <div className="flex items-center justify-between border-b px-5 py-4">
            <h2 className="font-bold text-gray-900">Kampanye</h2>
            <span className="text-xs text-gray-400">{campaigns.length} kampanye</span>
          </div>
          {campaigns.length === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-gray-400">Belum ada kampanye.</p>
          ) : (
            <ul className="divide-y">
              {campaigns.map((c) => (
                <li key={c.id} className="px-5 py-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-gradient-to-br from-primaryDark to-primary">
                      {c.banner ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img loading="lazy" decoding="async" src={c.banner} alt="" className="h-full w-full object-cover" />
                      ) : (
                        <span className="text-[9px] font-bold uppercase text-white">{c.brand.slice(0, 4)}</span>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium text-gray-900">{c.title}</p>
                      <p className="text-xs text-gray-400">{c.brand}{c.location ? ` · ${c.location}` : ""}{c.startDate && c.endDate ? ` · ${fmt(c.startDate)}–${fmt(c.endDate)}` : " · periode belum diisi"}</p>
                    </div>
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${c.brandApproved ? "bg-green-100 text-green-700" : "bg-amber-100 text-amber-700"}`}>
                      {c.brandApproved ? "Now · ACC brand" : "Coming soon"}
                    </span>
                    {!c.isActive && <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-bold text-gray-400">Nonaktif</span>}
                    {c.brandApproved && (
                      <form action={unapproveCampaign.bind(null, c.id)}>
                        <button className="rounded-full bg-gray-400 px-3 py-1 text-xs font-semibold text-white hover:bg-gray-500">Batal ACC</button>
                      </form>
                    )}
                    <form action={toggleCampaign.bind(null, c.id)}>
                      <button className="rounded-full border px-3 py-1 text-xs font-semibold text-gray-600 hover:border-primary hover:text-primary">
                        {c.isActive ? "Sembunyikan" : "Tampilkan"}
                      </button>
                    </form>
                    <form action={deleteCampaign.bind(null, c.id)}>
                      <ConfirmSubmit message="Hapus kampanye ini? SEMUA demo komunitas & peserta di kampanye ini ikut terhapus permanen." className="rounded-full border px-3 py-1 text-xs font-semibold text-gray-500 hover:border-red-400 hover:text-red-600">Hapus</ConfirmSubmit>
                    </form>
                  </div>

                  {/* ACC Brand: isi periode dulu → masuk "Now" */}
                  {!c.brandApproved && (
                    <form action={approveCampaign} className="mt-2.5 flex flex-wrap items-end gap-2 rounded-xl bg-amber-50 p-2.5">
                      <input type="hidden" name="id" value={c.id} />
                      <div>
                        <span className="block text-[10px] font-semibold text-gray-500">Periode mulai</span>
                        <input name="startDate" type="date" required defaultValue={todayStr} className="rounded-lg border px-2 py-1 text-sm" />
                      </div>
                      <div>
                        <span className="block text-[10px] font-semibold text-gray-500">Periode selesai</span>
                        <input name="endDate" type="date" required className="rounded-lg border px-2 py-1 text-sm" />
                      </div>
                      <button className="rounded-full bg-primary px-4 py-1.5 text-xs font-bold text-white hover:bg-primaryDark">ACC Brand</button>
                    </form>
                  )}

                  {/* Edit kampanye */}
                  <details className="mt-2">
                    <summary className="inline-flex cursor-pointer list-none rounded-full border px-3 py-1 text-xs font-semibold text-gray-600 hover:border-primary hover:text-primary [&::-webkit-details-marker]:hidden">Edit kampanye</summary>
                    <form action={updateCampaign} className="mt-2 grid gap-2 rounded-xl bg-gray-50 p-3 sm:grid-cols-2">
                      <input type="hidden" name="id" value={c.id} />
                      <div>
                        <span className="block text-[10px] font-semibold text-gray-500">Brand *</span>
                        <input name="brand" required defaultValue={c.brand} className="field" />
                      </div>
                      <div>
                        <span className="block text-[10px] font-semibold text-gray-500">Jenis produk *</span>
                        <input name="productType" required defaultValue={c.productType} className="field" />
                      </div>
                      <div className="sm:col-span-2">
                        <span className="block text-[10px] font-semibold text-gray-500">Judul *</span>
                        <input name="title" required defaultValue={c.title} className="field" />
                      </div>
                      <div>
                        <span className="block text-[10px] font-semibold text-gray-500">Lokasi</span>
                        <select name="location" defaultValue={c.location ?? ""} className="field">
                  <option value="">— Pilih lokasi —</option>
                  <option value="Jogja">Jogja</option>
                  <option value="Solo">Solo</option>
                  <option value="Semarang">Semarang</option>
                </select>
                      </div>
                      <div className="sm:col-span-2">
                        <span className="block text-[10px] font-semibold text-gray-500">Deskripsi</span>
                        <textarea name="description" rows={3} defaultValue={c.description} className="field" />
                      </div>
                      <div>
                        <span className="block text-[10px] font-semibold text-gray-500">Periode mulai</span>
                        <input name="startDate" type="date" defaultValue={c.startDate ? c.startDate.toISOString().slice(0, 10) : ""} className="field" />
                      </div>
                      <div>
                        <span className="block text-[10px] font-semibold text-gray-500">Periode selesai</span>
                        <input name="endDate" type="date" defaultValue={c.endDate ? c.endDate.toISOString().slice(0, 10) : ""} className="field" />
                      </div>
                      <div className="sm:col-span-2">
                        <span className="block text-[10px] font-semibold text-gray-500">Ganti banner (opsional)</span>
                        <input name="gambar" type="file" accept="image/*" className="text-sm" />
                      </div>
                      <div className="sm:col-span-2">
                        <button className="rounded-full bg-primary px-4 py-1.5 text-xs font-bold text-white hover:bg-primaryDark">Simpan perubahan</button>
                      </div>
                    </form>
                  </details>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Klaim masuk */}
        <div className="overflow-hidden rounded-2xl border bg-white shadow-sm">
          <div className="flex items-center justify-between border-b px-5 py-4">
            <h2 className="font-bold text-gray-900">Pengajuan demo komunitas</h2>
            <span className="text-xs text-gray-400">{pendingClaims.length} menunggu</span>
          </div>
          <div className="space-y-3 p-5">
            {claims.length === 0 ? (
              <p className="py-6 text-center text-sm text-gray-400">Belum ada pengajuan.</p>
            ) : (
              <>
                {pendingClaims.map((c) => <ClaimRow key={c.id} c={c} />)}
                {otherClaims.map((c) => <ClaimRow key={c.id} c={c} />)}
              </>
            )}
          </div>
        </div>
    </div>
  );
}
