ECA GLOW - APLIKASI PENJUALAN SKINCARE ONLINE BERBASIS CLOUD
Produk: SKIN1004 | Teknologi: HTML, CSS, JavaScript, Supabase

ISI FOLDER (semua file sejajar, tinggal upload)
  index.html     tampilan (login, katalog, keranjang, pesanan, halaman admin)
  app.js         logika aplikasi
  config.js      URL dan anon key Supabase  <-- WAJIB DIISI
  style.css      desain
  supabase.sql   database + akun contoh  <-- jalankan di Supabase
  images/        foto produk (lihat images/CARA-ISI-FOTO.txt)

LANGKAH 1 - SIAPKAN SUPABASE
  1. Buat project di supabase.com
  2. SQL Editor > New query > tempel seluruh isi supabase.sql > Run
  3. Project Settings > API > salin Project URL dan anon public key ke config.js
  4. Authentication > Providers > Email > matikan "Confirm email" (untuk uji coba)

LANGKAH 2 - COBA DI KOMPUTER
  VS Code > pasang ekstensi Live Server > klik kanan index.html > Open with Live Server

AKUN CONTOH (dari supabase.sql)
  Admin   : admin / admin123
  Pembeli : elga@gmail.com / elga123
  Ganti password ini sebelum website dipublikasikan.

LANGKAH 3 - UPLOAD KE GITHUB
  1. github.com > New repository (mis. eca-glow), centang Public, Create
  2. Klik "uploading an existing file"
  3. Seret SEMUA isi folder ini (index.html, app.js, config.js, style.css,
     supabase.sql, README.txt, dan folder images) ke halaman itu
  4. Klik "Commit changes"

LANGKAH 4 - TAYANGKAN ONLINE (GitHub Pages, gratis)
  1. Di repository: Settings > Pages
  2. Source: "Deploy from a branch", Branch: main, folder: / (root), Save
  3. Tunggu 1-2 menit, alamat website muncul di halaman yang sama
     (bentuknya https://namaanda.github.io/eca-glow/)
  4. Di Supabase: Authentication > URL Configuration, isi Site URL dengan alamat itu

CATATAN
  - anon key aman ada di GitHub karena data dilindungi aturan RLS di supabase.sql.
    Jangan pernah menaruh "service_role key" di file mana pun.
  - Pengujian: login admin dan pembeli, CRUD produk, checkout, upload bukti bayar,
    verifikasi admin, dan buka dari HP.
