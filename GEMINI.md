# GEMINI.md - Panduan & Aturan Permanen Proyek Timmy Studio

> **Sistem:** All-in-One Wedding Planner & Digital Invitation Platform — Timmy Studio (LIVE on GitHub + Vercel + Supabase)  
> **Domain Resmi (Live):** https://timmystudio.web.id  
> **Repository GitHub:** https://github.com/yogi2610/wedding-planner-and-invitation.git  
> **Branch Utama:** `main`

---

## 1. Kredensial & Konfigurasi Supabase
- **Project URL:** `https://zjrqjneeyiymazyizlyw.supabase.co`
- **Publishable / Anon Key:** `sb_publishable_95FRogiLuqPP_K0kTuKtew_NBH8l6ZM`
- **Storage Bucket:** `wedding-media`
- **SDK Import:** `https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2`

### Catatan Keamanan & RLS (DIPERBARUI - Fase 2)
**JANGAN menjalankan `DISABLE ROW LEVEL SECURITY` dan jangan menaruh service_role key di frontend.**
Semua tabel kini RLS aktif tanpa policy untuk anon/authenticated (`supabase/security-phase2.sql`).
Browser mengakses data lewat `/api/data` (kompatibel dengan `supabaseClient.from(...)` di `config.js`);
server memeriksa sesi, peran, dan kepemilikan. Jika muncul error 42501/403, perbaiki aturan di `api/data.js`
(bukan mematikan RLS). Login/registrasi/ganti password: `api/auth.js`. Token: `api/admin-tokens.js`. Pesanan: `api/orders.js`.
Tes: `npm test`. Laporan: `SECURITY-REPORT.md`.

---

## 2. Struktur Schema & Kolom Database (10 Tabel)

Berikut daftar 10 tabel database beserta nama-nama kolom resmi yang aktif:

### 1. `users`
Tabel pengguna (Admin & Pengantin):
- `id` (uuid / primary key)
- `name` (text / varchar) - Nama lengkap user
- `email` (text / varchar, unique)
- `password_hash` (text / varchar)
- `role` (text) - `'admin'` atau `'user'`
- `wedding_date` (date / timestamp) - Tanggal rencana pernikahan
- `catering_ratio_buffet` (integer / numeric) - Rasio porsi prasmanan (default: 70)
- `total_budget` (numeric / bigint) - Total dana/uang pernikahan yang dimiliki pengantin
- `manual_estimated_cost` (numeric / bigint) - Perkiraan total biaya pernikahan yang diinput pengantin
- `created_at` (timestamp)
- `expires_at` (timestamp)

### 2. `activation_tokens`
Tabel kode token lisensi / pembelian untuk registrasi:
- `id` (uuid / primary key)
- `token_code` (text, unique) - Format contoh: `WED-2027-XXXX`
- `status` (text) - `'unused'` atau `'used'`
- `used_by_user_id` (uuid / reference ke `users.id`)
- `used_at` (timestamp)
- `created_at` (timestamp)

### 3. `templates`
Katalog tema desain undangan digital:
- `id` (uuid / primary key)
- `name` (text) - Nama template
- `slug` (text, unique)
- `category` (text) - Contoh: `'rustic'`, `'modern'`, `'islamic'`, `'luxury'`
- `is_active` (boolean)
- `is_premium` (boolean)
- `preview_url` (text)
- `created_at` (timestamp)

### 4. `weddings`
Data detail acara pernikahan & website undangan:
- `id` (uuid / primary key)
- `user_id` (uuid / foreign key ke `users.id`)
- `template_id` (uuid / foreign key ke `templates.id`)
- `slug` (text, unique) - URL unik undangan, misal: `yogi-rina-829`
- `groom_fullname` (text)
- `bride_fullname` (text)
- `groom_nickname` (text)
- `bride_nickname` (text)
- `groom_parents` (text)
- `bride_parents` (text)
- `groom_ig` (text) - Akun Instagram pria
- `bride_ig` (text) - Akun Instagram wanita
- `groom_photo` (text / url)
- `bride_photo` (text / url)
- `akad_date` (date)
- `akad_time` (text / time)
- `akad_venue` (text)
- `akad_address` (text)
- `akad_maps_url` (text) - Tautan Google Maps lokasi akad
- `resepsi_date` (date)
- `resepsi_time` (text / time)
- `resepsi_venue` (text)
- `resepsi_address` (text)
- `resepsi_maps_url` (text) - Tautan Google Maps lokasi resepsi
- `quote_text` (text) - Teks kutipan/ayat pernikahan
- `quote_source` (text) - Sumber kutipan (misal QS. Ar-Rum: 21)
- `wa_message_template` (text) - Template format pesan undangan WhatsApp
- `audio_url` (text) - URL file musik latar MP3
- `gallery_json` (json / array) - Daftar URL foto prewedding WebP (maks. 8)
- `love_story_json` (json / array) - Rangkaian kisah cinta ({ year, title, story })
- `envelopes_json` (json / array) - Daftar rekening/e-wallet tanda kasih ({ bank, number, holder })
- `custom_theme_json` (json / object) - Palet warna kustom ({ bg, card, text, accent, gift_address })
- `is_published` (boolean)
- `created_at` (timestamp)

### 5. `planner_budgets`
Pos anggaran dan pengeluaran smart wedding planner:
- `id` (uuid / primary key)
- `user_id` (uuid)
- `category` (text) - Contoh: Katering, Venue, Dekorasi, MUA & Busana, Dokumentasi, Seserahan & KUA, Dana Darurat
- `item_name` (text)
- `vendor_name` (text)
- `vendor_contact` (text / varchar) - Nomor telepon / WhatsApp vendor
- `estimated_amount` (numeric / bigint) - Estimasi alokasi dana
- `actual_amount` (numeric / bigint) - Biaya final riil / kontrak vendor
- `paid_amount` (numeric / bigint) - Jumlah dana yang telah dibayar (DP / Lunas)
- `payment_status` (text) - `'unpaid'`, `'dp_1'`, `'termin'`, `'paid'`
- `funding_source` (text) - `'Bersama'`, `'Keluarga Pria'`, `'Keluarga Wanita'`
- `due_date` (date) - Tenggat waktu pembayaran vendor
- `notes` (text)
- `created_at` (timestamp)

### 6. `planner_checklists`
Daftar checklist timeline persiapan pernikahan (16 tahapan):
- `id` (uuid / primary key)
- `user_id` (uuid)
- `task_title` (text) - Judul kegiatan / checklist
- `notes` (text) - Menyimpan kode fase waktu (`H-12_H-6`, `H-6_H-3`, `H-3_H-1`, `H-30_D-Day`) dan catatan berkas
- `is_completed` (boolean) - Status selesai / belum
- `sort_order` (integer) - Urutan tampil (1 - 16)
- `months_before` (integer / numeric) - Berapa bulan sebelum hari H target selesai
- `created_at` (timestamp)

### 7. `planner_items`
Daftar barang seserahan, seragam bridesmaid, panitia PIC, dan rundown acara:
- `id` (uuid / primary key)
- `user_id` (uuid)
- `title` (text) - Nama barang / penerima / nama PIC / nama sesi acara
- `subtitle` (text) - Kategori / ukuran baju / jabatan PIC / rentang jam acara
- `sort_order` (integer)
- `module_type` (text) - `'seserahan'`, `'seragam'`, `'panitia'`, `'rundown'`
- `amount_or_cost` (numeric / bigint) - Estimasi biaya / harga barang
- `status_label` (text) - Status item (contoh: `'Belum Beli'`, `'Sudah Beli'`, `'Belum Diberikan'`, dll)
- `meta_json` (json / jsonb) - Data pendukung (misal: `shop_url`, `phone`, `notes`, `location`, `pic`)
- `created_at` (timestamp)

### 8. `guests`
Buku tamu, RSVP, dan kuota undangan:
- `id` (uuid / bigint primary key)
- `user_id` (uuid / bigint)
- `wedding_id` (uuid / bigint)
- `name` (text) - Nama tamu undangan
- `group_category` (text) - Kategori tamu (`'Keluarga Pria'`, `'Keluarga Wanita'`, `'Teman Pria'`, `'Teman Wanita'`, `'VIP'`)
- `phone_wa` (text) - Nomor WhatsApp tamu
- `invitation_type` (text) - Jenis undangan (`'digital'`, `'cetak'`, `'keduanya'`)
- `estimated_pax` (integer) - Estimasi jumlah porsi/tamu yang dibawa
- `is_link_sent` (boolean) - Status tautan undangan telah dikirim
- `rsvp_status` (text) - `'hadir'`, `'tidak_hadir'`, `'ragu'` (pending)
- `confirmed_pax` (integer) - Jumlah tamu terkonfirmasi hadir
- `wish_message` (text) - Ucapan & doa restu dari tamu
- `rsvp_submitted_at` (timestamp) - Waktu konfirmasi RSVP dikirim
- `created_at` (timestamp)

### 9. `site_settings`
Pengaturan harga lisensi dan kontak transaksi landing page:
- `id` (integer / primary key)
- `normal_price` (numeric / bigint) - Harga utama/normal tanpa diskon (contoh: 199000)
- `discount_price` (numeric / bigint) - Harga setelah diskon (0 jika tidak ada promo)
- `lynkid_url` (text) - **Tidak dipakai lagi** (checkout Lynk.id dihapus). Kolom dibiarkan agar data lama aman.
- `admin_wa` (text) - Nomor WhatsApp admin pemesanan manual (format: 628...). **Sumber tunggal** untuk semua tombol & pesan WhatsApp (`getAdminWa()` di config.js)
- `updated_at` (timestamp)


### 10. `orders`
Pesanan manual via WhatsApp (SQL: `supabase/orders.sql`):
- `id` (uuid / primary key)
- `order_code` (text, unique) - Contoh: `MB-261206-7K3Q`
- `customer_name`, `customer_wa` (format 628...), `customer_email`
- `package_name`, `service_detail`, `template_name`
- `total_price` (numeric) - Harga saat dipesan (setelah diskon bila ada)
- `notes` (text) - Catatan pelanggan
- `status` (text) - `'menunggu_konfirmasi'`, `'menunggu_pembayaran'`, `'diproses'`, `'selesai'` (diubah manual oleh admin di `/admin/orders.html`)
- `token_code` (text) - Token aktivasi yang dikirim ke pelanggan
- `admin_notes` (text), `created_at`, `updated_at`

---

## 3. Aturan Arsitektur Zero-Bloat
1. **Frontend Stack:**
   - HTML5 Semantik murni.
   - Halaman publik (`index`, `login`, `register`) memakai `assets/css/site.css` (konsep Luxury Wedding / Romantic / Modern Editorial; token: ivory `#faf6ef`, champagne `#ebdfcb`, soft gold `#b08d57`, dusty rose `#8e5058`, mulberry `#6a2c3a`, tinta `#3a2a2d`). Ornamen floral/pembatas ada di `assets/img/ornaments.svg` (sprite, dipakai via `<use>`), pola halus di `assets/img/pattern.svg`. Template undangan (`u.html`, `invitation-core.js`, `cover-thumbnail.js`) tidak boleh terpengaruh `site.css`. Tailwind CDN hanya dimuat di login/register untuk komponen toast.
   - Dashboard & admin memakai Tailwind CDN; palet `amber` di-remap ke skala garnet pada `tailwind.config`, dan `body.platform` (style.css) menerapkan font/warna platform. Halaman undangan tamu (`u.html`) sengaja tidak diubah.
   - Google Fonts: `Cormorant Garamond` (judul) & `DM Sans` (isi). `Plus Jakarta Sans` hanya tersisa sebagai opsi font undangan.
   - Icons: Lucide Icons CDN di dashboard/admin; halaman publik memakai SVG inline.
   - Vanilla JavaScript ES6+ modular tanpa framework berat (React/Vue/Next.js).
2. **Backend & Database:**
   - Supabase JS Client v2 via CDN.
   - State session login disimpan di `localStorage` (`platform_nikah_user`, `platform_nikah_session`).
3. **Deployment Vercel:**
   - Routing dikontrol oleh `vercel.json` di root folder.
   - Clean URLs aktif (`cleanUrls: true`).
   - Rewrite otomatis `/u/:slug` menuju `/u.html?slug=:slug`.

---

## 3b. Alur Pemesanan Manual (tanpa payment gateway)
1. Pelanggan mengisi formulir di `/#pesan` (harga dari `site_settings`).
2. Pesanan disimpan ke `orders` (status `menunggu_konfirmasi`), lalu WhatsApp admin dibuka dengan pesan otomatis (`buildOrderMessage` di `assets/js/orders.js`).
3. Admin mengubah status di `/admin/orders.html`, menyertakan token, dan menghubungi pelanggan via WhatsApp.
4. Pelanggan mengaktifkan akun di `/register.html?token=...`.
Nomor admin: `site_settings.admin_wa` (Admin > Pengaturan Harga), fallback statis opsional `ADMIN_WA_FALLBACK` di `config.js`.

---

## 4. ATURAN WAJIB PENGEMBANGAN (MANDATORY RULE)
Setiap kali AI selesai:
1. Membangun fitur baru
2. Melakukan perbaikan bug / refactoring
3. Memperbarui halaman atau file apapun

**WAJIB OTOMATIS** menjalankan serangkaian perintah Git berikut ke branch `main`:
```bash
git add .
git commit -m "<Pesan commit deskriptif yang jelas>"
git push origin main
```
Tujuannya agar deploy otomatis di Vercel langsung sinkron dan website live selalu ter-update secara instan.


---

## Asisten AI (halaman utama `index.html`)
- Bar tombol bawah lama ("Hubungi Admin" + "Pesan paket") dihapus; diganti ikon AI mengambang kanan bawah (`assets/js/ai-agent.js`, gaya `.ia-*` di `site.css`).
- Hanya menjawab seputar layanan Timmy Studio. Aturan topik disusun di server pada `api/_lib/agents.js` (fungsi serverless Vercel). Data harga/paket/tema/FAQ dikirim dari halaman (`TimmyStudioAgent.configure` di `index.html`).
- Endpoint AI: klien hanya memanggil `POST /api/ai-agent`. Server memakai Google Gemini API resmi (SDK `@google/genai`) lewat `api/_lib/ai-provider.js`; konfigurasi dan system instruction tiap agent ada di `api/_lib/agents.js`. Env: `GEMINI_API_KEY` (wajib), `GEMINI_MODEL` (opsional).
- Panel chat: header "Asisten Timmy Studio" + tombol Clear (hapus percakapan, sesi AI baru) + tombol tutup; layar penuh di ponsel.
- Panel chat punya tombol lanjut ke WhatsApp admin (nomor dari `site_settings.admin_wa`). Bila nomor belum diatur, tombol menuju formulir pemesanan.
- Batas: pesan maks 300 karakter, 20 pertanyaan per 5 menit per IP (best-effort).

## Kompatibilitas perangkat
- `copyToClipboard()` di `assets/js/config.js`: salin ke clipboard dengan cadangan `execCommand` (WebView WhatsApp/Instagram, HTTP, perangkat lama). Jangan panggil `navigator.clipboard` langsung.
- Tinggi layar memakai `vh` sebagai cadangan sebelum `dvh` (u.html, style.css, site.css). Kelas Tailwind arbitrer `*-[..dvh]` punya cadangan di blok `@supports not (height: 100dvh)`.
- Kolom isian dipaksa 16px di layar < 768px agar iOS Safari tidak zoom saat fokus.
- Batas dukungan: browser sejak sekitar 2020 (Chrome/Edge 80+, Safari 14.1+, Samsung Internet 13+); kode memakai `?.` dan `??`.

---

## SEO (halaman publik)
- Halaman terindeks (ada di `sitemap.xml`): `/`, `/jasa-undangan-digital`, `/wedding-planner`, `/fitur-undangan-digital`, `/tema-undangan-digital`. Setiap halaman punya title, description, canonical (tanpa `.html`, tanpa slash akhir), OG/Twitter, dan JSON-LD.
- `/u`, `/login`, `/register` = `noindex, follow` (meta + header `X-Robots-Tag` di `vercel.json`). JANGAN di-Disallow di `robots.txt` agar noindex terbaca; `/api` juga jangan di-Disallow (rendering katalog).
- FAQ & daftar layanan di beranda ditulis statis di HTML. Jika mengubah FAQ, ubah HTML dan JSON-LD `FAQPage` bersamaan; jika mengubah `SERVICE_DETAILS` (orders.js), ubah `#service-list`/`#package-list` di index.html. `npm test` (tests/seo.test.js) memeriksa kesinkronannya.
- Harga TIDAK ditulis statis; `Service.offers` di JSON-LD beranda diisi JS dari `site_settings` (`updateOfferSchema`). Jangan menambah Review/AggregateRating tanpa ulasan nyata.
- Font dimuat lewat `<link>` di `<head>` (bukan `@import` di site.css). Halaman baru memakai `assets/js/site-pages.js`; katalog di halaman tema memakai `assets/js/theme-catalog.js`.
- Ubah tanggal `lastmod` di `sitemap.xml` saat konten halaman berubah.
