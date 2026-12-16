# Panduan Instalasi LP-BOSP

Aplikasi terdiri dari dua bagian:

| Bagian | Isi | Tempat |
|---|---|---|
| **Server (backend)** | `Kode.gs` + `appsscript.json` | Google Apps Script (akun Google sekolah/Bapak) |
| **Tampilan (frontend)** | isi ZIP ini (`index.html`, `css/`, `js/`, `icons/`, …) | GitHub Pages |

Waktu pemasangan ±20 menit.

---

## TAHAP A — Pasang Server (Google Apps Script)

1. Buka **https://script.google.com** → **Proyek baru**. Ganti nama proyek menjadi `LP-BOSP`.
2. Klik ⚙️ **Setelan Proyek** (kiri) → centang **"Tampilkan file manifes appsscript.json di editor"**.
3. Kembali ke **Editor** (ikon `< >`):
   - Buka `appsscript.json` → hapus semua isinya → tempel isi berkas **appsscript.json**.
   - Buka `Kode.gs` → hapus semua isinya → tempel isi berkas **Kode.gs** → **Simpan** (Ctrl+S).
4. Pastikan layanan **Drive API** muncul di bagian **Layanan** (kiri). Kalau belum ada: klik **＋** di samping *Layanan* → pilih **Drive API** → versi **v3** → **Tambahkan**. (Dipakai untuk membaca SPTJM berupa foto/gambar.)
5. Di bilah atas, pilih fungsi **`setupAppEnvironment`** → klik **▶ Jalankan**.
   - Klik **Tinjau izin** → pilih akun → **Lanjutan** → **Buka LP-BOSP (tidak aman)** → **Izinkan**.
   - Tunggu sampai **Log eksekusi** menampilkan **✅ Setup selesai!**
   - Di Google Drive kini ada folder **📁 LP-BOSP** berisi *Database*, *Sumber ARKAS*, dan *Logo*.
   - ⚠️ Fungsi ini cukup dijalankan **sekali** saja.
6. Klik **Terapkan → Deployment baru** → ikon ⚙️ → **Aplikasi web**:
   - *Jalankan sebagai*: **Saya**
   - *Yang memiliki akses*: **Siapa saja**
   - Klik **Terapkan** → **salin URL Aplikasi web** (berakhiran `/exec`).

## TAHAP B — Isi alamat server di tampilan

1. Ekstrak ZIP `LP-BOSP-frontend.zip` ke sebuah folder, misalnya `Documents\LP-BOSP-frontend`.
2. Buka `js\config.js` dengan Notepad, lalu ganti `https://script.google.com/macros/s/XXXX/exec` dengan URL `/exec` dari langkah A-6. Simpan.

## TAHAP C — Unggah ke GitHub Pages

> Folder yang di-`git init` adalah **folder hasil ekstrak ZIP** (yang berisi `index.html` langsung, bukan folder di atasnya).

1. Buat repository baru di GitHub (misal `lp-bosp`), pilih **Public**, **jangan** centang README.
2. Buka PowerShell di folder hasil ekstrak (klik bilah alamat File Explorer → ketik `powershell` → Enter), lalu:
   ```
   dir
   ```
   Baris teratas harus menampilkan `index.html`, `css`, `js`, `icons`. Kalau belum, Anda salah folder.
3. Jalankan satu per satu:
   ```
   git init
   git add .
   git commit -m "Upload pertama LP-BOSP"
   git branch -M main
   git remote add origin https://github.com/USERNAME/lp-bosp.git
   git push -u origin main
   ```
   Saat diminta *Password*, tempel **Personal Access Token** (bukan sandi akun GitHub). Layar memang tidak menampilkan apa pun saat token ditempel; itu normal.
4. Di GitHub: **Settings → Pages** → *Source*: **Deploy from a branch** → *Branch*: **main / (root)** → **Save** → centang **Enforce HTTPS**.
5. Tunggu 1–2 menit, lalu buka `https://USERNAME.github.io/lp-bosp/`.

## TAHAP D — Masuk pertama kali

| | |
|---|---|
| Nama pengguna | `bendahara` |
| Kata sandi | `bosp12345` |

Aplikasi langsung meminta **ganti kata sandi**. Setelah itu, cek menu **Pengaturan**:

1. **Profil Sekolah**: nama, NPSN, alamat, kota tanda tangan, dan **5/6 hari kerja**.
2. **Pejabat**: Kepala Sekolah dan Bendahara per jenis dana (NIP boleh ditampilkan atau tidak).
3. **Data Periodik**: SK, DPA, Program/Kegiatan, kode rekening, dan kode organisasi beserta **bulan mulai berlaku**.
4. **Kop Surat**: unggah logo pemerintah, lalu atur font, ukuran, tebal, dan miring tiap baris.

Data contoh sekolah sudah terisi dari berkas yang Bapak kirim, tinggal diperiksa.

## Cara memakai setiap bulan

1. Unduh SPTJM dari ARKAS (PDF).
2. **Impor SPTJM** → unggah PDF. Angka terisi otomatis, dan bulan/tahun terdeteksi sendiri.
3. Isi **rincian pecahan kas tunai** (jumlah lembar/keping). Pastikan semua validasi hijau.
4. **Simpan Final** → langsung masuk ke **Cetak Laporan**.
5. **Cetak Semua** atau **Simpan PDF** (A4/F4). Urutan dokumen: SP2B → Rekapitulasi → SPTJM → Laporan Realisasi → Register Penutupan Kas → BA Pemeriksaan Kas.

## Rekap Belanja Modal & Rekapitulasi PFK (NTPN) dari BKU

1. Unduh **BKU** bulan tersebut dari ARKAS (PDF).
2. Unggah di halaman **Impor SPTJM** (kotak *Cek dengan BKU*), atau di menu **Rekap Modal** / **Rekap PFK / NTPN**. Hasilnya:
   - Angka BKU dicocokkan dengan SPTJM (saldo awal, penerimaan, belanja pegawai/operasional/modal, saldo akhir, bank, tunai). Angka yang berbeda ditandai merah.
   - Rincian belanja (pegawai, operasional, modal per KIB) terisi otomatis.
   - Daftar barang modal (kode rekening 5.2.x) dan setoran pajak (baris "Setor …") disiapkan.
3. Di menu **Rekap Modal**, lengkapi data yang tidak ada di BKU: merk, type, ukuran, bahan, tanggal SPB/BATB, **nomor pesanan (PO…)**, dan **nomor invoice**. Nomor BAST (`invoice/BAST/PO`) dan NTPN (`invoice/INV/PO`) terbentuk otomatis; nomor pesanan yang diisi di Rekap Modal ikut terisi di PFK.
4. Di menu **Rekap PFK / NTPN**, jenis setiap setoran (**SIPLah** atau **Non-SIPLah**) ditentukan otomatis dari BKU (baris bertanda "Transaksi SIPLah"):
   - **SIPLah**: cukup isi **Nomor Bukti Setoran (NTPN/STS)**, misalnya `13005280/INV/PO6AE7D78048178`. E-Billing otomatis "Belanja Siplah", dan nomor pesanan di uraian diambil dari NTPN. Jika nomor pesanan & invoice sudah diisi di Rekap Modal, NTPN terisi otomatis.
   - **Non-SIPLah** (PPh 21, PPh 23, PPN non-SIPLah, dll.): isi **Kode Billing** (15 digit) dan **NTPN** (16 karakter). Uraian diambil dari BKU apa adanya.
5. **Total Rekap Belanja Modal wajib sama dengan Belanja Modal di SPTJM.** Bila berbeda, Rekap Modal tidak bisa dicetak sampai diperbaiki.
6. Isi **Pengurus Barang** di *Pengaturan → Pejabat* (penanda tangan Rekap Modal) dan **Kecamatan** di *Profil Sekolah*.

## Pasang di HP / laptop seperti aplikasi

- **Android / Chrome laptop**: buka alamat aplikasi → menu ⋮ → **Instal aplikasi** (atau tombol *Instal aplikasi* di halaman masuk).
- **iPhone**: buka di **Safari** → tombol **Bagikan** → **Tambahkan ke Layar Utama**.

## Memperbarui aplikasi

- **Server (Kode.gs) berubah**: tempel kode baru → **Terapkan → Kelola deployment → ✏️ Edit → Versi: Versi baru → Terapkan**. ⚠️ Jangan memakai "Deployment baru", karena URL akan berubah.
- **Tampilan berubah**: naikkan angka `VERSION` di `sw.js` (misal `lpbosp-v1.0.1`) dan semua `?v=1.0.0` di `index.html` serta `sw.js`, lalu jalankan:
  ```
  git add .
  git commit -m "Update"
  git push
  ```
  Pengguna akan melihat tulisan **"Versi baru tersedia → Muat ulang"**.
- Di **Cetak Laporan**, perbesar/perkecil pratinjau dengan tombol − / +, penggeser, **Ctrl + gulir mouse**, atau cubit dua jari di HP. "Pas lebar" mengembalikan ukuran otomatis.
- Mengganti URL server di `js/config.js` **tidak perlu** menaikkan versi; perubahan langsung berlaku.

## Bila ada masalah

| Gejala | Solusi |
|---|---|
| "URL server belum diisi" | Isi `GAS_URL` di `js/config.js`, lalu push lagi |
| "Server membalas HTTP … (bukan JSON)" | Deployment belum diatur *Siapa saja*, atau URL salah (harus berakhiran `/exec`) |
| Lupa kata sandi | Di editor Apps Script, jalankan fungsi `resetPasswordAdmin` → login kembali `bendahara` / `bosp12345` |
| Foto SPTJM gagal dibaca | Pastikan layanan **Drive API** sudah ditambahkan (Tahap A-4). PDF selalu lebih akurat daripada foto. |
| Halaman 404 di GitHub Pages | `index.html` harus berada di root repository (lihat Tahap C-2) |

## Kwitansi Dinas (v1.3.0)

Menu **Kwitansi** membuat kwitansi dinas **langsung dari BKU**:

1. Unggah **PDF BKU** di menu **Impor SPTJM & BKU** (wajib), lalu buka **Kwitansi** dan pilih bulan.
2. Setiap belanja di BKU menjadi satu kwitansi. Isian berikut terisi otomatis: No. BKU, tanggal, kode rekening, uraian, jumlah, dan terbilang.
   - Belanja **SIPLah** diberi uraian "… pada belanja Siplah sesuai pesanan nomor PO… tanggal …". Isi **No. pesanan** dan **Tgl pesanan** bila belum terisi dari Rekap Modal/PFK.
   - Honor yang di BKU tertulis atas nama orang otomatis memakai nama itu sebagai penerima.
3. Isi **Penerima**. Pakai kotak **Isi penerima sekaligus** untuk mengisi semua baris yang masih kosong.
4. **No Urut** berlanjut otomatis dari bulan sebelumnya. Boleh diganti manual.
5. Klik **Simpan**, lalu **Cetak terpilih**. Pilih **1 atau 2 kwitansi per lembar**.

Uraian yang diubah manual bisa dikembalikan dengan tombol **↺ Kembalikan uraian otomatis**.

## Perubahan v1.3.1

- Menu **Impor SPTJM** sekarang bernama **Impor SPTJM & BKU**. BKU **wajib** diunggah di sini sebelum data bisa disimpan (Draf maupun Final).
- Menu **Rekap Modal**, **Rekap PFK / NTPN**, dan **Kwitansi** tidak lagi punya tombol unggah BKU. Tombol **Unggah/Ganti BKU di Impor SPTJM & BKU** membawa Anda ke menu Impor.
- **Rincian Pecahan Kas Tunai tidak hilang lagi.** Bila Anda memilih bulan yang sudah pernah disimpan, atau mengunggah SPTJM bulan itu lagi, data tersimpan (pecahan, BKU, rekap modal, PFK, kwitansi) otomatis dimuat, bukan ditimpa kosong.
- Isian di Rekap Modal, PFK, dan Kwitansi tetap aman walaupun data bulan itu disimpan ulang dari menu Impor.

## Perubahan v1.3.2 — Kwitansi

- **Tanggal diterima** (di atas "Yang menerima") dan **tanggal lunas** ("Setuju dan lunas dibayar tanggal") bisa disamakan atau dibedakan.
  - Per kwitansi: hilangkan centang **Lunas = tgl diterima**, lalu isi tanggal lunasnya.
  - Sekaligus: di panel **Atur tanggal**, ubah tanggal diterima atau tanggal lunas untuk semua kwitansi yang dicentang. Pilih **Sama dengan diterima** atau **Tanggal lain**.
- **Jendela Pratinjau** (tombol **Pratinjau** / **Pratinjau & Cetak**): menampilkan kwitansi persis seperti hasil cetak. Bisa memilih **Semua**, **Terpilih**, atau **Satu** kwitansi, 1 atau 2 per lembar, dengan zoom − / +. Setelah itu langsung klik **Cetak**.
- Cetak langsung: **Cetak semua**, **Cetak terpilih**, atau ikon printer di setiap baris untuk mencetak satu kwitansi saja. Ikon mata di setiap baris menampilkan pratinjau kwitansi itu.

## Perubahan v1.3.3

- Validasi Rekonsiliasi pada bulan yang belum diunggah SPTJM sekarang tampil abu-abu **"Menunggu SPTJM"**, tidak lagi centang hijau.
- Saat mengubah data bulan yang sudah tersimpan, pilihan **Jenis Dana / Bulan / Tahun** tetap bisa diganti. Bulan yang sudah ada datanya langsung dimuat, bulan yang belum ada menjadi formulir baru.
- Notifikasi muncul di **tengah atas**, tidak lagi menutupi nama akun.

## Perubahan v1.4.0 — Dokumen SIPLah (Surat Pesanan & BAST)

**Perlu deploy ulang `Kode.gs`** (ada kolom baru `dok_json`): ganti isi Kode.gs, lalu **Deploy → Manage deployments → Edit → New version → Deploy**.

- Menu **Kwitansi** sekarang berada di atas **Rekap Modal**.
- **Satu kwitansi per No. BKU.** Bila beberapa baris belanja di BKU memakai No. BKU yang sama, semuanya digabung menjadi satu kwitansi. Jumlahnya dijumlahkan dan kode rekeningnya digabung.
- **Unggah Surat Pesanan (SP/PO) dan BAST** dalam bentuk PDF asli yang diunduh dari SIPLah (bukan hasil scan):
  - Bisa per kwitansi (tombol **Unggah SP / BAST** di bawah uraian), atau sekaligus banyak file dari panel **Dokumen SIPLah**. Aplikasi mencocokkan dokumen ke No. BKU lewat nomor pesanan, total belanja, atau nama barang. Kalau tidak cocok, Anda diminta memilih belanjanya.
  - Yang dibaca otomatis: nomor & tanggal pesanan, nomor & tanggal BAST, penyedia, rincian barang (nama, jumlah, satuan, harga), total, PPN, dan PPh.
  - Sudah diuji dengan format **Toko Ladang** dan **Eurekabookhouse**. Marketplace lain dibaca dengan cara yang sama (mengenali kolom tabel); bila ada yang meleset, kirim contoh PDF-nya.
- **Kwitansi:** uraian terisi otomatis dari SP, misalnya *"Belanja Lemari Besi OMS 2P 001 pada belanja Siplah sesuai pesanan nomor PO… tanggal 02/11/2026"*. Kalau barangnya 4 jenis atau lebih, uraian menjadi *"… sebanyak 43 jenis (rincian terlampir)"* dan **Lampiran Kwitansi** berisi tabel rincian ikut tercetak. Lampiran bisa dimatikan di jendela Pratinjau.
- **Rekap Modal:** SP/BAST juga bisa diunggah di sini. Nomor & tanggal pesanan serta nomor & tanggal BAST terisi otomatis bila masih kosong. Bila total SP sama dengan belanja modal di BKU, baris modal dipecah per barang sesuai SP (nama, jumlah, harga).
- **Rekap PFK:** nomor pesanan setoran pajak SIPLah dengan No. BKU yang sama terisi otomatis.
- Klik label **SP …** / **BAST …** untuk melihat rincian yang terbaca, atau tanda **×** untuk menghapus dokumen itu.

## Perubahan v1.4.1

- **Rekap Modal:** nama/jenis barang terisi otomatis dari SP/BAST yang diunggah, selama nama barangnya belum Anda ubah sendiri. Jumlah barang juga ikut terisi.
- **Belanja buku dan belanja lain yang barangnya banyak:** setiap judul/jenis di Surat Pesanan menjadi satu baris di Rekap Modal, lengkap dengan jumlah eksemplar dan harganya.
  - Selisih karena pembulatan atau ongkos kirim dimasukkan ke barang terakhir.
  - Kalau total SP berbeda dengan belanja BKU, barisnya tidak dipecah dan muncul peringatan.
  - Kalau baru BAST yang diunggah, muncul pengingat untuk mengunggah SP juga, karena harga per judul hanya ada di SP.
- Dokumen yang sudah diunggah sebelumnya langsung diproses saat Rekap Modal dibuka. Klik **Simpan** untuk menyimpannya.
- **Kwitansi:** tabel kini muat satu layar tanpa digeser ke samping.
  - No. BKU dan kode rekening jadi satu kolom. Jumlah, terbilang, dan penerima juga jadi satu kolom.
  - Panel alat (BKU, Dokumen SIPLah, Isi penerima, Atur tanggal) pindah ke atas tabel dan bisa disembunyikan dengan tombol **Sembunyikan**.

## Perubahan v1.4.2

- **Rekap PFK / NTPN:** uraian pengeluaran setoran pajak SIPLah langsung berisi nomor pesanan, sama dengan yang tercetak. Contohnya *"Setor PPN Belanja Baju Kaos Jersey sesuai belanja siplah nomor pesanan PO6B0388F0ADB68"*. Uraian yang sudah tersimpan ikut dilengkapi saat menu dibuka. Klik **Simpan** untuk menyimpannya.
- **Kwitansi:** kolom **Penerima** terisi otomatis dengan nama pihak pertama atau pemilik toko pada BAST atau Surat Pesanan, misalnya *Vicky Septya Nanda* (Pemilik Toko VISENA) atau *Suharto* (Direktur BERKAT ANDA JAYA). Nama dari BAST lebih diutamakan. Penerima yang sudah Anda isi tidak diubah.
- SP/BAST yang diunggah sebelum versi ini belum menyimpan nama pemilik toko. Hapus (×) lalu unggah ulang dokumennya agar penerima terisi.

## Perubahan v1.5.0 — Invoice SIPLah

- Selain Surat Pesanan dan BAST, sekarang **Invoice / Bukti Pembayaran** SIPLah juga bisa diunggah. Tombolnya **Unggah SP / BAST / Invoice** ada di menu **Kwitansi**, **Rekap Modal**, dan **Rekap PFK / NTPN**, per belanja maupun sekaligus banyak file. Jenis dokumen dikenali otomatis.
- Yang dibaca dari invoice: nomor & tanggal invoice, tanggal pemesanan & pembayaran, nomor pesanan, penyedia & NPWP-nya, rincian barang (harga sebelum PPN, PPN per item, jumlah dipesan/diterima), grand total, PPN, PPh 22, dan DPP PPh. Sudah diuji dengan invoice Toko Ladang dan Eurekabookhouse.
- **Rekap PFK / NTPN:** nomor invoice otomatis menjadi **Nomor Bukti Setoran** setoran pajak SIPLah (kalau kolom NTPN masih kosong). Di bawah tiap setoran tampil hasil cek: *✓ Sesuai invoice PPN Rp …* atau *✗ Invoice mencatat …*.
- **Rekap Modal:** nomor invoice (angka depan) dan nomor pesanan terisi bila masih kosong.
- **Validasi dokumen:** setiap belanja yang berdokumen mendapat tanda **✓ Dokumen cocok** atau **✗ n tidak cocok**. Klik tanda itu untuk melihat rinciannya. Yang dicek:
  - total invoice sama dengan belanja di BKU dan dengan total Surat Pesanan,
  - PPN dan PPh 22 di invoice sama dengan setoran di Rekap PFK,
  - jumlah barang yang diterima di BAST sama dengan invoice.

## Perubahan v1.5.1

- **Simpan otomatis** di menu **Kwitansi**, **Rekap Modal**, dan **Rekap PFK / NTPN**. Setiap perubahan (ketikan, unggah dokumen, isi massal) tersimpan sendiri sekitar 2 detik kemudian, dan juga saat Anda pindah menu atau bulan. Status di bilah bawah: *Menunggu simpan otomatis… → Menyimpan otomatis… → Tersimpan otomatis 08:26*. Tombol **Simpan** tetap ada untuk menyimpan saat itu juga. Menu **Impor SPTJM & BKU** tetap memakai tombol Simpan Draf / Simpan Final.
- **Dokumen dipakai bersama:** SP, BAST, atau Invoice yang diunggah di satu menu langsung terlihat di menu lain (Kwitansi, Rekap Modal, Rekap PFK) karena langsung tersimpan.
- **Nomor Bukti Setoran (NTPN/STS)** setoran pajak SIPLah langsung terisi nomor invoice begitu invoice diunggah. Kalau Anda mengetik sendiri, isian Anda yang dipakai. Kalau invoice dihapus, nomor yang terisi otomatis ikut dikosongkan.
- **Validasi dokumen** sekarang hanya memeriksa apakah **BAST dan Invoice sesuai dengan Surat Pesanan**: nomor pesanan, total invoice sama dengan total SP, serta jumlah jenis dan unit barang di invoice/BAST sama dengan SP. Validasi muncul setelah SP dan minimal salah satu dari BAST/Invoice diunggah.

## Perubahan v1.5.2

- **Versi aplikasi** tampil di bilah atas, di sebelah judul halaman (misalnya `v1.5.2`). Kalau tandanya merah, berarti versi baru sudah tersedia tetapi perangkat masih memakai versi lama. Muat ulang halaman, atau klik **Muat ulang** pada banner versi baru.
- **Nomor Bukti Setoran (NTPN/STS)** setoran pajak SIPLah kini terisi otomatis walau Invoice belum diunggah. Nomornya disusun dari nomor BAST / Rekap Modal dengan format `nomor-invoice/INV/nomor-pesanan`, misalnya `13005280/INV/PO6AE7D78048178`. Kalau Invoice diunggah, nomor invoice yang dipakai. Keterangan di bawah kolom menunjukkan asal nomornya.
- **Simpan otomatis diperbaiki:** dokumen yang diunggah di satu menu lalu langsung pindah ke menu lain tetap tersimpan dan langsung tampil. Sebelumnya menu tujuan bisa menampilkan data lama dan menimpanya.

## Perubahan v1.5.3

- **Uraian Rekap PFK / NTPN mengikuti uraian Kwitansi** untuk setoran pajak SIPLah dengan No. BKU yang sama. Kalimatnya diawali "Setor" + jenis pajak, dan tanggal pesanan di belakangnya dibuang:
  - Kwitansi: *Belanja Lemari Besi OMS 2P 001 pada belanja Siplah sesuai pesanan nomor PO6AE7D78048178 tanggal 02/11/2026*
  - Rekap PFK: *Setor PPN Belanja Lemari Besi OMS 2P 001 pada belanja Siplah sesuai pesanan nomor PO6AE7D78048178*
- Kalau uraian kwitansi diubah, uraian setoran pajaknya ikut berubah otomatis.
- Kalau uraian di Rekap PFK diketik sendiri, uraian itu tidak lagi diubah otomatis.

## Perubahan v1.5.4

- **Tambah setoran di Rekap PFK / NTPN:** kolom **No. BKU belanja** menampilkan daftar pilihan dari BKU yang diunggah, misalnya *BPU54 · 1.590.000 · Perjalanan Dinas…*. Bisa dipilih, atau diketik lalu dipilih dari saran yang muncul.
- Setelah No. BKU dipilih, **Uraian pengeluaran terisi otomatis** dari uraian belanja di BKU, diawali jenis pajaknya. Contohnya *Setor PPh 23 Perjalanan Dinas Luar Daerah Luar Provinsi (Kategori I)-Penginapan, …*. Kalau jenis pajak diganti, awalan "Setor …" ikut berganti. Uraian yang sudah Anda ketik sendiri tidak ditimpa.

## Perubahan v1.5.5

- Kolom **No. BKU belanja** di Rekap PFK / NTPN sekarang berupa **dropdown**. Setiap kali diklik, semua pilihan belanja dari BKU selalu muncul, termasuk setelah salah satu dipilih. Kalau bulan itu belum punya BKU, kolomnya tetap berupa isian biasa.

## Perubahan v1.6.0 — Cover laporan

- Di **Cetak Laporan** ada 3 cover baru di daftar dokumen (tidak tercentang otomatis):
  1. **Cover Utama SPJ Fisik**: LAPORAN PERTANGGUNG JAWABAN … SEMESTER 1 (SATU) BULAN JANUARI S/D JUNI TAHUN …, lengkap dengan logo sekolah dan nama sekolah, kecamatan, kabupaten, serta provinsi.
  2. **Cover Laporan Pertanggungjawaban (bulanan)**: … BULAN NOVEMBER, TAHUN ANGGARAN ….
  3. **Cover Laporan Penatausahaan (bulanan)**.
- Begitu salah satu cover dicentang, muncul kartu **Pengaturan Cover**:
  - **Warna latar** tiap cover bisa dipilih bebas. Ada tombol **Bawaan** untuk kembali ke warna awal dan **Putih** untuk tanpa warna.
  - **Logo cover utama** bisa diunggah. Kalau belum diunggah, dipakai logo dari kop sekolah (kop SPTJM).
  - **Semester / Dari bulan / Sampai bulan** untuk cover utama. Kalau dibiarkan *Otomatis*, semester 1 = Januari s/d Juni dan semester 2 = Juli s/d Desember, mengikuti bulan laporan.
  - Semua pengaturan cover tersimpan otomatis.
- Nama sekolah, kecamatan, **kabupaten**, dan **provinsi** diambil dari **Pengaturan › Profil**. Kolom kabupaten dan provinsi baru ditambahkan di sana.
- **Kwitansi:** isi setelah tanda titik dua kini rata. Baris uraian yang panjang turun tepat di bawah awal teks, tidak lagi di bawah label.
