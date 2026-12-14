# Pembaruan Portal FG, Google Calendar, dan Pengecekan RAW

## Ringkasan perubahan

1. **Pengaturan > Tim Fotografer**: setiap FG memiliki email, nomor WhatsApp, dan pilihan "Kirim undangan Google Calendar". Di bagian atas tersedia status Google Calendar, tombol "Sinkron Sekarang", dan tombol "Hubungkan Ulang Google".
2. **Google Calendar (acara sesi foto)**: saat FG ditugaskan (melalui Jadwal FG, Edit Data, atau Assign FG Massal), sistem membuat acara di kalender akun Google admin dan mengundang email FG. Isi acara: data klien dari form, tautan WhatsApp klien dengan format chat H-1 yang sudah terisi, tautan folder utama klien, dan tautan Portal Tim FG. Bila FG diganti, undangan FG lama dibatalkan. Bila jadwal berubah, acara ikut diperbarui. Bila booking dibatalkan atau klien dihapus, acara dihapus.
3. **Google Calendar (tugas upload RAW)**: setelah klien menyetor list edit, FG mendapat acara seharian berstatus Free berisi daftar kode foto dan tautan folder RAW. Selama RAW belum lengkap, acara digeser ke tanggal hari ini setiap kali web admin terbuka (tanpa email harian). Acara dihapus otomatis setelah RAW lengkap.
4. **Pengecekan folder RAW**: isi subfolder RAW dicocokkan dengan list edit klien berdasarkan nama file, tanpa melihat ekstensi dan huruf besar/kecil (IMG_0412 cocok dengan IMG_0412.CR3). Pengecekan berjalan saat web admin dibuka, setiap 15 menit selama web admin terbuka, dan segera setelah FG menekan "RAW Selesai Diunggah". Hasilnya berupa penanda internal di dalam tahap 05 Editing dan tidak tampil di portal klien.
5. **Portal Tim FG**: FG memilih namanya (tersimpan di perangkat), lalu melihat daftar kliennya: Tugas Upload RAW Tertunda, Jadwal Sesi Mendatang, Menunggu Klien Memilih Foto, dan Riwayat. Klik nama klien untuk membuka detail: data form klien (WhatsApp, Instagram, kampus, lokasi, paket, add-on, catatan konsep), status tahap, tombol "Chat Klien via WA", folder utama/JPG/RAW/Edited, list edit beserta progres RAW (kode merah = belum ada, hijau = sudah ada), dan tombol status (JPG Selesai Diunggah dengan konfirmasi, RAW Selesai Diunggah). Tautan di Google Calendar langsung membuka detail klien yang bersangkutan.
6. **Panel detail klien (admin)**: bagian baru "Alur Kerja FG" menampilkan status undangan Calendar, progres RAW, tombol "Ingatkan FG via WA" (pesan berisi kode yang belum ada dan tautan folder RAW), "Cek Folder RAW Sekarang", dan "Tandai RAW Lengkap Manual".
7. **Notifikasi admin**: bila RAW belum lengkap sejak H+1 setelah klien menyetor list, muncul notifikasi "RAW Belum Lengkap" di lonceng. Notifikasi hilang sendiri setelah RAW lengkap.
8. **Perbaikan penguncian folder**: bila penguncian subfolder JPG/Edited/Announcement (tahap 03) gagal, kegagalan dicatat di log dan sistem mencoba lagi otomatis saat Google terhubung.

## Langkah pemasangan (urutan penting)

1. **Jalankan SQL** `supabase/migrations/20261214_fg_calendar_raw.sql` di Supabase > SQL Editor. Perhatikan hasil query terakhir (daftar kebijakan RLS tabel `fg_updates`). Bila ada kebijakan INSERT yang membatasi nilai `action`, tambahkan `'mark_raw_uploaded'` ke kebijakan tersebut. Bila kolom `action` bertipe enum (bukan teks), tambahkan nilai enum `mark_raw_uploaded` terlebih dahulu.
2. **Aktifkan Google Calendar API** di Google Cloud Console pada proyek yang sama dengan OAuth Client Google yang dipakai Supabase (APIs & Services > Library > Google Calendar API > Enable).
3. **Tambahkan scope** `https://www.googleapis.com/auth/calendar.events` pada OAuth consent screen proyek tersebut.
4. Unggah (deploy) versi web baru.
5. Buka web admin, masuk ke **Pengaturan > Tim Fotografer**, klik **Hubungkan Ulang Google**, lalu setujui izin Google Calendar pada halaman persetujuan.
6. Isi email dan nomor WhatsApp setiap FG. Centang "Kirim undangan Google Calendar" hanya untuk FG yang memakai Google Calendar.

## Langkah uji dengan satu klien contoh

1. Buat atau pilih satu klien uji berstatus 01 Booking Confirmed dengan tanggal sesi di masa depan dan folder Drive yang sudah terbentuk.
2. Tugaskan FG uji (email Anda sendiri dengan Calendar aktif). Dalam beberapa detik, cek: undangan masuk ke email/kalender FG; acara berisi data klien, tautan WhatsApp, folder utama, dan tautan portal.
3. Ubah jam sesi klien. Pastikan acara di kalender ikut berubah.
4. Buka Portal Tim FG, pilih nama FG uji, buka klien tersebut. Uji tombol "Chat Klien via WA" (pesan harus sudah terisi).
5. Tekan "JPG Selesai Diunggah" lalu konfirmasi. Setelah web admin memproses antrean, status klien menjadi 03 Photo Gallery dan subfolder JPG terkunci (Viewer).
6. Dari portal klien, pilih beberapa foto dan setor list edit. Pastikan acara "Upload RAW" muncul di kalender FG hari ini dan klien muncul di "Tugas Upload RAW Tertunda" pada portal FG (tekan Refresh).
7. Unggah sebagian file RAW (nama asli) ke subfolder RAW, tekan "RAW Selesai Diunggah" di portal FG. Setelah diproses, portal menampilkan progres (misalnya 2/3) dan kode yang belum ada.
8. Unggah sisa file. Setelah pengecekan berikutnya (atau klik "Cek Folder RAW Sekarang" di panel admin), status RAW menjadi lengkap dan acara "Upload RAW" hilang dari kalender.
9. Ganti FG klien uji ke FG lain. Pastikan undangan FG lama dibatalkan.

## Catatan

- Semua proses Calendar dan pengecekan RAW berjalan di browser admin. Bila web admin tidak dibuka, proses tertunda dan dilanjutkan saat admin membuka web.
- Sesi Google pada browser berlaku terbatas (sekitar 1 jam). Bila kedaluwarsa, Pengaturan > Tim Fotografer menampilkan peringatan; klik "Hubungkan Ulang Google".
- Pencocokan RAW mengandalkan nama file asli kamera. Bila FG mengganti nama file, gunakan "Tandai RAW Lengkap Manual".
- Nomor WhatsApp klien kini tampil di Portal Tim FG dan dapat dilihat oleh siapa pun yang memegang kode akses tim.
- FG yang tidak memakai Google Calendar tetap menerima semua informasi melalui Portal Tim FG.
