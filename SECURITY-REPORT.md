# Laporan Keamanan Invitra — Fase 1 + Fase 2 (tabel)

Status keseluruhan: **Fase 1 dan Fase 2 bagian tabel (data, RLS, otorisasi) selesai di kode. Masih terbuka: Storage dan audit XSS (Fase 2b).** Celah #9 di bawah menjadi FIXED hanya setelah `supabase/security-phase2.sql` dijalankan.
Tidak ada klaim keamanan 100%. Pengujian dilakukan statis dan unit-level; **belum ada uji end-to-end di staging.**

## 0. Lakukan SEKARANG (tidak menunggu deploy)
1. **Rotasi service_role key Supabase project `kxaxnanyemagypsusfed`.** Key ini tertulis di `api/asset-copier.js` (versi sebelum perbaikan) dan ikut di repo GitHub/ZIP. Key ini melewati RLS sepenuhnya. Anggap sudah bocor. Supabase > Project Settings > API > reset key.
2. **Ganti password admin `admin@platformnikah.id`.** Kode lama menanam `admin123` dan akun itu otomatis dibuat dengan password tersebut.
3. Jika repo GitHub publik, bersihkan riwayat commit (git filter-repo) atau anggap seluruh secret lama terekspos.

## 1. Temuan & status
| # | Temuan | Risiko | Status |
|---|--------|--------|--------|
| 1 | service_role key + passcode `admin123` tertanam di `api/asset-copier.js` | Critical | FIXED di kode (env var); **NEEDS CONFIGURATION: rotasi key** |
| 2 | Login 100% di browser; peran admin dibaca dari localStorage; admin hardcoded `admin123` | Critical | FIXED untuk login/sesi (server-side, bcrypt, cookie HttpOnly). Lihat #9 |
| 3 | Password disimpan plaintext & dibandingkan di browser | Critical | FIXED (bcrypt cost 12; migrasi otomatis saat login + skrip massal) |
| 4 | Admin > Pengguna menampilkan password pengguna | High | FIXED (tidak ditampilkan; set password lewat API admin) |
| 5 | Tabel `activation_tokens` terbaca anon key (siapa pun bisa mengambil token gratis) | Critical | FIXED setelah SQL fase 1 dijalankan; akses hanya via `/api/admin-tokens` |
| 6 | Token pendek (4 karakter, `Math.random`) | High | FIXED untuk token baru (10 karakter, CSPRNG). Token lama tetap valid dan lebih lemah; dibatasi rate limit |
| 7 | Race condition pemakaian token | Medium | FIXED (klaim atomik `status=unused` -> `used`, rollback bila gagal) |
| 8 | Tabel `orders` (nama+WA pelanggan) terbaca/tertulis anon; harga dari browser | High | FIXED setelah SQL fase 1; harga dihitung ulang di server, status dikunci |
| 9 | RLS nonaktif di `weddings`, `guests`, `planner_*`, `templates`, `site_settings`; `users` bisa di-UPDATE (termasuk `role`) dan DELETE oleh anon | Critical | FIXED di kode (`api/data.js`, role dikunci). **NEEDS CONFIGURATION: jalankan `security-phase2.sql` setelah deploy** |
| 10 | Storage `wedding-media`: unggah/hapus lewat anon key dari browser; tidak ada verifikasi isi file | High | NOT FIXED (Fase 2b) |
| 11 | ~170 pemakaian `innerHTML` (terbanyak `invitation-core.js`, `templates.html`, `media.html`) dengan data pengguna | High | NOT FIXED (perlu audit per titik; toast sudah di-escape) |
| 12 | Sesi 30 hari di localStorage | Medium | FIXED: cookie HttpOnly 7 hari, tidak valid bila password berubah |
| 13 | Tanpa security headers | Medium | FIXED (CSP, HSTS, nosniff, frame, referrer, permissions). CSP masih `unsafe-inline` karena skrip inline |
| 14 | CSRF | Medium | FIXED untuk endpoint baru (cek Origin + SameSite=Lax). Endpoint Supabase langsung tidak terlindungi (Fase 2) |
| 15 | Stack/pesan error DB bocor ke klien | Low | FIXED di endpoint baru dan asset-copier |
| 16 | Pembayaran | - | Tidak ada QRIS/webhook/payment gateway di kode; alurnya pesanan manual via WhatsApp. Tidak ada status "lunas" yang bisa diubah dari frontend publik. Verifikasi manual oleh admin. |
| 17 | `*.bak` dan `GEMINI.md` ikut repo (GEMINI.md memuat URL/anon key proyek lama) | Low | `.bak` masuk `.gitignore`; hapus dari repo secara manual |

## 2. Fase 2: arsitektur akses data
Semua `supabaseClient.from(...)` di browser kini diarahkan oleh `assets/js/config.js` ke `POST /api/data` (halaman dashboard/admin tidak perlu ditulis ulang). Server (`api/data.js`) memutuskan per request:
- **anon:** hanya undangan *terbit* (by slug), nama+tanggal pemilik undangan terbit, buku tamu (kolom dibatasi, maks 50), lookup nama tamu tanpa wildcard, kirim RSVP (field dibatasi, rate limit 15/jam/IP/undangan), katalog template, harga/WA admin.
- **user:** filter `user_id = sesi` dipaksa di server; `user_id` dari klien diabaikan; `wedding_id` diverifikasi milik sendiri; update `users` hanya `name, phone, wedding_date, catering_ratio_buffet, total_budget, manual_estimated_cost` (role/email/password/expires_at ditolak); `password_hash` tidak pernah dikirim ke klien.
- **admin:** peran dibaca ulang dari DB di tiap request; update/hapus wajib filter; tidak bisa ubah role/hapus akun sendiri; setiap tulis admin dicatat di log Vercel (`evt: admin_write`).
- Nama kolom/operator di-whitelist, nilai di-encode (tes injeksi lulus), error DB dipetakan ke pesan generik.

## 2b. Masih terbuka (belum dikerjakan)
- **Storage:** unggah/hapus masih langsung dari browser. Rencana: URL unggah bertanda tangan dari server (path dipaksa `users/{id}/…`, `templates/`/`admin/` khusus admin), batas ukuran, allowlist ekstensi/MIME, cek magic bytes setelah unggah, hapus via server.
- **XSS:** audit ~170 `innerHTML` (buku tamu publik sudah memakai `escapeHtml`; yang lain belum diperiksa satu per satu), lalu perketat CSP.
- Log admin masih di log Vercel, belum tabel permanen; rate limit masih di memori per instance.

## 3. File diubah / ditambah
Baru: `api/auth.js`, `api/admin-tokens.js`, `api/orders.js`, `api/data.js`, `api/_lib/security.js`, `supabase/security-phase1.sql`, `supabase/security-phase2.sql`, `tests/data.test.js`, `tests/client-contract.test.js`, `scripts/migrate-passwords.js`, `tests/security.test.js`, `package.json`, `SECURITY-REPORT.md`.
Diubah: `api/asset-copier.js`, `assets/js/config.js` (klien data), `assets/js/invitation-core.js` (RSVP menyertakan `wedding_id`), `GEMINI.md` (hapus instruksi mematikan RLS), `assets/js/orders.js`, `login.html`, `register.html`, `dashboard/settings.html`, `admin/users.html`, `admin/tokens.html`, `admin/orders.html`, `vercel.json`, `.gitignore`, `.env.example`.
Desain UI, template undangan, katalog, dan demo tidak disentuh.

## 4. Database / migration
`supabase/security-phase1.sql` (idempotent, tidak menghapus data): index unik email, cabut akses anon ke `password_hash` dan INSERT `users`, kunci `activation_tokens` dan `orders` (RLS + revoke). Jalankan **setelah** deploy kode dan env terisi.

## 5. Dependency
Tambah `bcryptjs ^2.4.3`. **Belum terpasang/teruji di lingkungan saya (tanpa internet).** Vercel akan menjalankan `npm install`. Jalankan `npm audit` sendiri.

## 6. Environment variable (Vercel)
`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` (key BARU hasil rotasi), `SESSION_SECRET` (min 32 acak), `DEST_SUPABASE_URL`, `DEST_SUPABASE_SERVICE_ROLE_KEY`, `COPIER_PASSCODE` (min 12). Status: **NEEDS CONFIGURATION**.

## 7. Hasil pengujian
- 27 tes lulus (`npm test`): helper keamanan, 19 skenario otorisasi `api/data.js` (anon/user/admin, IDOR, mass assignment, privilege escalation, RSVP publik, injeksi filter/kolom), dan kontrak klien-server memakai `config.js` asli.
- Tes memakai database tiruan; **belum diuji ke Supabase/Vercel asli dan belum di browser.**
- Sintaks `node --check` lulus untuk semua API dan skrip inline halaman yang diubah.
- **Belum diuji:** alur login/registrasi nyata, bcrypt, SQL injection/XSS/CSRF dinamis, brute force di staging, upload, `npm run build/lint` (tidak ada build/lint pada proyek statis ini), dan CSP terhadap semua halaman/embedding pihak ketiga. Uji CSP di staging; bila ada resource terblokir, longgarkan domain spesifik.

## 8. Perubahan perilaku yang terlihat
- Semua pengguna yang sudah login akan **keluar sekali** (belum punya cookie sesi).
- Pesan login jadi generik: "Email atau kata sandi salah."
- Password minimal 8 karakter, huruf + angka (untuk akun baru / ganti password; login lama tetap diterima).
- Batas: 5 gagal login/email dan 30/IP per 15 menit. Rate limit berada di memori per instance Vercel, jadi **bukan perlindungan penuh**; untuk produksi gunakan Upstash/Vercel KV.

## 9. Urutan deploy
1) Rotasi key + isi env. 2) Deploy ke preview/staging. 3) Uji **setiap halaman** dashboard (budget, checklist, tamu, undangan, extras, pengaturan), admin (pengguna, template, harga, token, pesanan, media), undangan publik `/u/slug` + RSVP + buku tamu, login/registrasi. 4) Jalankan `security-phase1.sql` lalu `security-phase2.sql` di staging, uji ulang semuanya. 5) `node scripts/migrate-passwords.js` (dry-run, lalu `--apply`) setelah backup. 6) Ulangi di produksi. 7) Rencanakan Fase 2.
