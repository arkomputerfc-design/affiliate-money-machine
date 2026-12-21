# Affiliate Money Machine — Fase 1

Starter project React + Vite + Supabase untuk aplikasi affiliate pribadi Shopee dan TikTok.

## Struktur

```text
affiliate-money-machine/
├── src/
│   ├── lib/supabase.js
│   ├── App.jsx
│   ├── main.jsx
│   └── styles.css
├── supabase/
│   └── schema.sql
├── .env.example
├── index.html
├── package.json
└── vite.config.js
```

## Menjalankan lokal

1. Buat project Supabase baru.
2. Buka **SQL Editor**, jalankan seluruh isi `supabase/schema.sql`.
3. Aktifkan Email provider pada Authentication → Providers.
4. Buat akun pemilik melalui Authentication → Users (atau gunakan sign-up yang nanti ditambahkan).
5. Salin `.env.example` menjadi `.env`.
6. Isi `VITE_SUPABASE_URL` dan `VITE_SUPABASE_ANON_KEY` dengan URL dan publishable/anon key dari project Supabase.
7. Jalankan:

```bash
npm install
npm run dev
```

## Deploy Vercel

1. Push seluruh folder proyek ke repository GitHub baru bernama `affiliate-money-machine`.
2. Import repository tersebut di Vercel.
3. Framework preset: Vite; Build command `npm run build`; Output directory `dist`.
4. Tambahkan environment variables yang sama dengan `.env`.
5. Deploy.

## Keamanan penting

- RLS aktif untuk semua tabel aplikasi.
- Setiap baris memiliki `user_id`; policy membatasi akses ke `auth.uid()`.
- Frontend hanya menggunakan publishable/anon key. Jangan pernah memasukkan `service_role` key, secret AI, atau token affiliate ke variabel `VITE_`.
- Activity log tidak dapat diubah atau dihapus melalui role `authenticated`.
- Jangan menonaktifkan RLS untuk memperbaiki error. Perbaiki policy atau query-nya.
- SQL ini fondasi awal. Sebelum membuka registrasi publik, tambahkan mekanisme allowlist/invite agar aplikasi tetap khusus pemilik.

## Catatan

Skema mencakup tabel inti untuk akun affiliate, produk, tautan, ide/aset konten, kampanye, publikasi, performa, komisi, audit, dan antrean otomasi. Integrasi API dan worker belum diaktifkan pada Fase 1.