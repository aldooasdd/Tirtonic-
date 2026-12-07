"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { normalizePhone } from "@/lib/string-finder/phone";
import { uploadPrivat } from "@/lib/storage";
import { CABANG } from "@/lib/karier-info";
import { lowonganBySlug, penuh } from "@/lib/lowongan";
import { jalur, type Jawaban } from "@/lib/karier";
import { saringKarakter } from "@/lib/karakter";

const MAX_CV = 2 * 1024 * 1024;
const s = (f: FormData, k: string, max = 200) => String(f.get(k) ?? "").trim().slice(0, max);

/** Formulir lamaran. Posisi "talent" = talent pool (tanpa assessment). */
export async function lamar(_: unknown, f: FormData): Promise<{ error: string } | undefined> {
  if (s(f, "situs")) return { error: "Gagal mengirim." }; // honeypot bot
  const posisi = s(f, "posisi");
  const p = posisi === "talent" ? null : await lowonganBySlug(posisi);
  if (posisi !== "talent" && !p) return { error: "Posisi tidak ditemukan." };
  if (p && penuh(p)) return { error: "Maaf, kuota pelamar untuk posisi ini sudah penuh." };

  const nama = s(f, "nama", 100);
  const telepon = normalizePhone(s(f, "telepon", 30));
  const email = s(f, "email", 120).toLowerCase();
  const cabang = s(f, "cabang", 30);
  const porto = f.get("portofolio");
  const pesan = s(f, "pesan", 1000) || null;
  const cv = f.get("cv");

  if (nama.length < 3) return { error: "Isi nama lengkap Anda." };
  if (!telepon) return { error: "Nomor WhatsApp tidak valid." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "Email tidak valid." };
  if (!(CABANG as readonly string[]).includes(cabang)) return { error: "Pilih cabang." };
  const adaPorto = porto instanceof File && porto.size > 0;
  if (adaPorto && porto.size > MAX_CV) return { error: "Ukuran portofolio maksimal 2 MB." };
  if (adaPorto && porto.type !== "application/pdf" && !porto.name.toLowerCase().endsWith(".pdf")) return { error: "Portofolio harus berformat PDF." };
  if (!(cv instanceof File) || cv.size === 0) return { error: "Unggah CV Anda (PDF)." };
  if (cv.size > MAX_CV) return { error: "Ukuran CV maksimal 2 MB." };
  if (cv.type !== "application/pdf" && !cv.name.toLowerCase().endsWith(".pdf")) return { error: "CV harus berformat PDF." };
  if (f.get("setuju") !== "on") return { error: "Centang persetujuan penyimpanan data." };

  // Satu kali assessment per pelamar per posisi (12 bln). Belum selesai → lanjutkan tes yang sama.
  if (posisi !== "talent") {
    const ada = await prisma.pelamar.findFirst({
      where: { telepon, posisi, createdAt: { gte: new Date(Date.now() - 365 * 86_400_000) } },
      orderBy: { createdAt: "desc" },
    });
    if (ada?.selesaiAt) return { error: "Nomor ini sudah melamar posisi ini. Kami akan menghubungi Anda lewat WhatsApp atau email." };
    if (ada) redirect(`/career/tes/${ada.id}`);
  }

  let cvPath: string;
  let portofolio: string | null = null; // path PDF di bucket privat
  try {
    cvPath = await uploadPrivat(cv, `cv/${posisi}`);
    if (adaPorto) portofolio = await uploadPrivat(porto, `portofolio/${posisi}`);
  } catch {
    return { error: "File gagal diunggah. Coba lagi beberapa saat." };
  }

  const baru = await prisma.pelamar.create({
    data: { posisi, jalur: p?.jalur ?? null, nama, telepon, email, cabang, cvPath, portofolio, pesan, setujuAt: new Date(), ...(posisi === "talent" ? { selesaiAt: new Date() } : {}) },
  });
  if (p) revalidatePath("/career"), revalidatePath(`/career/${p.slug}`); // jumlah pelamar / kuota
  redirect(posisi === "talent" ? "/career/terkirim" : `/career/tes/${baru.id}`);
}

/** Kirim jawaban assessment. Hanya id soal milik pelamar ini yang disimpan; skor dihitung di server. */
export async function kirimTes(id: string, masuk: Jawaban): Promise<{ error?: string }> {
  const p = await prisma.pelamar.findUnique({ where: { id } });
  const j = p && jalur(p.jalur ?? p.posisi);
  if (!p || !j) return { error: "Lamaran tidak ditemukan." };
  if (p.selesaiAt) return {};

  // Assessment karakter: tidak ada jawaban benar → tanpa skor di sini; AI Tirtonichub yang menilai.
  const jw: Jawaban = saringKarakter(j, masuk);
  await prisma.pelamar.update({ where: { id }, data: { jawaban: jw, selesaiAt: new Date() } });
  await kabariHub(id);
  return {};
}

// Tirtonichub menjalankan analisis AI (lonceng HR). Gagal → diam: HR bisa klik "Analisis AI" manual.
async function kabariHub(id: string) {
  const base = process.env.TIRTONICHUB_POINTS_URL;
  const secret = process.env.POINTS_API_SECRET;
  if (!base || !secret) return;
  await fetch(`${new URL(base).origin}/api/web/pelamar`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-points-secret": secret },
    body: JSON.stringify({ id }),
    signal: AbortSignal.timeout(5000),
  }).catch(() => null);
}
