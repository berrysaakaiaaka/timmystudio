-- ============================================================================
-- Timmy Studio — Security Phase 3: kunci Storage (wedding-media) + pembatas laju persisten
-- Idempotent; tidak menghapus data. Backup dulu.
--
-- URUTAN WAJIB: (1) deploy kode yang memuat api/storage.js dan config.js terbaru,
--               (2) uji unggah/hapus di staging, (3) baru jalankan bagian A.
-- Menjalankan bagian A SEBELUM kode ter-deploy membuat unggah dari dashboard gagal.
-- Bagian B (pembatas laju) aman dijalankan kapan saja, termasuk sebelum deploy.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- A. STORAGE: anon/authenticated tidak boleh menulis/menghapus/mendaftar objek lagi.
--    Pembacaan publik file lewat URL /storage/v1/object/public/... tetap berfungsi
--    (bucket public tidak memerlukan policy SELECT). Tulis/hapus/daftar hanya lewat /api/storage.
-- ---------------------------------------------------------------------------

-- A1. Hapus policy longgar pada objek bucket wedding-media.
do $$
declare r record;
begin
  for r in select policyname from pg_policies
            where schemaname = 'storage' and tablename = 'objects'
              and (coalesce(qual, '') ilike '%wedding-media%' or coalesce(with_check, '') ilike '%wedding-media%')
  loop
    execute format('drop policy if exists %I on storage.objects', r.policyname);
  end loop;
end $$;

-- A2. Batas ukuran & tipe MIME di level bucket (dipaksa Supabase, lapis kedua di atas /api/storage).
update storage.buckets
   set file_size_limit = 52428800, -- 50 MB (video terbesar)
       allowed_mime_types = array[
         'image/jpeg','image/png','image/webp','image/gif','image/svg+xml',
         'audio/mpeg','audio/mp3','audio/mp4','audio/x-m4a','audio/aac','audio/ogg','audio/wav','audio/x-wav',
         'video/mp4','video/webm']
 where id = 'wedding-media';

-- Verifikasi A (tidak boleh ada baris dengan roles berisi anon/authenticated untuk INSERT/UPDATE/DELETE/ALL):
--   select policyname, cmd, roles, qual, with_check from pg_policies
--    where schemaname = 'storage' and tablename = 'objects';
-- Jika masih ada policy lain tanpa nama bucket (mis. "true" untuk semua bucket) yang mengizinkan anon menulis,
-- hapus manual: drop policy "<nama>" on storage.objects;
-- Uji manual (harus ditolak, 401/403):
--   curl -X POST "$SUPABASE_URL/storage/v1/object/wedding-media/users/x/a.png" -H "apikey: $ANON_KEY" \
--        -H "Authorization: Bearer $ANON_KEY" -H "Content-Type: image/png" --data-binary @a.png

-- ---------------------------------------------------------------------------
-- B. PEMBATAS LAJU PERSISTEN (lintas instance serverless). Dipakai api/_lib/security.js.
--    Tanpa ini, kode otomatis memakai pembatas memori per instance (kurang efektif).
-- ---------------------------------------------------------------------------
create table if not exists public.rate_limits (
  key          text primary key,
  window_start timestamptz not null default now(),
  count        integer     not null default 0
);
alter table public.rate_limits enable row level security;
revoke all on public.rate_limits from anon, authenticated;

-- true = DIBLOKIR (setelah menghitung satu percobaan). Jendela tetap yang dimulai pada percobaan pertama.
create or replace function public.rl_hit(p_key text, p_limit integer, p_window_s integer)
returns boolean language plpgsql security definer set search_path = public, pg_temp as $$
declare v integer;
begin
  insert into public.rate_limits as r (key, window_start, count) values (p_key, now(), 1)
  on conflict (key) do update set
    count        = case when r.window_start <= now() - make_interval(secs => p_window_s) then 1 else r.count + 1 end,
    window_start = case when r.window_start <= now() - make_interval(secs => p_window_s) then now() else r.window_start end
  returning r.count into v;
  if random() < 0.01 then -- pembersihan oportunistik
    delete from public.rate_limits where window_start < now() - interval '1 day';
  end if;
  return v > p_limit;
end $$;

-- true = sudah mencapai batas (tanpa menambah hitungan).
create or replace function public.rl_peek(p_key text, p_limit integer, p_window_s integer)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.rate_limits
                  where key = p_key and count >= p_limit
                    and window_start > now() - make_interval(secs => p_window_s));
$$;

create or replace function public.rl_reset(p_key text)
returns boolean language plpgsql security definer set search_path = public, pg_temp as $$
begin
  delete from public.rate_limits where key = p_key;
  return true;
end $$;

-- Hanya service_role (server) yang boleh memanggil; anon/authenticated TIDAK (cegah reset/pemblokiran dari browser).
revoke all on function public.rl_hit(text, integer, integer)  from public, anon, authenticated;
revoke all on function public.rl_peek(text, integer, integer) from public, anon, authenticated;
revoke all on function public.rl_reset(text)                  from public, anon, authenticated;
grant execute on function public.rl_hit(text, integer, integer)  to service_role;
grant execute on function public.rl_peek(text, integer, integer) to service_role;
grant execute on function public.rl_reset(text)                  to service_role;
grant select, insert, update, delete on public.rate_limits to service_role;
notify pgrst, 'reload schema';

-- Verifikasi B (anon harus ditolak):
--   curl -X POST "$SUPABASE_URL/rest/v1/rpc/rl_reset" -H "apikey: $ANON_KEY" -H "Content-Type: application/json" -d '{"p_key":"x"}'
