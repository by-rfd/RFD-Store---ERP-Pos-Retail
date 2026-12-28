export interface ManualSubItem {
  name: string;
  roles: string;
  purpose: string;
  steps: string[];
  tip?: string;
}

export interface ManualSubGroup {
  heading: string;
  items: ManualSubItem[];
}

export type ManualDiagramKey =
  | 'workflow_overview'
  | 'pos_interface'
  | 'multi_unit_flow'
  | 'shelf_tag_real'
  | 'receipt_invoice_real'
  | 'web_order_flow'
  | 'offline_security_flow';

export interface ManualChapter {
  number: string;
  title: string;
  subtitle: string;
  overview: string;
  diagram?: {
    key: ManualDiagramKey;
    caption: string;
  };
  secondaryDiagram?: {
    key: ManualDiagramKey;
    caption: string;
  };
  subgroups: ManualSubGroup[];
}

export const MANUAL_CHAPTERS: ManualChapter[] = [
  {
    number: 'BAB 1',
    title: 'Navigasi Utama & Kasir Cepat (POS)',
    subtitle: 'Ringkasan Bisnis, Pencarian Menu, Kasir POS, dan Pergantian Operator',
    overview:
      'Menu utama berada di bilah samping kiri (sidebar) dan selalu siap diakses dari PC, laptop, maupun HP. Gunakan kotak pencarian menu (Ctrl+K) untuk berpindah halaman dalam hitungan detik.',
    diagram: {
      key: 'workflow_overview',
      caption: 'Gambar 1. Peta alur operasional lengkap minimarket dari kulakan hingga laporan Owner.',
    },
    secondaryDiagram: {
      key: 'pos_interface',
      caption: 'Gambar 2. Ilustrasi alur layar Kasir (POS) beserta pintasan keyboard utama.',
    },
    subgroups: [
      {
        heading: 'AKSES CEPAT',
        items: [
          {
            name: 'Ringkasan Bisnis (Dashboard)',
            roles: 'Semua Role',
            purpose: 'Memantau kondisi toko secara real-time: omset harian/bulanan, jumlah transaksi, laba kotor, stok menipis, piutang/hutang, serta grafik penjualan.',
            steps: [
              'Buka menu Ringkasan Bisnis di bagian paling atas sidebar.',
              'Gunakan filter cabang (jika memiliki lebih dari satu cabang) untuk memantau kinerja toko.',
              'Periksa kartu peringatan Stok Menipis agar segera dilakukan pemesanan ulang (PO/Pembelian).',
              'Saat baru mencoba aplikasi kosong, tombol Isi Data Contoh dapat digunakan untuk simulasi.',
            ],
            tip: 'Cek Ringkasan Bisnis setiap pagi dan malam hari setelah tutup kasir.',
          },
          {
            name: '+ Penjualan Baru (Kasir POS)',
            roles: 'Owner, Admin, Kasir',
            purpose: 'Halaman utama kasir untuk melayani transaksi cepat, scan barcode, multi-satuan (Pcs/Dus), diskon, poin member, pembayaran campuran (Split Payment), dan cetak struk.',
            steps: [
              'Klik tombol biru-pink + Penjualan Baru (POS) atau tekan F2 untuk fokus ke kotak scan barcode.',
              'Scan barcode produk atau ketik nama barang untuk memasukkan ke keranjang belanja.',
              'Ubah jumlah (Qty) atau pilih satuan (mis. Pcs, Pack, Dus). Harga dan pengurangan stok menyesuaikan otomatis.',
              'Opsional: pilih Pelanggan/Member untuk mengumpulkan R-Poin atau memakai harga grosir/member.',
              'Tekan F8/F9 atau klik Bayar, pilih Tunai / QRIS / Transfer / Debit / Piutang (tempo) atau Split Payment.',
              'Klik Simpan & Cetak Struk. Anda juga dapat langsung klik Kirim WhatsApp untuk nota digital.',
            ],
            tip: 'Pintasan cepat: F2 (Cari/Scan Barcode), F4 (Cek Harga Cepat), F8/F9 (Proses Bayar).',
          },
          {
            name: 'Pencarian Menu (Ctrl+K) & Ganti Operator',
            roles: 'Semua Role',
            purpose: 'Mencari menu tertentu dengan cepat tanpa membuka folder satu per satu, serta berpindah akun Kasir/Admin/Owner di satu komputer yang sama.',
            steps: [
              'Tekan Ctrl+K (atau klik kotak Cari menu...) lalu ketik nama menu, mis. "Opname" atau "Laba Rugi".',
              'Untuk ganti shift kasir, klik tombol Ganti di pojok kiri bawah sidebar, lalu masukkan username & password/PIN operator.',
              'Owner dapat kembali ke akses penuh kapan saja lewat tombol Kembali ke Pemilik Utama (Owner).',
            ],
          },
        ],
      },
    ],
  },
  {
    number: 'BAB 2',
    title: 'Master Data',
    subtitle: 'Pengelolaan Barang, Multi-Satuan, Pelanggan, Supplier, Barcode, Kas & Biaya',
    overview:
      'Semua transaksi toko bergantung pada kerapian Master Data. Pastikan satuan terkecil barang, konversi dus/pack, kategori, dan lokasi rak (planogram) diisi benar sejak awal.',
    diagram: {
      key: 'multi_unit_flow',
      caption: 'Gambar 3. Skema konversi Multi-Satuan (belanja & jual per Dus, stok otomatis dihitung dalam Pcs).',
    },
    secondaryDiagram: {
      key: 'shelf_tag_real',
      caption: 'Gambar 4. Contoh desain Label Harga Rak (Promo Kuning & Normal Putih) beserta SKU, Barcode & Planogram.',
    },
    subgroups: [
      {
        heading: 'DATA UTAMA',
        items: [
          {
            name: 'Barang (Produk & Stok)',
            roles: 'Owner, Admin, Gudang',
            purpose: 'Mengelola daftar seluruh produk toko, SKU/barcode, harga beli (HPP), harga jual eceran & grosir, multi-satuan, stok minimum, lokasi rak, dan foto produk.',
            steps: [
              'Buka Master → Barang lalu klik Tambah Barang Baru (atau gunakan Import Excel untuk input banyak sekaligus).',
              'Isi Nama Barang, Kategori, Satuan Dasar terkecil (mis. Pcs/Btl), Harga Beli, dan Harga Jual eceran.',
              'Untuk jual dus & eceran: isi bagian Multi-Satuan (mis. Satuan: Dus, Isi: 40, Harga Jual Dus: Rp 118.000).',
              'Atur Lokasi Rak (Planogram) dan batas Stok Minimum untuk peringatan habis.',
              'Klik Simpan. Produk langsung muncul di Kasir POS, Pembelian, dan Website Order.',
            ],
            tip: 'Selalu gunakan satuan terkecil yang benar-benar bisa dijual eceran sebagai Satuan Dasar.',
          },
          {
            name: 'Pelanggan',
            roles: 'Owner, Admin, Kasir',
            purpose: 'Menyimpan database pelanggan umum/member/grosir beserta diskon khusus, nomor WhatsApp, total R-Poin, dan saldo piutang.',
            steps: [
              'Buka Master → Pelanggan → klik Tambah Pelanggan.',
              'Isi Nama, No. HP/WA, Alamat, dan Tipe (Umum / Member / Grosir).',
              'Opsional: isi Diskon (%) khusus member agar otomatis terpotong di Kasir POS.',
            ],
          },
          {
            name: 'Akun Pelanggan',
            roles: 'Owner, Admin, Kasir',
            purpose: 'Mengelola akun member yang terhubung dengan Website Order online sehingga pembeli bisa melihat histori belanja, E-Receipt, dan poin dari HP.',
            steps: [
              'Buka Master → Akun Pelanggan.',
              'Klik Tambah / Aktifkan Akun untuk mendaftarkan nomor HP atau email pelanggan member.',
              'Bagikan kode member atau tautan Website Order kepada pelanggan.',
            ],
          },
          {
            name: 'Supplier',
            roles: 'Owner, Admin, Gudang',
            purpose: 'Menyimpan kontak distributor/pemasok barang, alamat gudang, nomor telepon sales, dan memantau total hutang toko ke setiap supplier.',
            steps: [
              'Buka Master → Supplier → klik Tambah Supplier.',
              'Isi Kode, Nama Supplier, No. Telepon, dan Alamat lengkap.',
              'Supplier ini nantinya dapat dipilih saat membuat PO maupun transaksi Pembelian.',
            ],
          },
          {
            name: 'Cetak Barcode & Planogram',
            roles: 'Owner, Admin, Gudang',
            purpose: 'Mencetak stiker barcode produk (thermal roll) maupun Label Harga Rak (Promo Kuning & Normal Putih) lengkap dengan kode barang/barcode, planogram, dan tanggal cetak.',
            steps: [
              'Buka Master → Cetak Barcode.',
              'Pilih jenis label: Label Rak (Promo/Normal) atau Roll Barcode produk.',
              'Klik tombol Atur Planogram di pojok atas untuk mengisi/memperbarui lokasi rak barang secara massal.',
              'Pilih barang satu per satu atau banyak sekaligus, atur jumlah cetak, lalu klik Preview & Cetak / Unduh PDF.',
              'Opsional: aktifkan Sandi Harga Pokok untuk menyamarkan angka modal di label dengan kode huruf.',
            ],
            tip: 'Label rak dirancang presisi rasio 90 × 54 mm (font Inter) sehingga aman dicetak 2–3 kolom tanpa teks bertumpuk.',
          },
        ],
      },
      {
        heading: 'OPERASIONAL',
        items: [
          {
            name: 'Kas',
            roles: 'Owner, Admin',
            purpose: 'Daftar akun kas dan rekening bank toko (contoh: Kas Laci Toko, Kas Brankas, QRIS/E-Wallet, Rekening Bank BCA/BRI/Seabank).',
            steps: [
              'Buka Master → Kas → Tambah Akun Kas/Bank baru.',
              'Masukkan Nama Akun, Jenis (Tunai/Bank/E-Wallet), Nomor Rekening, dan Saldo Awal.',
            ],
          },
          {
            name: 'Biaya',
            roles: 'Owner, Admin',
            purpose: 'Kategori biaya operasional toko (listrik, air, sewa kios, plastik kresek, internet, transportasi, dll.) agar tercatat rapi di laporan Laba Rugi.',
            steps: [
              'Buka Master → Biaya → Tambah Kategori Biaya.',
              'Gunakan kategori tersebut saat menginput pengeluaran di menu Back Office / Akuntan Kas Keluar.',
            ],
          },
          {
            name: 'Lainnya (Kategori, Satuan, Jasa, Sales, Karyawan)',
            roles: 'Owner, Admin, Gudang',
            purpose: 'Pusat pengelolaan data pendukung: Kategori Barang, Satuan Produk (Pcs/Pack/Dus/Kg), Data Jasa (fotokopi/servis), Data Sales & Komisi, dan Daftar Karyawan.',
            steps: [
              'Buka Master → Lainnya lalu pilih sub-tab yang dibutuhkan (Kategori, Satuan, Jasa, Sales, Karyawan, dll.).',
              'Tambahkan satuan atau kategori sebelum mengimpor data barang massal dari Excel.',
            ],
          },
        ],
      },
    ],
  },
  {
    number: 'BAB 3',
    title: 'Transaksi',
    subtitle: 'Pembelian, Penjualan, Tutup Kasir, Website Order, Hutang/Piutang, Retur & Layanan Tambahan',
    overview:
      'Seluruh aktivitas keluar-masuk uang dan barang dicatat di kelompok menu Transaksi. Setiap transaksi keuangan terhubung otomatis ke stok, arus kas, dan jurnal akuntansi.',
    diagram: {
      key: 'receipt_invoice_real',
      caption: 'Gambar 5. Contoh hasil cetak Struk Thermal Kasir (kiri) dan Faktur Penjualan A4 formal (kanan).',
    },
    secondaryDiagram: {
      key: 'web_order_flow',
      caption: 'Gambar 6. Alur pesanan pelanggan melalui Website Order hingga notifikasi & ACC kasir.',
    },
    subgroups: [
      {
        heading: 'UTAMA',
        items: [
          {
            name: 'Pembelian',
            roles: 'Owner, Admin, Gudang',
            purpose: 'Mencatat kulakan barang dari supplier (tunai, transfer, atau tempo/hutang). Otomatis menambah stok dan memperbarui harga modal (HPP).',
            steps: [
              'Buka Transaksi → Pembelian → klik Tambah Pembelian Baru.',
              'Pilih Supplier, tanggal faktur, dan metode pembayaran (Tunai / Transfer / Hutang).',
              'Masukkan barang yang dibeli; Anda dapat memilih satuan Dus atau Pcs sesuai nota supplier.',
              'Klik Simpan. Sistem otomatis mengonversi stok ke satuan dasar terkecil dan menambah saldo gudang.',
            ],
          },
          {
            name: 'Penjualan',
            roles: 'Owner, Admin, Kasir',
            purpose: 'Melihat riwayat seluruh transaksi penjualan/nota kasir, cetak ulang struk thermal atau faktur A4, kirim E-Receipt WhatsApp, maupun proses retur cepat.',
            steps: [
              'Buka Transaksi → Penjualan.',
              'Cari transaksi berdasarkan nomor nota, tanggal, pelanggan, atau status lunas/belum lunas.',
              'Klik ikon Lihat Struk untuk cetak ulang, unduh PDF Faktur A4, atau kirim lewat WhatsApp.',
            ],
          },
          {
            name: 'Tutup Kasir (Shift)',
            roles: 'Owner, Admin, Kasir',
            purpose: 'Rekonsiliasi uang tunai laci saat pergantian shift atau tutup toko. Membandingkan uang fisik dengan catatan penjualan sistem.',
            steps: [
              'Saat mulai jaga, buka shift dan masukkan Modal Awal (uang kembalian di laci).',
              'Saat selesai jaga, buka Transaksi → Tutup Kasir (Shift).',
              'Hitung uang fisik di laci lalu masukkan angkanya; sistem langsung menghitung selisih (kurang/lebih).',
              'Simpan dan cetak laporan ringkasan tutup kasir.',
            ],
          },
          {
            name: 'Pesanan Penjualan (SO)',
            roles: 'Owner, Admin, Kasir',
            purpose: 'Mencatat pesanan awal pelanggan/reseller sebelum barang dikirim dan dibuatkan nota penjualan akhir.',
            steps: [
              'Buat SO baru, pilih pelanggan, barang, dan DP (jika ada).',
              'Saat barang siap diserahkan, klik Konversi ke Penjualan agar otomatis menjadi faktur dan memotong stok.',
            ],
          },
          {
            name: 'Tukar Tambah (Trade-In)',
            roles: 'Owner, Admin, Kasir',
            purpose: 'Mencatat transaksi pelanggan menukar barang lama dengan barang baru sekaligus menghitung selisih bayar.',
            steps: [
              'Input nilai taksiran barang lama yang masuk dan produk baru yang diambil pelanggan.',
              'Sistem menghitung selisih tagihan akhir yang harus dibayar.',
            ],
          },
          {
            name: 'Data Pengiriman',
            roles: 'Owner, Admin, Kasir, Gudang',
            purpose: 'Melacak status pengiriman pesanan ke alamat pelanggan (kurir toko atau ekspedisi) lengkap dengan nomor resi.',
            steps: [
              'Tambahkan pengiriman baru dari nomor nota, isi alamat tujuan, kurir/resi, dan perbarui status hingga Terkirim.',
            ],
          },
          {
            name: 'Pengiriman PO (Purchase Order)',
            roles: 'Owner, Admin, Gudang',
            purpose: 'Membuat surat pemesanan barang ke supplier sebelum barang fisik benar-benar tiba di toko.',
            steps: [
              'Buat PO baru beserta estimasi jumlah barang dan supplier tujuan.',
              'Ketika barang tiba, buka PO tersebut dan klik Terima / Konversi ke Pembelian agar stok langsung bertambah.',
            ],
          },
          {
            name: 'Website Order',
            roles: 'Owner, Admin, Kasir',
            purpose: 'Etalase toko online mandiri untuk pelanggan memesan dari HP. Dilengkapi pengelola foto produk (manual & AI bila server Node.js aktif), pengaturan ongkir, QRIS, serta notifikasi pesanan masuk real-time.',
            steps: [
              'Buka Transaksi → Website Order → masuk tab Setup Website untuk mengatur banner, rekening/QRIS, dan foto produk.',
              'Bagikan tautan/QR Website Order ke WhatsApp pelanggan atau cetak di struk.',
              'Ketika pesanan baru masuk, kasir mendengar bunyi notifikasi dan dapat mengecek bukti transfer/QRIS lalu klik ACC.',
              'Klik Muat ke Kasir (POS) untuk menyelesaikan nota dan cetak struk pengantaran.',
            ],
            tip: 'Fitur cari foto produk otomatis via AI memerlukan environment server Node.js & GEMINI_API_KEY di sisi server; pada hosting statis biasa Anda tetap dapat upload foto manual.',
          },
        ],
      },
      {
        heading: 'PERAKITAN & KONSINYASI',
        items: [
          {
            name: 'Pesanan Perakitan & Proses Perakitan Jadi',
            roles: 'Owner, Admin, Gudang',
            purpose: 'Untuk usaha paket sembako/parcel/rakitan (BOM): mencatat pesanan rakit, memotong stok bahan penyusun, dan menambah stok produk paket jadi.',
            steps: [
              'Buat Pesanan Perakitan beserta daftar bahan (mis. Sirup + Biskuit + Kardus).',
              'Setelah selesai dirakit, buka Proses Perakitan & Jadi untuk menyelesaikan dan memindahkan stok otomatis.',
            ],
          },
          {
            name: 'Konsinyasi Masuk & Konsinyasi Keluar',
            roles: 'Owner, Admin, Gudang / Kasir',
            purpose: 'Mengelola barang titipan dari pihak lain (Masuk) atau barang toko yang dititipkan ke mitra/warung lain (Keluar) lengkap dengan pelacakan laku & retur.',
            steps: [
              'Catat daftar barang titipan beserta harga setor dan jumlah awal.',
              'Saat jatuh tempo, rekap jumlah terjual dan sisa retur lalu lakukan penyelesaian pembayaran.',
            ],
          },
        ],
      },
      {
        heading: 'KEUANGAN (HUTANG, PIUTANG & ANGSURAN)',
        items: [
          {
            name: 'Bayar Hutang',
            roles: 'Owner, Admin',
            purpose: 'Mencatat pelunasan atau cicilan faktur pembelian tempo ke supplier.',
            steps: [
              'Buka Transaksi → Bayar Hutang.',
              'Pilih faktur/supplier yang belum lunas, klik Bayar, masukkan nominal & metode (Tunai/Transfer/QRIS).',
              'Saldo hutang supplier dan arus kas keluar otomatis terupdate.',
            ],
          },
          {
            name: 'Terima Piutang',
            roles: 'Owner, Admin, Kasir',
            purpose: 'Mencatat penerimaan pembayaran/cicilan dari pelanggan yang berbelanja secara tempo/kasbon.',
            steps: [
              'Buka Transaksi → Terima Piutang.',
              'Pilih nama pelanggan/faktur belum lunas, masukkan nominal bayar, dan simpan bukti pembayaran.',
            ],
          },
          {
            name: 'Pembayaran Angsuran',
            roles: 'Owner, Admin, Kasir',
            purpose: 'Mengelola jadwal cicilan bertahap (jatuh tempo bulanan/mingguan) beserta status lunas tiap termin.',
            steps: [
              'Pilih data angsuran pelanggan, catat pembayaran termin berjalan, lalu cetak tanda terima.',
            ],
          },
        ],
      },
      {
        heading: 'RETUR',
        items: [
          {
            name: 'Return Pembelian',
            roles: 'Owner, Admin, Gudang',
            purpose: 'Mengembalikan barang rusak/kadaluarsa ke supplier; otomatis mengurangi stok gudang dan menyesuaikan kas/hutang.',
            steps: ['Pilih nomor pembelian asal, tentukan barang & qty retur, alasan, dan metode refund/potong hutang.'],
          },
          {
            name: 'Terima Return',
            roles: 'Owner, Admin, Gudang',
            purpose: 'Pencatatan penerimaan kembali fisik barang retur atau tukar barang dari proses pengiriman/mitra.',
            steps: ['Pilih referensi retur terkait lalu konfirmasi jumlah fisik barang yang diterima kembali.'],
          },
          {
            name: 'Return Penjualan',
            roles: 'Owner, Admin, Kasir',
            purpose: 'Menerima pengembalian barang dari pelanggan; otomatis mengembalikan stok ke toko dan mencatat pengembalian dana/potong saldo.',
            steps: ['Pilih nota penjualan pelanggan, pilih item & qty retur, isi alasan retur, lalu simpan.'],
          },
        ],
      },
      {
        heading: 'GIRO',
        items: [
          {
            name: 'Giro In & Giro Out',
            roles: 'Owner, Admin',
            purpose: 'Mencatat pembayaran menggunakan cek/bilyet giro yang diterima dari pelanggan (In) maupun dikeluarkan ke supplier (Out) hingga tanggal jatuh tempo pencairan.',
            steps: ['Catat nomor giro, nama bank, nominal, dan tanggal jatuh tempo; ubah status menjadi Cair/Tolak saat kliring.'],
          },
        ],
      },
      {
        heading: 'LAINNYA',
        items: [
          {
            name: 'Servis Barang',
            roles: 'Owner, Admin, Kasir',
            purpose: 'Mencatat antrean perbaikan/servis barang pelanggan lengkap dengan keluhan, teknisi, sparepart, status proses, dan biaya.',
            steps: ['Input data pelanggan, jenis barang, keluhan, dan ubah status dari Diterima → Diproses → Selesai → Diambil.'],
          },
          {
            name: 'RFDLink (Layanan PPOB / Agen Pembayaran)',
            roles: 'Owner, Admin, Kasir',
            purpose: 'Mencatat layanan PPOB / agen transfer bank, tarik tunai, top-up e-wallet, pulsa, token listrik, dan fee admin.',
            steps: ['Pilih jenis layanan, masukkan nominal transaksi dan biaya admin; catat agar laba fee terpisah rapi dari penjualan barang.'],
          },
          {
            name: 'Gadai',
            roles: 'Owner, Admin',
            purpose: 'Pengelolaan transaksi gadai barang beserta taksiran, nilai pinjaman, bunga/jasa, dan jatuh tempo penebusan.',
            steps: ['Input identitas nasabah, deskripsi jaminan, nominal pinjaman, dan pantau tanggal tebus/lelang.'],
          },
          {
            name: 'Kartu Member',
            roles: 'Owner, Admin, Kasir',
            purpose: 'Desainer kartu member pelanggan (depan & belakang) dengan logo otomatis menyesuaikan latar terang/gelap, upload background kustom depan/belakang, dan ekspor PNG resolusi tinggi terpisah.',
            steps: [
              'Buka Transaksi → Kartu Member dan pilih nama pelanggan member.',
              'Opsional: unggah gambar latar belakang sendiri lewat Upload BG Depan / Upload BG Belakang.',
              'Pilih pengaturan warna logo (Otomatis / Putih / Warna); aplikasi otomatis menyesuaikan kontras logo tanpa kotak background.',
              'Klik Download PNG Depan dan Download PNG Belakang secara terpisah untuk langsung dicetak pada kartu PVC.',
            ],
          },
        ],
      },
    ],
  },
  {
    number: 'BAB 4',
    title: 'Back Office',
    subtitle: 'Operasional Toko, Karyawan, Pengendalian Stok, Online Marketplace, Poin & Sistem',
    overview:
      'Menu Back Office membantu pemilik dan admin mengelola aktivitas di balik layar seperti stok opname, absensi & gaji karyawan, voucher promo, poin member, hingga log sistem.',
    subgroups: [
      {
        heading: 'KEUANGAN & PROMO',
        items: [
          {
            name: 'Tabungan Pelanggan',
            roles: 'Owner, Admin, Kasir',
            purpose: 'Mencatat setoran dan penarikan saldo tabungan/deposit belanja milik pelanggan setia.',
            steps: ['Pilih nama pelanggan, masukkan transaksi Setor atau Tarik saldo beserta catatan.'],
          },
          {
            name: 'Voucher',
            roles: 'Owner, Admin',
            purpose: 'Membuat kode kupon/voucher potongan harga (nominal Rp atau persen %) lengkap dengan minimal belanja dan masa berlaku.',
            steps: ['Tambah voucher baru, tentukan kode promo, nilai diskon, kuota pakai, dan tanggal kadaluarsa.'],
          },
        ],
      },
      {
        heading: 'KARYAWAN',
        items: [
          {
            name: 'Absensi Karyawan',
            roles: 'Semua Role',
            purpose: 'Mencatat kehadiran harian karyawan (jam masuk, jam pulang, izin, sakit, alpha).',
            steps: ['Pilih nama karyawan lalu tekan tombol Absen Masuk / Pulang atau catat keterangan izin/sakit.'],
          },
          {
            name: 'Kasbon Karyawan',
            roles: 'Owner, Admin',
            purpose: 'Mencatat pinjaman/kasbon pegawai agar dapat dipotong transparan saat perhitungan gaji.',
            steps: ['Input nama karyawan, nominal kasbon, dan catat pelunasan/potong gaji.'],
          },
          {
            name: 'Selisih Kas & Insentif',
            roles: 'Owner, Admin',
            purpose: 'Rekap selisih kurang/lebih laci kasir per shift beserta bonus/insentif kinerja staf.',
            steps: ['Catat selisih kas dari laporan tutup shift dan tambahkan nominal insentif jika ada target tercapai.'],
          },
          {
            name: 'Gaji Karyawan',
            roles: 'Owner, Admin',
            purpose: 'Menghitung slip gaji bulanan (gaji pokok + tunjangan/insentif - potongan kasbon/selisih kas).',
            steps: ['Pilih periode bulan & karyawan, periksa komponen gaji dan potongan, lalu simpan/cetak slip gaji.'],
          },
        ],
      },
      {
        heading: 'STOK & PERSEDIAAN',
        items: [
          {
            name: 'Stok Opname',
            roles: 'Owner, Admin, Gudang',
            purpose: 'Mencocokkan jumlah fisik barang di rak/gudang dengan catatan komputer. Selisih tercatat rapi sebagai histori audit.',
            steps: [
              'Buka Back Office → Stok Opname.',
              'Pilih produk (atau scan barcode), masukkan jumlah fisik aktual hasil hitungan di rak.',
              'Masukkan alasan opname lalu simpan; stok sistem langsung disesuaikan ke angka fisik sebenarnya.',
            ],
            tip: 'Lakukan stok opname rutin per kategori/rak (misal seminggu sekali) agar tidak terlalu melelahkan.',
          },
          {
            name: 'Mutasi Barang',
            roles: 'Owner, Admin, Gudang',
            purpose: 'Memindahkan stok barang antar cabang atau antar gudang/display toko.',
            steps: ['Pilih cabang asal, cabang tujuan, produk, dan jumlah yang dipindahkan lalu simpan bukti mutasi.'],
          },
          {
            name: 'Koreksi Stok',
            roles: 'Owner, Admin, Gudang',
            purpose: 'Penyesuaian cepat jumlah stok ketika ditemukan kesalahan pencatatan awal atau selisih minor.',
            steps: ['Pilih barang, pilih tambah/kurang, masukkan jumlah dan alasan wajib koreksi.'],
          },
          {
            name: 'Pemakaian Barang',
            roles: 'Owner, Admin, Gudang',
            purpose: 'Mencatat pengambilan barang dagangan untuk kebutuhan operasional internal toko (mis. air galon, sabun, kantong plastik).',
            steps: ['Pilih barang yang dipakai, isi jumlah dan keterangan keperluan internal agar stok tidak selisih.'],
          },
          {
            name: 'Arus Stok',
            roles: 'Owner, Admin, Gudang',
            purpose: 'Kartu stok lengkap yang menampilkan riwayat setiap perubahan barang: masuk pembelian, keluar penjualan, retur, hingga opname.',
            steps: ['Filter berdasarkan nama barang atau rentang tanggal untuk melacak asal-usul selisih stok.'],
          },
          {
            name: 'Item Masuk / Keluar',
            roles: 'Owner, Admin, Gudang',
            purpose: 'Input manual saldo awal stok barang baru, barang bonus/hibah masuk, atau barang rusak/kadaluarsa keluar.',
            steps: ['Pilih mode Masuk / Keluar / Saldo Awal, pilih barang, jumlah, dan catatan.'],
          },
          {
            name: 'Manajemen Serial (Serial Number / IMEI)',
            roles: 'Owner, Admin, Gudang, Kasir',
            purpose: 'Pelacakan nomor seri/IMEI unit khusus (elektronik, HP, alat ber-garansi).',
            steps: ['Catat nomor seri unit saat stok masuk atau saat penjualan untuk memudahkan klaim garansi pelanggan.'],
          },
          {
            name: 'Perbaikan Saldo Stok',
            roles: 'Owner, Admin, Gudang',
            purpose: 'Alat sinkronisasi saldo stok produk ketika nilai ringkasan stok perlu disesuaikan ulang.',
            steps: ['Periksa daftar perbandingan saldo stok, lalu klik Sinkronkan pada item yang memerlukan perbaikan.'],
          },
        ],
      },
      {
        heading: 'ONLINE',
        items: [
          {
            name: 'Stok ke Shopee & Marketplace Connect',
            roles: 'Owner, Admin, Gudang',
            purpose: 'Membantu ekspor data stok & harga untuk pembaruan massal toko marketplace (Shopee, Tokopedia, dll.).',
            steps: ['Filter produk aktif, unduh format spreadsheet stok terbaru, lalu unggah ke dashboard seller marketplace.'],
          },
        ],
      },
      {
        heading: 'POINT MEMBER',
        items: [
          {
            name: 'Tukar Point',
            roles: 'Owner, Admin, Kasir',
            purpose: 'Menukarkan R-Poin pelanggan dengan hadiah barang atau potongan belanja.',
            steps: ['Pilih pelanggan member, tentukan jumlah poin yang ditukar dan hadiah/potongannya, lalu konfirmasi.'],
          },
          {
            name: 'Transfer Point',
            roles: 'Owner, Admin',
            purpose: 'Memindahkan saldo poin dari satu akun member ke akun member lainnya.',
            steps: ['Pilih member pengirim, member penerima, jumlah poin, dan simpan.'],
          },
          {
            name: 'Reset Point',
            roles: 'Owner, Admin',
            purpose: 'Mereset poin periode lama (misalnya akhir tahun sesuai kebijakan toko).',
            steps: ['Tinjau daftar saldo poin terlebih dahulu sebelum mengonfirmasi reset periode poin.'],
          },
        ],
      },
      {
        heading: 'SYSTEM',
        items: [
          {
            name: 'Chat, Histori Program, Log File, Database & Tiket Bantuan',
            roles: 'Owner, Admin',
            purpose: 'Alat bantu administrasi internal: catatan komunikasi staf (Chat), riwayat versi/aktivitas (Histori Program & Log File), pemantauan jumlah dokumen (Database), dan catatan kendala (Tiket Bantuan).',
            steps: ['Gunakan Log File secara berkala untuk memantau siapa yang menambah, mengubah, atau menghapus data penting.'],
          },
        ],
      },
    ],
  },
  {
    number: 'BAB 5',
    title: 'Akuntan & Pembukuan',
    subtitle: 'Daftar Perkiraan (COA), Arus Kas, Deposit, Jurnal, Buku Besar, Neraca Lajur & Tutup Tahun',
    overview:
      'Modul Akuntan menyediakan struktur pembukuan rapi bagi toko yang ingin memantau keuangan secara profesional mulai dari jurnal harian hingga tutup buku tahunan.',
    subgroups: [
      {
        heading: 'KAS & PERKIRAAN',
        items: [
          {
            name: 'Daftar Perkiraan (COA)',
            roles: 'Owner, Admin',
            purpose: 'Struktur kode akun akuntansi (Harta/Aset, Kewajiban, Modal, Pendapatan, HPP, dan Beban).',
            steps: ['Tinjau atau tambahkan akun baru sesuai kebutuhan pembukuan toko Anda.'],
          },
          {
            name: 'Kas Masuk, Kas Keluar & Kas Transfer',
            roles: 'Owner, Admin',
            purpose: 'Mencatat uang masuk di luar penjualan (modal tambahan/pendapatan lain), biaya operasional (listrik, sewa, dll.), serta pemindahan dana antar akun (mis. Kas Laci ke Bank).',
            steps: ['Pilih menu Kas Masuk / Keluar / Transfer, tentukan akun sumber/tujuan, kategori, nominal, dan keterangan.'],
          },
        ],
      },
      {
        heading: 'DEPOSIT',
        items: [
          {
            name: 'Deposit Pelanggan, Deposit Ke Supplier & Deposit Saldo',
            roles: 'Owner, Admin, Kasir',
            purpose: 'Mencatat uang muka/titipan dana pelanggan maupun deposit pembelian ke distributor sebelum transaksi final dibuat.',
            steps: ['Catat nilai deposit masuk/keluar agar saldo uang muka selalu jelas dan terpisah dari omset.'],
          },
        ],
      },
      {
        heading: 'JURNAL & BUKU BESAR',
        items: [
          {
            name: 'Daftar Jurnal',
            roles: 'Owner, Admin',
            purpose: 'Menampilkan catatan debit-kredit dari transaksi operasional maupun jurnal penyesuaian manual.',
            steps: ['Filter berdasarkan periode tanggal atau nomor referensi; gunakan Tambah Jurnal untuk koreksi akuntansi manual.'],
          },
          {
            name: 'Buku Besar',
            roles: 'Owner, Admin',
            purpose: 'Rincian mutasi saldo per akun atau seluruh akun sekaligus dalam periode tertentu. Mendukung cetak/PDF A4 rapi.',
            steps: ['Buka Akuntan → Buku Besar, pilih rentang tanggal, pilih Per Akun atau Semua Akun, lalu cetak/unduh PDF.'],
          },
          {
            name: 'Neraca Lajur',
            roles: 'Owner, Admin',
            purpose: 'Lembar kerja pengecekan keseimbangan saldo debit-kredit seluruh perkiraan sebelum menyusun laporan akhir.',
            steps: ['Tentukan periode untuk memeriksa apakah total Debit dan Kredit sudah seimbang.'],
          },
        ],
      },
      {
        heading: 'SALDO AWAL & TUTUP BUKU',
        items: [
          {
            name: 'Saldo Awal (Perkiraan, Hutang, Piutang)',
            roles: 'Owner, Admin',
            purpose: 'Memasukkan angka awal kas, bank, modal, hutang supplier, dan piutang pelanggan saat pertama kali mulai memakai aplikasi.',
            steps: ['Input seluruh saldo awal per tanggal mulai operasional agar laporan Neraca dan Arus Kas akurat.'],
          },
          {
            name: 'Setting Perkiraan, Arus Kas & Kategori Arus Kas',
            roles: 'Owner, Admin',
            purpose: 'Pemetaan akun otomatis dan pengelompokan laporan arus kas (Operasional, Investasi, Pendanaan).',
            steps: ['Sesuaikan akun default hanya jika Anda mengubah struktur kode akun bawaan.'],
          },
          {
            name: 'Proses Tutup Tahun',
            roles: 'Khusus Owner',
            purpose: 'Mengunci pembukuan tahun berjalan dan memindahkan laba/rugi bersih ke saldo awal laba ditahan tahun berikutnya.',
            steps: ['Pastikan semua transaksi & laporan tahunan sudah dicadangkan (backup Excel/PDF) sebelum menjalankan Tutup Tahun.'],
          },
        ],
      },
    ],
  },
  {
    number: 'BAB 6',
    title: 'Laporan Bisnis',
    subtitle: '19 Jenis Laporan Lengkap Siap Cetak A4 & Unduh PDF / Excel',
    overview:
      'Semua laporan dilengkapi filter periode tanggal, pencarian, tampilan pratinjau kertas A4 rapi (kop surat toko dengan logo Anda), nomor halaman otomatis (Halaman X dari Y), serta tombol Cetak & Unduh PDF.',
    subgroups: [
      {
        heading: 'DAFTAR LENGKAP 19 SUB-MENU LAPORAN',
        items: [
          {
            name: 'Master, Penjualan & Laba Kotor Jual',
            roles: 'Owner, Admin',
            purpose: 'Master: rekap daftar barang/pelanggan/supplier. Penjualan: omset per nota/tanggal/kasir/pelanggan. Laba Kotor Jual: selisih harga jual dengan modal (HPP) per transaksi/produk.',
            steps: ['Pilih rentang tanggal dan filter yang diinginkan, lalu klik Cetak A4 atau Unduh PDF / Excel.'],
          },
          {
            name: 'Pembelian, Persediaan & Stok',
            roles: 'Owner, Admin, Gudang',
            purpose: 'Pembelian: total belanja per supplier. Persediaan: nilai aset stok barang berdasarkan HPP. Stok: daftar sisa stok aktual beserta status menipis/habis.',
            steps: ['Gunakan Laporan Persediaan setiap akhir bulan untuk mengetahui total modal yang masih tertanam di barang dagangan.'],
          },
          {
            name: 'Kas Masuk / Keluar / Transfer, Hutang & Piutang',
            roles: 'Owner, Admin',
            purpose: 'Memantau seluruh aliran uang masuk/keluar/mutasi bank, daftar sisa hutang supplier beserta jatuh tempo, dan daftar tagihan piutang pelanggan.',
            steps: ['Rutin cek Laporan Hutang & Piutang setiap minggu untuk mencegah keterlambatan bayar atau tagihan macet.'],
          },
          {
            name: 'Giro, Gadai, Absensi & Servis',
            roles: 'Owner, Admin',
            purpose: 'Rekap khusus untuk modul penunjang: status pencairan giro, daftar gadai aktif, rekap kehadiran karyawan, dan histori pengerjaan servis.',
            steps: ['Pilih periode bulan berjalan untuk evaluasi performa layanan dan perhitungan gaji.'],
          },
          {
            name: 'Labarugi, Pengeluaran, Point & Pajak',
            roles: 'Owner, Admin',
            purpose: 'Labarugi: laporan pendapatan, HPP, biaya operasional (sub-kategori menjorok rapi), dan laba bersih. Pengeluaran: rincian biaya. Point: rekap poin member. Pajak: estimasi PPN.',
            steps: ['Buka Laporan → Labarugi setiap akhir bulan untuk menilai kesehatan untung-rugi minimarket Anda.'],
          },
          {
            name: 'Keuangan & Analisis Bisnis',
            roles: 'Owner, Admin',
            purpose: 'Keuangan: ringkasan Neraca, Jurnal & Arus Kas. Analisis Bisnis: produk paling laris (Pareto ABC), tren jam ramai, dan saran stok cepat/lambat laku.',
            steps: ['Gunakan Analisis Bisnis untuk menentukan barang mana yang wajib diperbanyak stoknya dan mana yang perlu dipromo.'],
          },
        ],
      },
    ],
  },
  {
    number: 'BAB 7',
    title: 'Settings, PWA, Offline-First & Keamanan Owner',
    subtitle: 'Identitas Toko, Logo, Desain Struk/Faktur, Pengaturan Umum, Akses User & Proteksi Reset Data',
    overview:
      'Semua pengaturan tampilan, aturan kasir, hak akses karyawan, backup data, dan keamanan database berada di kelompok Settings.',
    diagram: {
      key: 'offline_security_flow',
      caption: 'Gambar 7. Sistem keamanan berlapis, proteksi Kata Kunci Owner, serta cadangan lokal otomatis (Offline-First).',
    },
    subgroups: [
      {
        heading: 'PENGATURAN APLIKASI',
        items: [
          {
            name: 'General & Desain (termasuk Logo & Reset Terkunci)',
            roles: 'Owner, Admin',
            purpose: 'Memiliki tab lengkap: Setup Toko (Upload Logo Toko otomatis dipakai di struk, faktur, laporan, dan label rak), Desain Struk & Faktur A4, Display Customer, Penomoran Otomatis, Backup/Alat Data (Excel/JSON), Storage, Panduan PDF, serta Reset & Restore.',
            steps: [
              'Upload Logo Toko di tab Setup agar langsung tampil di seluruh cetakan resmi toko Anda.',
              'Atur tampilan struk/faktur di tab Desain Struk & Faktur.',
              'Tab Reset & Restore terkunci default: Owner harus membuat & memasukkan Kata Kunci / Kode Hapus Owner untuk membuka hapus data master.',
              'Seluruh riwayat keuangan (penjualan, pembelian, retur, hutang-piutang, mutasi stok, shift, log aktivitas) terkunci permanen di aturan database.',
            ],
            tip: 'Selalu lakukan Backup Data Excel/JSON secara berkala (minimal mingguan/bulanan).',
          },
          {
            name: 'Pengaturan Umum (8 Sub-Tab)',
            roles: 'Owner, Admin',
            purpose: 'Konfigurasi mendalam sistem: (1) Profil & HPP (Average/FIFO/LIFO), (2) Transaksi 1 (pajak, stok minimum), (3) Transaksi 2 & Sandi Harga Barcode (0–9), (4) Penjualan & Pembulatan harga, (5) Desimal Digit, (6) Login & Database, (7) Background workspace, dan (8) Opsi Barcode Timbangan Digital.',
            steps: ['Sesuaikan opsi yang diperlukan di masing-masing sub-tab lalu klik Simpan Pengaturan Umum.'],
          },
          {
            name: 'Pengaturan Poin',
            roles: 'Owner, Admin',
            purpose: 'Menentukan nilai belanja per 1 poin member (contoh: setiap Rp 10.000 = 1 poin), nilai tukar poin, dan aturan periode hangus poin.',
            steps: ['Ubah nilai rasio poin lalu simpan; sistem otomatis menerapkannya pada transaksi Kasir POS berikutnya.'],
          },
          {
            name: 'Pengaturan Printer',
            roles: 'Owner, Admin',
            purpose: 'Memilih ukuran kertas thermal default (58mm atau 80mm), margin, dan konfigurasi cetak struk.',
            steps: [
              'Pilih ukuran kertas sesuai printer thermal Anda (58mm atau 80mm) lalu lakukan uji cetak.',
              'Untuk cetak thermal langsung tanpa popup di PC kasir khusus, gunakan mode browser --kiosk-printing atau aplikasi bridge seperti QZ Tray.',
            ],
          },
          {
            name: 'User & Akses',
            roles: 'Owner, Admin',
            purpose: 'Membuat akun login terpisah untuk Kasir, Gudang, dan Admin beserta pembatasan hak akses menu agar staf tidak dapat mengubah harga modal atau melihat laporan laba.',
            steps: ['Tambah user baru, pilih Role (Admin / Kasir / Gudang), centang menu yang diizinkan, lalu simpan.'],
          },
          {
            name: 'Cabang, Notifikasi WA & Portal Affiliasi',
            roles: 'Owner, Admin',
            purpose: 'Cabang: kelola daftar toko/cabang jika berkembang nanti. Notifikasi WA: atur template kirim struk/pengingat piutang via WhatsApp. Portal Affiliasi: kode referral & simulasi komisi.',
            steps: ['Cukup gunakan 1 cabang utama untuk minimarket tunggal; tambahkan cabang baru kapan pun toko berkembang.'],
          },
        ],
      },
      {
        heading: 'FITUR KEAMANAN & OFFLINE-FIRST',
        items: [
          {
            name: 'Install Aplikasi (PWA) & Mode Offline Otomatis',
            roles: 'Semua Perangkat',
            purpose: 'Aplikasi dapat di-install di PC Windows/Mac (Chrome/Edge → ikon Install) maupun HP Android/iPhone dengan icon resmi RFD Store. Saat internet putus atau database terkendala sementara, seluruh data disimpan dulu di perangkat lokal dan otomatis dikirim ke Firestore ketika koneksi kembali.',
            steps: [
              'PC/Laptop: klik ikon Install di ujung kanan address bar Chrome/Edge.',
              'Android: tekan tombol Install App atau menu titik tiga → Tambahkan ke Layar Utama.',
              'iPhone/iPad (Safari): tekan ikon Bagikan (Share) → Add to Home Screen.',
              'Saat muncul pita kuning di pojok kiri bawah (Offline / menunggu dikirim), transaksi tetap bisa dilanjutkan dengan aman; tekan Kirim Sekarang bila koneksi sudah pulih.',
            ],
          },
        ],
      },
    ],
  },
];

export const DAILY_CHECKLIST = [
  { phase: 'Pagi (Buka Toko)', item: 'Login operator kasir, buka Shift dengan modal kembalian laci, dan cek peringatan Stok Menipis di Dashboard.' },
  { phase: 'Saat Berjalan', item: 'Catat setiap kulakan di menu Pembelian (boleh per Dus), layani pembeli lewat Kasir POS (F2/F8), dan cek notifikasi Website Order.' },
  { phase: 'Sore / Tutup Toko', item: 'Lakukan Tutup Kasir (Shift) dengan menghitung uang fisik laci, catat pengeluaran harian (listrik/plastik), dan cek antrean Offline (pastikan 0 data tertunda).' },
  { phase: 'Mingguan / Bulanan', item: 'Lakukan Stok Opname berkala per rak, tinjau Laporan Laba Rugi & Hutang-Piutang, serta simpan Backup data Excel/JSON.' },
];

export const KEYBOARD_SHORTCUTS = [
  { key: 'Ctrl + K', desc: 'Fokus cepat ke kotak Pencarian Menu di sidebar' },
  { key: 'F2', desc: 'Fokus kolom scan barcode / cari barang di Kasir POS' },
  { key: 'F4', desc: 'Membuka jendela Cek Harga Cepat di Kasir POS' },
  { key: 'F8 / F9', desc: 'Membuka jendela pembayaran / memproses bayar transaksi' },
];
