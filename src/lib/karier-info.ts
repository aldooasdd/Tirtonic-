// Teks lowongan /career (aman dipakai di client). Bank soal + kunci ada di lib/karier.ts (server-only).
// TODO HR: nilai [kurung siku] di dokumen Karier belum diisi (cabang per lowongan, benefit, batas balasan, email).

export const CABANG = ["Jogja", "Solo", "Semarang"] as const;

export type Posisi = {
  slug: string;
  judul: string;
  divisi: string;
  tipe: string;
  cabang: readonly string[]; // TODO HR: cabang per lowongan belum dikirim → sementara semua cabang
  intro: string;
  tugas: string[];
  syarat: string[];
  plus: string[];
  portofolio?: boolean; // tampilkan isian portofolio PDF (opsional)
  kuota?: number | null; // maks. pelamar (null = tanpa batas)
  pelamar?: number; // jumlah lamaran masuk (diisi lib/lowongan)
  batas?: string; // batas lamar, mis. "2026-12-31". TODO HR: belum ditentukan → "sampai posisi terisi"
};

export const POSISI: Posisi[] = [
  {
    slug: "sales",
    judul: "Sales Associate",
    divisi: "Sales",
    tipe: "Penuh waktu",
    cabang: CABANG,
    intro: "Anda akan menjadi wajah Tirtonic di toko: menyambut customer, membantu mereka memilih perlengkapan yang tepat, dan memastikan setiap kunjungan berkesan.",
    tugas: [
      "Melayani dan memberi rekomendasi produk sesuai kebutuhan customer",
      "Mencatat transaksi dan data member Tirtonic Ace di sistem",
      "Menjaga kerapian display dan stok di toko",
      "Membantu stock opname dan penerimaan barang",
      "Mencapai target penjualan toko",
    ],
    syarat: [
      "Pendidikan minimal SMA/SMK atau sederajat",
      "Komunikatif, ramah, dan senang melayani",
      "Teliti dalam menghitung dan mencatat transaksi",
      "Bersedia bekerja dengan sistem shift, termasuk akhir pekan",
      "Mampu menggunakan smartphone dan aplikasi kasir",
    ],
    plus: ["Bermain tenis atau olahraga raket", "Pengalaman di retail olahraga atau fashion"],
  },
  {
    slug: "stringer",
    judul: "Stringer",
    divisi: "Stringing",
    tipe: "Penuh waktu",
    cabang: CABANG,
    intro: "Anda memegang layanan inti Tirtonic: memastikan setiap raket dipasang senar dengan rapi, tepat, dan sesuai kebutuhan pemainnya.",
    tugas: [
      "Memasang senar raket sesuai jenis senar dan tension yang diminta",
      "Memeriksa kondisi raket (rangka, grommet, grip) sebelum dikerjakan",
      "Memberi saran senar dan tension kepada customer",
      "Mengelola antrean stringing di sistem Tirtonic Hub",
      "Menjaga dan merawat mesin stringing",
    ],
    syarat: [
      "Berpengalaman memasang senar raket tenis", // TODO HR: lama pengalaman minimal [1] tahun
      "Teliti, rapi, dan tepat waktu",
      "Mampu menjelaskan karakter senar kepada customer",
      "Bersedia mengikuti tes praktik stringing",
    ],
    plus: ["Sertifikasi stringer (misalnya GRSA atau sejenisnya)", "Bermain tenis secara aktif"],
  },
  {
    slug: "order",
    judul: "Order Specialist",
    divisi: "Online",
    tipe: "Penuh waktu",
    cabang: CABANG,
    intro: "Anda memastikan setiap pesanan dari website, Shopee, dan Tokopedia sampai ke customer dengan cepat dan tepat.",
    tugas: [
      "Memproses pesanan online dan memverifikasi pembayaran",
      "Menyiapkan, mengecek, dan mengemas barang",
      "Menginput resi dan memantau status pengiriman",
      "Menangani retur, komplain, dan pre-order (DP dan pelunasan)",
      "Berkoordinasi dengan tim gudang dan cabang",
    ],
    syarat: [
      "Pendidikan minimal SMA/SMK atau sederajat",
      "Sangat teliti dan terorganisir",
      "Terbiasa menggunakan marketplace dan spreadsheet",
      "Mampu bekerja dengan target waktu",
    ],
    plus: ["Pengalaman sebagai admin online shop"],
  },
  {
    slug: "media",
    judul: "Content Creator",
    divisi: "Media & Konten",
    tipe: "Penuh waktu / Freelance",
    cabang: CABANG,
    intro: "Anda yang bercerita tentang Tirtonic: dari peluncuran raket terbaru, proses stringing, sampai keseruan Demo Day bersama komunitas.",
    tugas: [
      "Membuat konten foto dan video untuk Instagram, TikTok, dan website",
      "Menulis caption dan artikel untuk tirtonic.com",
      "Meliput event, Demo Day, dan Exclusive Launch",
      "Mengelola kalender konten bersama tim",
    ],
    syarat: [
      "Mahir mengambil foto dan video menggunakan kamera atau smartphone",
      "Mampu mengedit video pendek (CapCut, Premiere, atau sejenisnya)",
      "Kreatif dan mengikuti tren media sosial",
    ],
    plus: ["Memahami dasar SEO", "Tertarik pada dunia tenis", "Melampirkan portofolio foto, video, atau desain"],
    portofolio: true,
  },
  {
    // Teks Finance belum ada di dokumen Karier → disusun dari isi bank soal Finance. TODO HR: cek.
    slug: "finance",
    judul: "Finance Staff",
    divisi: "Finance",
    tipe: "Penuh waktu",
    cabang: CABANG,
    intro: "Anda menjaga angka Tirtonic tetap rapi dan bisa dipercaya: dari kas cabang, pembayaran supplier, sampai laporan keuangan bulanan.",
    tugas: [
      "Mencatat transaksi pembelian, penjualan, utang, dan uang muka pelanggan",
      "Memeriksa closing kasir dan rekonsiliasi kas setiap cabang",
      "Memverifikasi pengajuan pembelian beserta bukti pendukungnya",
      "Memastikan data Tirtonic Hub tersinkron dengan Accurate",
      "Menyusun laporan penjualan dan keuangan per cabang",
    ],
    syarat: [
      "Latar belakang pendidikan akuntansi atau keuangan",
      "Memahami dasar pencatatan akuntansi",
      "Terbiasa menggunakan Excel (SUMIFS, pivot, dan sejenisnya)",
      "Sangat teliti dan dapat menjaga kerahasiaan data",
    ],
    plus: ["Pengalaman menggunakan Accurate", "Pengalaman di perusahaan retail"],
  },
];

export const posisiBySlug = (s: string) => POSISI.find((p) => p.slug === s);

export const BENEFIT: { judul: string; isi: string; ikon: string }[] = [
  { judul: "Gaji pokok", isi: "Penghasilan tetap yang dibayarkan setiap bulan.", ikon: "gaji" },
  { judul: "Tunjangan kerja", isi: "Tambahan penghasilan di luar gaji pokok.", ikon: "tunjangan" },
  { judul: "Bonus", isi: "Apresiasi untuk kinerja dan pencapaian target.", ikon: "bonus" },
  { judul: "THR", isi: "Tunjangan Hari Raya setiap tahun.", ikon: "thr" },
  { judul: "Liburan", isi: "Waktu rehat untuk mengisi ulang energi.", ikon: "libur" },
  { judul: "Diskon karyawan", isi: "Potongan harga untuk produk dan jasa stringing.", ikon: "diskon" },
];

export const DURASI_MENIT = 15;
