import "server-only";
import type { Jalur, SoalPublik } from "@/lib/karier";

// Assessment karakter (sejak Des 2026): semua pilihan situasi, TIDAK ada jawaban benar.
// Tiap pilihan punya label sifat (sifat) — hanya untuk AI di Tirtonichub, tidak dikirim ke pelamar.
// Bagian K = karakter umum (semua posisi), P = situasi khas posisi. Urutan soal & pilihan diacak per pelamar.
// ponytail: soal di kode. Editor soal di Tirtonichub kalau HR sering ganti.

type Opsi = { t: string; sifat: string };
type Soal = { id: string; q: string; opsi: Opsi[] };

const s = (id: string, q: string, ...opsi: [string, string][]): Soal => ({ id, q, opsi: opsi.map(([t, sifat]) => ({ t, sifat })) });

const UMUM: Soal[] = [
  s("K1", "Toko sedang ramai dan rekan Anda kewalahan, padahal tugas Anda sendiri belum selesai. Apa yang Anda lakukan?",
    ["Bantu rekan dulu, tugas saya kerjakan setelahnya", "kolaboratif"],
    ["Selesaikan tugas saya dulu supaya tidak berantakan", "fokus, terstruktur"],
    ["Tanya atasan mana yang harus didahulukan", "patuh prosedur, hati-hati"],
    ["Bagi waktu: bantu sebentar, lalu kembali ke tugas saya", "fleksibel, multitasking"]),
  s("K2", "Anda diberi tugas baru yang belum pernah Anda kerjakan. Langkah pertama Anda?",
    ["Langsung coba sambil belajar dari kesalahan", "berani mencoba, cepat"],
    ["Cari panduan atau contoh dulu, baru mulai", "terstruktur, teliti"],
    ["Minta orang yang berpengalaman menunjukkan caranya", "kolaboratif, mau belajar"],
    ["Pikirkan dulu cara yang paling efisien", "analitis, perencana"]),
  s("K3", "Atasan menegur pekerjaan Anda di depan rekan kerja. Reaksi Anda?",
    ["Terima, lalu perbaiki secepatnya", "menerima kritik, tenang"],
    ["Jelaskan alasan saya saat itu juga", "tegas, membela diri"],
    ["Diam dulu, lalu bicara empat mata setelahnya", "tenang, menjaga hubungan"],
    ["Merasa kurang nyaman, tapi tetap lanjut bekerja", "sensitif, tahan banting"]),
  s("K4", "Hari libur Anda, atasan menghubungi karena ada pekerjaan mendesak. Anda…",
    ["Langsung membantu, pekerjaan lebih penting", "berdedikasi tinggi"],
    ["Bantu bila memang tidak ada orang lain", "bertanggung jawab, punya batas"],
    ["Beri arahan lewat telepon tanpa datang", "solutif, menjaga batas"],
    ["Minta dibahas saat saya masuk kerja", "menjaga keseimbangan kerja-hidup"]),
  s("K5", "Mana yang paling menggambarkan cara Anda bekerja?",
    ["Cepat dan gesit, detail menyusul", "cepat"],
    ["Pelan tapi rapi dan minim kesalahan", "teliti"],
    ["Mengikuti alur kerja yang sudah ditetapkan", "patuh prosedur"],
    ["Mencari cara baru agar lebih baik", "inovatif"]),
  s("K6", "Rekan kerja melakukan kesalahan yang berdampak pada pekerjaan Anda. Anda…",
    ["Bicarakan langsung dengan dia baik-baik", "komunikatif, asertif"],
    ["Perbaiki sendiri tanpa memperpanjang masalah", "menghindari konflik, solutif"],
    ["Laporkan ke atasan supaya tidak terulang", "patuh aturan"],
    ["Bantu dia memperbaiki sambil menjelaskan", "membimbing, kolaboratif"]),
  s("K7", "Target bulan ini terasa berat. Apa yang Anda lakukan?",
    ["Pecah jadi target harian dan pantau tiap hari", "terstruktur, disiplin"],
    ["Kerja lebih keras dan lebih lama", "pekerja keras"],
    ["Cari ide atau cara baru untuk mengejarnya", "kreatif, inisiatif"],
    ["Diskusikan dengan tim strateginya", "kolaboratif"]),
  s("K8", "Dalam tim, peran apa yang paling sering Anda ambil?",
    ["Pemimpin yang mengatur pembagian kerja", "memimpin"],
    ["Pelaksana yang menyelesaikan bagian saya dengan baik", "andal"],
    ["Pemberi ide dan masukan", "kreatif"],
    ["Penengah saat ada perbedaan pendapat", "diplomatis, empati"]),
  s("K9", "Anda menemukan kesalahan kecil di laporan yang sudah dikirim ke atasan. Anda…",
    ["Segera memberi tahu dan mengirim perbaikan", "jujur, teliti"],
    ["Perbaiki di laporan berikutnya", "praktis"],
    ["Cek ulang dulu apakah dampaknya besar", "hati-hati, analitis"],
    ["Tanya rekan apakah perlu dilaporkan", "ragu-ragu, kolaboratif"]),
  s("K10", "Apa yang paling membuat Anda semangat bekerja?",
    ["Bonus dan penghasilan", "termotivasi materi"],
    ["Belajar hal baru dan berkembang", "termotivasi belajar"],
    ["Suasana tim yang menyenangkan", "termotivasi hubungan"],
    ["Hasil kerja yang diakui", "termotivasi pengakuan"]),
  s("K11", "Ada aturan baru di toko yang menurut Anda kurang efektif. Anda…",
    ["Tetap jalankan sambil memberi usulan ke atasan", "patuh, konstruktif"],
    ["Jalankan saja, atasan pasti punya alasan", "patuh"],
    ["Jalankan dengan cara saya yang lebih efektif", "mandiri, kurang patuh"],
    ["Ajak rekan membahasnya dulu", "kolaboratif, kritis"]),
  s("K12", "Bagaimana Anda mengisi waktu saat toko sepi?",
    ["Merapikan display dan mengecek stok", "proaktif"],
    ["Mempelajari produk baru", "mau belajar"],
    ["Menunggu arahan atasan", "pasif, patuh"],
    ["Menghubungi customer atau membuat konten promosi", "inisiatif, berorientasi penjualan"]),
];

const POSISI: Record<Jalur, Soal[]> = {
  sales: [
    s("P1", "Customer melihat-lihat raket tapi diam saja. Anda…",
      ["Sapa dan tanya kebutuhannya", "proaktif, ramah"],
      ["Biarkan dulu, dekati kalau dia terlihat bingung", "sabar, membaca situasi"],
      ["Tawarkan produk yang sedang promo", "berorientasi penjualan"],
      ["Tunggu sampai dia bertanya", "pasif"]),
    s("P2", "Customer menawar harga di bawah harga yang berlaku. Anda…",
      ["Jelaskan nilai produknya, harga tetap", "tegas, persuasif"],
      ["Tawarkan bonus kecil sebagai ganti potongan", "kreatif, negosiator"],
      ["Tanya atasan apakah boleh diskon", "patuh prosedur"],
      ["Tawarkan produk lain yang lebih murah", "solutif"]),
    s("P3", "Customer marah karena produk yang dicari kosong. Anda…",
      ["Minta maaf dan tawarkan pre-order", "empati, solutif"],
      ["Tawarkan produk alternatif yang setara", "berorientasi penjualan"],
      ["Cek stok di cabang lain", "inisiatif"],
      ["Jelaskan alasan stok kosong dengan tenang", "tenang, informatif"]),
    s("P4", "Customer bertanya tentang produk yang Anda belum paham. Anda…",
      ["Jujur bilang belum tahu, lalu cari tahu", "jujur"],
      ["Jelaskan sebisanya dari yang saya tahu", "percaya diri, berisiko"],
      ["Panggil rekan yang lebih paham", "kolaboratif"],
      ["Cek spesifikasi di internet bersama customer", "solutif, terbuka"]),
    s("P5", "Customer lama membeli lagi. Anda…",
      ["Sapa dengan nama dan ingat belanjaan sebelumnya", "membangun hubungan"],
      ["Layani seperti customer lain", "netral, profesional"],
      ["Tawarkan program member dan poin", "berorientasi penjualan"],
      ["Tanya pengalaman dengan produk sebelumnya", "peduli, ingin tahu"]),
    s("P6", "Target harian toko belum tercapai menjelang tutup. Anda…",
      ["Hubungi customer lama lewat WhatsApp", "proaktif, gigih"],
      ["Tidak apa-apa, besok dikejar lagi", "santai"],
      ["Tawarkan bundling ke customer yang datang", "kreatif, berorientasi penjualan"],
      ["Evaluasi penyebabnya bersama tim", "analitis, kolaboratif"]),
  ],
  stringer: [
    s("P1", "Antrean stringing menumpuk dan customer menunggu. Anda…",
      ["Kerjakan lebih cepat dari biasanya", "cepat, berisiko"],
      ["Tetap dengan tempo biasa agar hasil rapi", "teliti, konsisten"],
      ["Beri tahu customer perkiraan waktu selesai", "komunikatif"],
      ["Prioritaskan yang dijanjikan lebih awal", "terstruktur"]),
    s("P2", "Customer meminta tension yang menurut Anda tidak cocok untuknya. Anda…",
      ["Ikuti permintaannya", "mengutamakan customer"],
      ["Beri saran dulu, keputusan tetap di customer", "konsultatif"],
      ["Tolak dan pasang sesuai saran saya", "tegas, kaku"],
      ["Jelaskan risikonya lalu catat persetujuannya", "teliti, profesional"]),
    s("P3", "Senar putus saat Anda memasangnya. Anda…",
      ["Ganti dengan senar baru tanpa membebani customer", "bertanggung jawab"],
      ["Laporkan ke atasan dulu", "patuh prosedur"],
      ["Cari tahu dulu penyebabnya", "analitis"],
      ["Hubungi customer untuk opsi senar lain", "komunikatif"]),
    s("P4", "Anda melihat retak halus pada frame raket sebelum mulai stringing. Anda…",
      ["Hentikan dan hubungi customer", "teliti, jujur"],
      ["Tetap pasang dengan tension rendah", "berisiko"],
      ["Tanya rekan atau atasan dulu", "hati-hati"],
      ["Foto sebagai bukti lalu diskusikan dengan customer", "teliti, profesional"]),
    s("P5", "Ada metode stringing baru yang belum Anda kuasai. Anda…",
      ["Pelajari sendiri lewat video dan latihan", "mandiri, mau belajar"],
      ["Tunggu ada pelatihan dari toko", "pasif"],
      ["Belajar dari stringer lain", "kolaboratif"],
      ["Tetap pakai metode yang sudah terbukti", "konservatif"]),
    s("P6", "Customer mengeluh senarnya cepat kendor. Anda…",
      ["Cek dulu catatan pemasangannya", "teliti, analitis"],
      ["Tawarkan pasang ulang", "mengutamakan customer"],
      ["Jelaskan bahwa senar memang bisa kendor", "informatif"],
      ["Sarankan jenis senar atau tension lain", "konsultatif"]),
  ],
  order: [
    s("P1", "Ada 50 pesanan online yang harus dikirim hari ini. Anda mulai dari…",
      ["Yang paling lama masuk", "terstruktur"],
      ["Yang ekspedisinya paling cepat dijemput", "efisien"],
      ["Yang paling mudah dikemas dulu", "cepat"],
      ["Membuat daftar prioritas dulu", "perencana"]),
    s("P2", "Barang di sistem tercatat ada, tapi di rak tidak ada. Anda…",
      ["Cari dulu di gudang dan cabang lain", "gigih, teliti"],
      ["Langsung kabari customer", "komunikatif, jujur"],
      ["Laporkan ke atasan", "patuh prosedur"],
      ["Telusuri catatan keluar-masuk barang", "analitis"]),
    s("P3", "Customer komplain paketnya belum sampai. Anda…",
      ["Lacak resi lalu kabari customer", "solutif, cepat"],
      ["Minta customer menunggu dulu", "pasif"],
      ["Hubungi pihak ekspedisi", "proaktif"],
      ["Minta maaf dan pantau sampai paket diterima", "empati, bertanggung jawab"]),
    s("P4", "Anda salah mengirim ukuran barang. Anda…",
      ["Segera hubungi customer dan atur penukaran", "bertanggung jawab"],
      ["Tunggu customer menghubungi", "pasif"],
      ["Laporkan ke atasan dulu", "patuh"],
      ["Cari penyebabnya agar tidak terulang", "analitis, belajar"]),
    s("P5", "Customer bertanya di chat tengah malam. Anda…",
      ["Balas besok saat jam kerja", "menjaga batas"],
      ["Balas singkat bahwa akan diproses besok", "responsif"],
      ["Balas lengkap saat itu juga", "berdedikasi"],
      ["Siapkan balasan otomatis", "efisien, sistematis"]),
    s("P6", "Pekerjaan pengemasan terasa berulang dan monoton. Anda…",
      ["Cari cara agar lebih cepat", "inovatif"],
      ["Tetap kerjakan dengan teliti", "konsisten"],
      ["Bergantian tugas dengan rekan", "kolaboratif"],
      ["Kerjakan sambil mendengarkan musik", "santai"]),
  ],
  media: [
    s("P1", "Brief konten dari atasan kurang jelas. Anda…",
      ["Tanya detail sebelum mulai", "komunikatif, teliti"],
      ["Buat dulu versi saya, lalu minta masukan", "inisiatif, cepat"],
      ["Cari referensi sendiri", "mandiri"],
      ["Buat dua sampai tiga alternatif", "kreatif, rajin"]),
    s("P2", "Konten Anda sepi penonton. Anda…",
      ["Analisis datanya untuk konten berikutnya", "analitis"],
      ["Coba format yang berbeda", "eksperimental"],
      ["Tetap konsisten dengan gaya saya", "konsisten, idealis"],
      ["Minta pendapat tim", "kolaboratif"]),
    s("P3", "Ada tren viral yang tidak berhubungan dengan tenis. Anda…",
      ["Kaitkan dengan produk Tirtonic", "kreatif, oportunis"],
      ["Lewati, tidak relevan", "fokus"],
      ["Ikut tren apa adanya", "spontan"],
      ["Diskusikan dulu dengan atasan", "hati-hati"]),
    s("P4", "Ada komentar negatif di postingan toko. Anda…",
      ["Balas dengan sopan dan tawarkan solusi", "tenang, solutif"],
      ["Hapus komentarnya", "menghindari konflik"],
      ["Laporkan ke atasan", "patuh"],
      ["Abaikan saja", "pasif"]),
    s("P5", "Deadline konten mepet bersamaan dengan acara toko. Anda…",
      ["Liput acara sekaligus jadikan konten", "efisien, kreatif"],
      ["Selesaikan konten dulu, acara menyusul", "terstruktur"],
      ["Minta tenggat diundur", "realistis"],
      ["Lembur agar keduanya selesai", "pekerja keras"]),
    s("P6", "Gaya visual mana yang paling Anda sukai?",
      ["Rapi, bersih, dan konsisten", "terstruktur"],
      ["Berani dan penuh warna", "ekspresif"],
      ["Natural, apa adanya", "autentik"],
      ["Mengikuti tren saat ini", "adaptif"]),
  ],
  finance: [
    s("P1", "Kas kurang Rp20.000 saat tutup toko. Anda…",
      ["Telusuri transaksi hari itu sampai ketemu", "teliti, gigih"],
      ["Laporkan apa adanya", "jujur, patuh"],
      ["Tutup dengan uang pribadi agar tidak repot", "menghindari masalah"],
      ["Cek dengan kasir yang bertugas", "kolaboratif"]),
    s("P2", "Atasan meminta laporan cepat, tapi datanya belum lengkap. Anda…",
      ["Kirim yang ada dengan catatan kekurangannya", "transparan, cepat"],
      ["Tunggu sampai datanya lengkap", "perfeksionis"],
      ["Isi dengan estimasi sementara", "praktis, berisiko"],
      ["Jelaskan kendalanya dan tawarkan waktu baru", "komunikatif"]),
    s("P3", "Rekan meminta Anda mencatat pengeluaran tanpa nota. Anda…",
      ["Tolak sampai ada bukti", "tegas, berintegritas"],
      ["Catat dengan keterangan 'tanpa nota'", "fleksibel, transparan"],
      ["Tanya atasan dulu", "patuh prosedur"],
      ["Catat saja karena percaya pada rekan", "percaya, berisiko"]),
    s("P4", "Tugas harian Anda paling sering berulang. Anda…",
      ["Buat template atau rumus agar otomatis", "efisien, inovatif"],
      ["Kerjakan manual agar terkontrol", "hati-hati"],
      ["Ikuti cara yang sudah ada", "patuh"],
      ["Usulkan sistem baru ke atasan", "inisiatif"]),
    s("P5", "Ada selisih stok dengan catatan penjualan. Anda…",
      ["Cocokkan per transaksi", "teliti, analitis"],
      ["Minta stock opname ulang", "sistematis"],
      ["Laporkan selisihnya ke atasan", "patuh"],
      ["Cari pola penyebabnya", "analitis"]),
    s("P6", "Data keuangan bersifat rahasia. Teman dekat Anda bertanya gaji karyawan lain. Anda…",
      ["Tolak dengan sopan", "berintegritas"],
      ["Alihkan pembicaraan", "diplomatis"],
      ["Beri gambaran kasar tanpa angka", "kurang menjaga rahasia"],
      ["Ingatkan bahwa itu rahasia perusahaan", "tegas"]),
  ],
};

const soalUntuk = (j: Jalur) => [...UMUM, ...POSISI[j]];

/** Tanda pelamar memakai assessment karakter (id soal K../P..), bukan bank soal lama (A..E). */
export const isKarakter = (jw: unknown) => !!jw && typeof jw === "object" && Object.keys(jw).some((k) => /^[KP]\d/.test(k));

// Acak deterministik per pelamar (reload = urutan sama).
function rng(seed: string) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909)) >>> 0) / 4294967296;
}
function acak<T>(a: T[], r: () => number) {
  const x = [...a];
  for (let i = x.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [x[i], x[j]] = [x[j], x[i]];
  }
  return x;
}

/** Soal untuk pelamar: tanpa label sifat. K dulu lalu P, urutan & pilihan diacak. Kunci pilihan = indeks asli (a–d). */
export function tesKarakter(j: Jalur, seed: string): SoalPublik[] {
  const r = rng(seed);
  return (["K", "P"] as const).flatMap((bag) =>
    acak(soalUntuk(j).filter((q) => q.id.startsWith(bag)), r).map((q) => ({
      id: q.id,
      bagian: bag as SoalPublik["bagian"],
      q: q.q,
      opsi: acak(q.opsi.map((o, i) => ({ k: "abcd"[i], t: o.t })), r),
    })),
  );
}

/** Jawaban valid saja (id milik jalur ini + pilihan a–d). */
export function saringKarakter(j: Jalur, masuk: Record<string, unknown>) {
  const jw: Record<string, string> = {};
  for (const q of soalUntuk(j)) {
    const v = masuk?.[q.id];
    if (typeof v === "string" && /^[a-d]$/.test(v) && q.opsi["abcd".indexOf(v)]) jw[q.id] = v;
  }
  return jw;
}

/** Untuk HR & AI: soal, pilihan yang diambil, label sifatnya, dan pilihan lain. */
export function rincianKarakter(j: Jalur, jw: Record<string, unknown>) {
  return soalUntuk(j).map((q) => {
    const i = "abcd".indexOf(String(jw[q.id] ?? ""));
    return { id: q.id, bagian: q.id[0], q: q.q, jawab: i >= 0 ? q.opsi[i].t : null, sifat: i >= 0 ? q.opsi[i].sifat : null, opsi: q.opsi.map((o) => o.t) };
  });
}
