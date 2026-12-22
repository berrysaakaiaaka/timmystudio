# Revisi UI/UX Timmy Studio — design system Hubbuna

Sumber: `www_hubbuna_id-DESIGN.md`. Logika, data, Supabase, dan markup tidak diubah.
Yang diubah hanya lapisan visual.

## Yang berubah

| Area | File | Perubahan |
|---|---|---|
| Halaman publik (beranda, masuk, aktivasi) | `assets/css/site.css` | Token diganti ke palet Hubbuna; lapisan komponen baru di akhir file |
| Dashboard pengantin & admin | `assets/css/style.css` + blok `tailwind.config` di 14 halaman | `slate`/`stone`/`amber` dipetakan ulang ke netral hangat & emas Hubbuna; bayangan dimatikan; tombol pil |
| Login & aktivasi | `login.html`, `register.html` | Konfigurasi Tailwind disamakan; theme-color putih |

## Tidak disentuh (sengaja)

- `u.html`, `assets/js/invitation-core.js`, `assets/js/cover-thumbnail.js`: tampilan undangan untuk tamu.
- Pilihan font & palet tema undangan di `dashboard/invitation.html` dan `admin/templates.html`: itu konten produk (pilihan pengantin), bukan UI aplikasi.
- Logo & favicon.

## Aturan Hubbuna yang diterapkan

- Font: Urbanist untuk semua judul, Plus Jakarta Sans untuk isi dan tombol.
- Warna: charcoal `#1C1917` (aksi utama, judul), emas `#C9A464` (aksen/tombol sekunder), coklat emas `#8A6A30` (tautan, hover), krem `#EFEBE4` (blok bergantian), `#F7F5F1` (kanvas dashboard), garis `#E4E3E3`.
- Tombol semua pil (9999px), tinggi 48px / 40px; hover tombol utama berubah ke `#8A6A30`; disabled 30%.
- Kartu 24px, kolom isian 16px.
- Kedalaman lewat blok warna, tanpa `box-shadow` (kecuali cincin fokus).
- Ornamen dekoratif (bingkai lengkung, sprig, sudut, pola) dilepas; sampul tema undangan jadi pusat visual.
- Penomoran hanya dipakai pada "Cara memesan" (memang berurutan); daftar layanan tidak lagi bernomor.
- Header: logo kiri, navigasi tengah, aksi kanan. Footer charcoal, rata kiri.

## Keputusan yang perlu Anda tahu

1. **Warna status (merah/hijau) di dashboard dipertahankan.** Design system menyatakan tidak ada warna error/sukses, tetapi tabel pembayaran, validasi, dan toast butuh pembeda yang jelas. Kalau ingin ketat, ganti `rose`/`emerald` di blok `tailwind.config`.
2. **Anak tangga `amber 300/500/700/800/900` diturunkan** dari `#C9A464` dan `#8A6A30` karena Tailwind butuh skala penuh. Warna dasarnya tetap token Hubbuna.
3. **Tombol "Tanya admin" (WhatsApp) tidak lagi hijau** agar tetap di palet hangat.
4. **Mode gelap tidak dibuat.** File design system hanya mengukur tema terang.

## Belum diuji

Dashboard dan admin bergantung pada Tailwind CDN dan Supabase, jadi tidak bisa saya render di lingkungan ini.
Yang sudah saya render dan periksa: beranda (desktop & mobile). Mohon cek manual halaman
`dashboard/*` dan `admin/*` setelah deploy, terutama tabel padat dan modal.
