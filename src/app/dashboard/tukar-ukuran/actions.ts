"use server";

import { revalidatePath } from "next/cache";
import { can, isAuthed } from "@/lib/auth";
import { kirimPengganti, terimaBarangLama, tolakTukar } from "@/lib/tukar-ukuran";

const jaga = () => {
  if (!isAuthed() || !can("pesanan")) throw new Error("Tidak diizinkan.");
};
const selesai = (e: string | null) => {
  revalidatePath("/dashboard/tukar-ukuran");
  return e;
};

export async function adminTerimaTukar(id: string) {
  jaga();
  return selesai(await terimaBarangLama(id));
}
export async function adminKirimTukar(id: string, resi: string, kurir: string) {
  jaga();
  return selesai(await kirimPengganti(id, resi, kurir));
}
export async function adminTolakTukar(id: string, alasan: string) {
  jaga();
  return selesai(await tolakTukar(id, alasan));
}
