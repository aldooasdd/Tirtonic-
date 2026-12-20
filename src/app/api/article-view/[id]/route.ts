import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

// Tambah 1 view artikel (beacon dari halaman artikel yang di-cache ISR) → sidebar "Paling banyak dibaca".
export async function POST(_req: Request, { params }: { params: { id: string } }) {
  await prisma.article.update({ where: { id: params.id }, data: { views: { increment: 1 } } }).catch(() => {});
  return new Response(null, { status: 204 });
}
