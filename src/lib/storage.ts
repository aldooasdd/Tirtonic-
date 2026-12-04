import { createClient } from "@supabase/supabase-js";

// Server-only Supabase client for uploading to Storage (service role key).
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const bucket = process.env.SUPABASE_STORAGE_BUCKET || "tirtonic";

export const storageConfigured = Boolean(url && key);

const client = storageConfigured ? createClient(url!, key!) : null;

/** Uploads a File to the public bucket and returns its public URL. */
export async function uploadFile(file: File, folder: string): Promise<string> {
  if (!client) throw new Error("Supabase Storage belum dikonfigurasi (cek .env).");
  const ext = file.name.split(".").pop() || "bin";
  const path = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const { error } = await client.storage
    .from(bucket)
    .upload(path, file, { contentType: file.type, upsert: false });
  if (error) throw new Error(`Upload gagal: ${error.message}`);
  const { data } = client.storage.from(bucket).getPublicUrl(path);
  return data.publicUrl;
}

/** Downloads an external image URL and re-uploads it to the bucket; returns public URL. */
export async function uploadFromUrl(url: string, folder: string): Promise<string> {
  if (!client) throw new Error("Supabase Storage belum dikonfigurasi (cek .env).");
  const res = await fetch(url, { signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`Gagal unduh gambar (HTTP ${res.status})`);
  const type = res.headers.get("content-type") || "image/jpeg";
  const buf = Buffer.from(await res.arrayBuffer());
  const ext = (type.split("/")[1] || "jpg").split(";")[0];
  const path = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const { error } = await client.storage.from(bucket).upload(path, buf, { contentType: type, upsert: false });
  if (error) throw new Error(`Upload gagal: ${error.message}`);
  return client.storage.from(bucket).getPublicUrl(path).data.publicUrl;
}

// Bucket PRIVAT untuk CV pelamar (data pribadi, UU PDP): tak ada URL publik, HR buka via signed URL.
const PRIVAT = "karier";
let privatSiap = false;

export async function uploadPrivat(file: File, folder: string): Promise<string> {
  if (!client) throw new Error("Supabase Storage belum dikonfigurasi (cek .env).");
  if (!privatSiap) {
    await client.storage.createBucket(PRIVAT, { public: false }).catch(() => null); // sudah ada → error, abaikan
    privatSiap = true;
  }
  const ext = (file.name.split(".").pop() || "pdf").toLowerCase().replace(/[^a-z0-9]/g, "");
  const path = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 10)}.${ext}`;
  const { error } = await client.storage.from(PRIVAT).upload(path, file, { contentType: file.type, upsert: false });
  if (error) throw new Error(`Upload gagal: ${error.message}`);
  return path;
}

/** Link sementara (default 1 jam) untuk file di bucket privat. */
export async function urlPrivat(path: string, detik = 3600): Promise<string | null> {
  if (!client) return null;
  const { data } = await client.storage.from(PRIVAT).createSignedUrl(path, detik);
  return data?.signedUrl ?? null;
}

export async function hapusPrivat(path: string) {
  await client?.storage.from(PRIVAT).remove([path]);
}
