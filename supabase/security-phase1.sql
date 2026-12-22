-- ============================================================================
-- Timmy Studio — Security Phase 1 (idempotent, tidak menghapus/mereset data)
-- JALANKAN DI STAGING DULU. Jalankan SETELAH kode baru ter-deploy (api/auth.js,
-- api/admin-tokens.js, api/orders.js) dan env var Vercel terisi, karena skrip ini
-- mencabut akses anon langsung ke tabel-tabel tersebut.
-- Backup dulu: Supabase Dashboard > Database > Backups.
-- ============================================================================

-- 1) users: email unik (case-insensitive) --------------------------------------
create unique index if not exists users_email_lower_uidx on public.users (lower(email));

-- 2) users: anon/authenticated tidak boleh membaca/menulis password_hash, tidak boleh INSERT.
--    (REVOKE kolom tidak efektif bila ada GRANT tingkat tabel, jadi cabut lalu beri ulang per kolom.)
do $$
declare cols text; upd text;
begin
  select string_agg(quote_ident(column_name), ', ') into cols
    from information_schema.columns
   where table_schema = 'public' and table_name = 'users' and column_name <> 'password_hash';
  select string_agg(quote_ident(column_name), ', ') into upd
    from information_schema.columns
   where table_schema = 'public' and table_name = 'users' and column_name not in ('password_hash', 'id');
  execute 'revoke select, insert, update on public.users from anon, authenticated';
  execute format('grant select (%s) on public.users to anon, authenticated', cols);
  execute format('grant update (%s) on public.users to anon, authenticated', upd);
  -- DELETE tetap seperti semula (dipakai Admin > Pengguna) sampai Phase 2.
end $$;
-- CATATAN: kolom baru di tabel users harus di-GRANT SELECT manual agar terbaca dari browser.

-- 3) activation_tokens: kini hanya diakses server (service role) --------------
create unique index if not exists activation_tokens_code_uidx on public.activation_tokens (token_code);
alter table public.activation_tokens drop constraint if exists activation_tokens_status_chk;
alter table public.activation_tokens add constraint activation_tokens_status_chk check (status in ('unused', 'used')) not valid;
alter table public.activation_tokens enable row level security;
revoke all on public.activation_tokens from anon, authenticated;

-- 4) orders: berisi nama & WhatsApp pelanggan; kini hanya via /api/orders ------
alter table public.orders enable row level security;
revoke all on public.orders from anon, authenticated;

-- 5) Cek hasil (harus 0 baris / false untuk anon) -------------------------------
-- select has_column_privilege('anon', 'public.users', 'password_hash', 'select');   -- false
-- select has_table_privilege('anon', 'public.activation_tokens', 'select');         -- false
-- select has_table_privilege('anon', 'public.orders', 'select');                    -- false

-- ============================================================================
-- BELUM DICAKUP (Phase 2): weddings, guests, planner_*, templates, site_settings,
-- storage.objects — masih terbuka via anon key. Lihat SECURITY-REPORT.md.
-- ============================================================================
