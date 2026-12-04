import Link from "next/link";
import Footer from "@/components/Footer";

export const metadata = {
  title: "Syarat & Ketentuan — Tirtonic Tennis Store",
  description: "Ketentuan belanja di tirtonic.com dan toko Tirtonic: pemesanan, harga, pembayaran, pengiriman, pre-order, tukar ukuran, Ace Points, dan layanan stringing.",
};

const WA_CR = "https://wa.me/6285111455113";

function Bagian({ judul, children }: { judul: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-bold text-gray-900">{judul}</h2>
      {children}
    </section>
  );
}

const Daftar = ({ isi }: { isi: React.ReactNode[] }) => (
  <ul className="list-disc space-y-1.5 pl-5">
    {isi.map((x, i) => <li key={i}>{x}</li>)}
  </ul>
);

const L = (href: string, t: string) => <Link href={href} className="font-semibold text-primary hover:underline">{t}</Link>;

export default function SyaratKetentuanPage() {
  return (
    <>
      <div className="bg-gradient-to-br from-primaryDark to-primary px-4 py-16 text-center text-white">
        <p className="text-xs font-semibold uppercase tracking-widest text-white/70">Tirtonic Tennis Store</p>
        <h1 className="mt-2 text-3xl font-black sm:text-5xl">Syarat &amp; Ketentuan</h1>
        <p className="mx-auto mt-3 max-w-xl text-sm text-white/80">Berlaku untuk pembelian di tirtonic.com dan toko Tirtonic Jogja, Solo, dan Semarang</p>
      </div>

      <div className="mx-auto max-w-3xl space-y-9 px-4 py-10 text-[15px] leading-relaxed text-gray-700">
        <p className="rounded-2xl bg-primary/5 p-5 text-gray-800">
          Situs tirtonic.com dikelola oleh <strong>PT Tirtonic Global Indonesia</strong>. Dengan berbelanja atau menggunakan layanan kami, Anda dianggap telah membaca dan menyetujui ketentuan di bawah ini.
        </p>

        <Bagian judul="Pemesanan">
          <Daftar isi={[
            "Pesanan dibuat dengan mengisi nama, nomor WhatsApp aktif, dan alamat pengiriman yang benar. Nomor WhatsApp dipakai untuk konfirmasi pesanan, info pengiriman, dan riwayat belanja Anda.",
            "Pesanan dianggap sah setelah pembayaran kami terima.",
            "Kami berhak membatalkan pesanan apabila stok habis, terjadi kesalahan harga yang jelas, atau ditemukan indikasi penyalahgunaan. Jika pesanan sudah dibayar, dana dikembalikan penuh.",
          ]} />
        </Bagian>

        <Bagian judul="Harga dan Promo">
          <Daftar isi={[
            "Harga tercantum dalam Rupiah dan dapat berubah sewaktu-waktu. Harga yang berlaku adalah harga saat pesanan dibuat.",
            "Kupon hanya dapat digunakan sesuai ketentuan masing-masing kupon (produk, kategori, minimal belanja, dan masa berlaku), tidak dapat diuangkan.",
            "Produk dalam program Final Sale atau Buy 1 Get 1 berlaku selama persediaan ada dan tidak dapat dikembalikan, kecuali cacat atau salah kirim.",
          ]} />
        </Bagian>

        <Bagian judul="Pembayaran">
          <Daftar isi={[
            "Pembayaran online diproses melalui gerbang pembayaran resmi (Midtrans atau DOKU). Kami tidak menyimpan data kartu Anda.",
            "Pesanan yang belum dibayar dalam 60 menit dibatalkan otomatis. Anda dapat membuat pesanan baru jika masih ingin membeli.",
            "Tim Tirtonic tidak pernah meminta transfer ke rekening pribadi. Abaikan permintaan pembayaran di luar halaman pembayaran resmi kami.",
          ]} />
        </Bagian>

        <Bagian judul="Pengiriman dan Ambil di Toko">
          <Daftar isi={[
            "Pengiriman menggunakan JNE, J&T, atau Lion Parcel. Ongkos kirim dihitung saat checkout berdasarkan alamat dan berat paket.",
            "Pesanan dikirim 1–2 hari kerja setelah pembayaran diterima. Nomor resi dikirim lewat WhatsApp dan dapat dilacak di halaman riwayat pesanan.",
            "Estimasi waktu tiba mengikuti kurir. Keterlambatan dari pihak kurir di luar kendali kami, namun kami akan membantu menindaklanjutinya.",
            "Pilihan Ambil di Toko tersedia di cabang Jogja, Solo, dan Semarang. Ambil pesanan setelah ada konfirmasi siap diambil, dengan menunjukkan nomor pesanan.",
            "Pastikan alamat dan nomor penerima benar. Biaya kirim ulang akibat alamat yang salah ditanggung pembeli.",
          ]} />
        </Bagian>

        <Bagian judul="Pre-Order">
          <Daftar isi={[
            "Produk pre-order dipesan dengan uang muka (DP) minimal Rp100.000. Sisa pembayaran dilunasi setelah produk tersedia.",
            "Kami mengirim tagihan pelunasan lewat WhatsApp. Batas pelunasan adalah 7 hari sejak produk dinyatakan tersedia.",
            "Jika pelunasan tidak diterima sampai batas waktu, reservasi dibatalkan dan DP dikonversi menjadi voucher belanja yang berlaku 3 bulan. DP tidak dikembalikan dalam bentuk uang.",
            "Estimasi kedatangan produk pre-order dapat berubah mengikuti distributor. Kami akan mengabari setiap perubahan.",
          ]} />
        </Bagian>

        <Bagian judul="Pengembalian dan Tukar Ukuran">
          <p>Pengembalian produk diatur dalam {L("/kebijakan-pengembalian", "Kebijakan Pengembalian")}. Ringkasnya untuk tukar ukuran pesanan online:</p>
          <Daftar isi={[
            "Tukar ukuran atau varian diajukan dari halaman riwayat pesanan, paling lambat 3 hari setelah pesanan berstatus Diterima.",
            "Produk pengganti harus dari kategori yang sama. Jika lebih mahal, Anda membayar selisihnya. Jika lebih murah, sisa nilai tidak dikembalikan.",
            "Ongkos kirim produk pengganti kami tanggung. Produk pengganti dikirim setelah produk lama kami terima dan lolos pemeriksaan.",
          ]} />
        </Bagian>

        <Bagian judul="Ace Points">
          <Daftar isi={[
            "Setiap transaksi di tirtonic.com yang sudah dibayar dan transaksi di toko Tirtonic dengan nomor WhatsApp tercatat mendapatkan Ace Points, dihitung mulai 1 November 2026.",
            "1 Ace Point bernilai Rp1.000 dan dapat ditukar menjadi potongan belanja atau jasa. Jumlah poin per transaksi mengikuti tingkat kartu member Anda.",
            "Tingkat kartu ditentukan dari total belanja 12 bulan terakhir. Rincian ada di halaman riwayat member Anda.",
            "Poin tidak dapat diuangkan atau dipindahkan ke nomor lain. Pesanan yang dibatalkan tidak mendapatkan poin.",
            "Kami berhak menyesuaikan program Ace Points dan membatalkan poin yang diperoleh dengan cara curang.",
          ]} />
        </Bagian>

        <Bagian judul="Layanan Stringing">
          <Daftar isi={[
            "Pemasangan senar mengikuti jenis senar dan tension yang Anda pilih saat memesan. Pastikan pilihan Anda sudah benar sebelum dikonfirmasi.",
            "Raket yang sudah dipasang senar, atau dipesan dengan pilihan senar dan tension, dianggap produk custom dan tidak dapat dikembalikan.",
            "Senar dapat putus karena pemakaian atau kondisi frame. Senar yang putus setelah raket diambil bukan merupakan cacat layanan.",
          ]} />
        </Bagian>

        <Bagian judul="Keaslian dan Informasi Produk">
          <Daftar isi={[
            "Semua produk yang kami jual adalah produk asli dari distributor resmi.",
            "Foto, warna, dan spesifikasi kami tampilkan seakurat mungkin. Perbedaan kecil warna karena layar perangkat bukan termasuk cacat produk.",
            "Garansi pabrikan, jika ada, mengikuti ketentuan masing-masing merek.",
          ]} />
        </Bagian>

        <Bagian judul="Data Pribadi">
          <p>Nama, nomor WhatsApp, dan alamat Anda hanya kami gunakan untuk memproses pesanan, pengiriman, layanan stringing, Ace Points, dan informasi terkait pesanan. Data tidak kami jual atau berikan kepada pihak lain, kecuali kepada kurir dan penyedia pembayaran sejauh diperlukan untuk menyelesaikan pesanan.</p>
        </Bagian>

        <Bagian judul="Perubahan Ketentuan">
          <p>Ketentuan ini dapat kami perbarui sewaktu-waktu. Versi terbaru selalu tersedia di halaman ini dan berlaku sejak ditampilkan.</p>
        </Bagian>

        <Bagian judul="Hubungi Kami">
          <p>Pertanyaan atau keluhan dapat disampaikan ke tim Client Relations melalui <a href={WA_CR} target="_blank" rel="noreferrer" className="font-semibold text-primary hover:underline">WhatsApp</a>, atau datang langsung ke toko Tirtonic terdekat. Lihat juga halaman {L("/contact", "Kontak")}.</p>
        </Bagian>
      </div>
      <Footer />
    </>
  );
}
