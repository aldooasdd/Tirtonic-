import { prisma } from "@/lib/prisma";
import { claimsOwingPhoto } from "@/lib/demo-photos";
import { sendWa } from "@/lib/wa";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

// Cron harian: demo yang produknya sudah kembali tapi foto dokumentasi belum diupload → WA pengingat ke komunitas + PIC acara.
// Hub (server foto) mati → claimsOwingPhoto kosong → tidak ada WA (hindari salah tagih). Diamankan CRON_SECRET.
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get("authorization") !== `Bearer ${secret}`) return new Response("Unauthorized", { status: 401 });

  const returned = await prisma.demoClaim.findMany({
    where: { returnedAt: { not: null } },
    select: {
      id: true, returnedAt: true, eventPicPhone: true,
      campaign: { select: { brand: true, productType: true } },
      community: { select: { name: true, waPhone: true } },
      participants: { where: { status: "accepted" }, select: { id: true } },
    },
  });
  const owing = await claimsOwingPhoto(returned);
  const site = (process.env.NEXT_PUBLIC_SITE_URL || "https://tirtonic.com").replace(/\/$/, "");
  let terkirim = 0;
  for (const c of owing) {
    const hari = Math.max(1, Math.floor((Date.now() - c.returnedAt!.getTime()) / 864e5));
    const peserta = c.participants.length ? `\n\n${c.participants.length} peserta baru dapat voucher Rp 50.000 setelah foto diupload.` : "";
    const pesan = `Halo ${c.community.name} 👋\n\nPengingat: foto dokumentasi demo ${c.campaign.brand} ${c.campaign.productType} belum diupload (produk sudah kembali ${hari} hari lalu).\n\nUpload di dashboard komunitas:\n${site}/komunitas${peserta}\n\n(Foto wajib diupload sebelum bisa klaim demo berikutnya.)`;
    for (const to of new Set([c.community.waPhone, c.eventPicPhone])) if (await sendWa(to, pesan)) terkirim++;
  }
  return Response.json({ ok: true, belumUpload: owing.length, terkirim });
}
