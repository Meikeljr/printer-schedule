# Aplikasi Web Pencatatan Isi Ulang Tinta Printer

Aplikasi web berbasis **React, Node.js (Express), dan PostgreSQL** untuk mengelola data printer dan riwayat pengisian tinta. Dashboard menampilkan umur pengisian terakhir, status pengingat, serta riwayat dan porsi tinta yang ditambahkan.

Impor Excel menerima kolom:
- **nama** (Petugas / PIC)
- **departement** (Departemen)
- **printer** (Kode jenis tinta, misalnya `003` atau `664`)
- **jenis tinta** (Warna tinta: Hitam, Magenta, Biru, atau Kuning)
- **tanggal** (Tanggal pengisian terakhir)
- **ID** (Opsional; diabaikan saat impor)

---

## 🌟 Fitur Utama

1. **Status pengisian**: Menampilkan umur isi ulang untuk setiap warna tinta: Aman (<30 hari), Menipis (30–60 hari), Kritis (>60 hari), atau Belum tercatat.
2. **Dashboard per kelompok**: Mengelompokkan data berdasarkan PIC, departemen, dan jenis tinta, dengan catatan tanggal terpisah untuk setiap warna.
3. **Porsi isi ulang**: Saat mencatat isi ulang, pilih 1/4 (25%), 1/2 (50%), 3/4 (75%), atau penuh (100%). Porsi dan tanggal tampil pada riwayat. Riwayat lama dan catatan impor yang tidak menyimpan porsi diisi 100%.
4. **Riwayat**: Menampilkan tanggal, petugas, porsi, jeda antar pengisian, dan rata-rata jeda.
5. **Kelola PIC**: Edit nama, departemen, dan jenis printer untuk satu kelompok; dapat menghapus satu kelompok beserta warna tintanya.
6. **Impor Excel**: Format umum `ID, Nama, Departement, Printer, Jenis Tinta, Tanggal`. Impor hanya memperbarui data yang sudah terdaftar. Baris yang tidak cocok atau tidak memiliki warna dilewati.
7. **Ekspor Excel**: Mengunduh laporan seluruh data tinta dalam format `.xlsx`.
8. **Pencarian dan filter**: Cari PIC, departemen, atau jenis tinta; filter data dan urutkan daftar. Kartu tinta lebih dari 60 hari dapat digunakan sebagai filter cepat.
9. **Ringkasan dan pagination**: Menampilkan jumlah kelompok tinta dan tinta yang melewati batas 60 hari. Pilihan halaman: 10, 25, atau 50 kelompok.
10. **Database PostgreSQL**: Backend menggunakan PostgreSQL dan dapat dihubungkan ke Supabase.

### Jenis Tinta Printer

- **Epson 664**: L110, L120, L360
- **Epson 003**: L3110, L3210, L3250, L3251
- **Brother LC400 / LC77XL**: Brother MFC-J6710DW

---

## 🚀 Cara Menjalankan Aplikasi

### Opsi A: Jalankan dengan 1-Click Batch File (Windows)
Klik ganda file `start-all.bat` di direktori ini:
```cmd
C:\Users\Meikel\Documents\Printer\start-all.bat
```
Script akan otomatis menjalankan server Backend (Port 5000) dan Frontend React (Port 3000).

---

### Opsi B: Jalankan Secara Manual via Terminal

#### 1. Pasang dan jalankan backend
```bash
cd server
npm ci
npm start
```
Backend berjalan di `http://localhost:5000`.

#### 2. Pasang dan jalankan frontend
Buka terminal kedua dari direktori proyek:
```bash
cd client
npm ci
npm run dev
```
Aplikasi tersedia di `http://localhost:3000`. Frontend development meneruskan permintaan `/api` ke backend lokal di port 5000.

---

## 🔐 Login dan Keamanan

Semua endpoint `/api` (kecuali `/api/health` dan `/api/auth/login`) wajib login. Atur kredensial admin melalui environment variable backend:

```env
ADMIN_USERNAME=admin
ADMIN_PASSWORD=<password-kuat>
SESSION_SECRET=<string-acak-panjang>
```

- Sesi disimpan pada cookie `HttpOnly`, `SameSite=Lax`, dan `Secure` saat diakses lewat HTTPS, berlaku 8 jam.
- Password diverifikasi dengan `scrypt` dan perbandingan waktu-konstan.
- Percobaan login dibatasi 5 kali gagal per 15 menit per alamat IP.
- Jika `ADMIN_PASSWORD` belum diatur, login ditolak (aplikasi tidak terbuka tanpa autentikasi).
- Di Render, isi `ADMIN_PASSWORD` pada Environment (dan biarkan `SESSION_SECRET` dibuat otomatis oleh blueprint). Frontend menampilkan halaman login dan tombol **Keluar**.

---

## 📊 Data Printer dan Impor Excel

Workbook contoh tersedia di `Sampel_data_printer.xlsx`. Daftar awal yang digunakan backend disimpan di:
```text
server/printer_roster.json
```
Roster tersebut diselaraskan otomatis saat backend dijalankan. Tanggal pengisian awal kosong hingga isi ulang dicatat. Gunakan **Tambah Data** untuk memasukkan data baru.

File aktivitas isi ulang dengan kolom `ID, Nama, Departement, Printer, Jenis Tinta, Tanggal` dapat diimpor. Kolom `Printer` berisi kode/jenis printer dan `Jenis Tinta` berisi warna. Impor mencocokkan PIC, departemen, printer, dan warna dengan data yang sudah terdaftar; impor tidak membuat PIC atau printer baru.

---

## 🗄️ Konfigurasi Supabase PostgreSQL

1. Buat proyek di [Supabase](https://supabase.com/) dan tunggu sampai database siap.
2. Dari dashboard proyek, buka **Connect** dan salin connection string PostgreSQL. Untuk service Render, gunakan alamat **Session pooler** jika direct connection tidak dapat dijangkau melalui IPv4.
3. Jalankan migrasi SQL di `supabase/migrations/` melalui **SQL Editor** Supabase. Backend membuat tabel yang belum ada, menambahkan kolom porsi bila belum tersedia, dan mengisi riwayat lama yang kosong sebagai 100%.
4. Jangan masukkan password ke Git atau kode frontend. Simpan connection string sebagai environment variable `DATABASE_URL` di Render.

Untuk development lokal, isi `server/.env` (jangan commit file ini) dengan salah satu konfigurasi PostgreSQL berikut.

Connection string:

```env
PORT=5000
DATABASE_URL=postgresql://postgres:<password>@<host>:5432/postgres
DB_SSL=true
```

Atau gunakan pengaturan terpisah untuk PostgreSQL lokal:

```env
PORT=5000
DB_HOST=localhost
DB_PORT=5432
DB_NAME=printer_refill_local
DB_USER=<user-postgresql>
DB_PASSWORD=<password>
DB_SSL=false
```

Ganti placeholder dengan kredensial database yang benar. `DB_PORT` harus port PostgreSQL (umumnya `5432`, atau port lain yang dipilih saat memasang database lokal); jangan gunakan port MySQL `3306`. Untuk Supabase, gunakan connection string dan `DB_SSL=true`. Struktur tabel tersedia di `server/schema.sql`. Saat backend dijalankan, daftar printer dari `server/printer_roster.json` diselaraskan tanpa menghapus catatan yang sudah ada.

Backend menjalankan `SELECT 1` setiap 72 jam selama proses backend tetap hidup. Interval dimulai kembali ketika backend restart. Ini bukan jaminan agar Supabase Free tidak menjeda proyek: timer berhenti jika backend tidak berjalan, dan Supabase tidak menjamin query keep-alive mencegah jeda otomatis.

### Deploy ke Vercel dan Render

- **Render**: Hubungkan repository GitHub atau gunakan Blueprint dari `render.yaml`. Service memakai direktori root `server`, `npm ci`, dan `npm start`. Tambahkan `DATABASE_URL` pada Environment di Render dengan connection string PostgreSQL Supabase; `DB_SSL=true` sudah didefinisikan di blueprint. SQLite maupun Persistent Disk tidak diperlukan.
- **Vercel**: Impor repository dan atur **Root Directory** ke `client`. Vercel membangun frontend menggunakan `npm run build`; aturan di `client/vercel.json` meneruskan `/api/*` ke backend Render.

Domain backend pada `client/vercel.json` harus sama dengan domain service Render. Endpoint `/api/health` digunakan Render untuk memeriksa koneksi backend dan database. Setelah deploy, periksa log Render untuk pesan bahwa PostgreSQL berhasil diinisialisasi.

Jika dashboard menampilkan respons API kosong atau JSON tidak valid, pastikan backend sudah berjalan, `/api/health` berhasil, dan konfigurasi PostgreSQL (host, port, kredensial, serta SSL) benar. Jangan membagikan password database atau menyimpannya di Git.
