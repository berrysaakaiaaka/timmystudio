-- ============================================================================
-- Timmy Studio — Security Phase 2: kunci semua tabel dari anon key (RLS aktif, tanpa policy)
-- Akses data kini HANYA lewat server (/api/data, /api/auth, /api/orders, /api/admin-tokens)
-- dengan service_role yang melewati RLS. Idempotent; tidak menghapus data.
--
-- URUTAN WAJIB: (1) deploy kode Fase 2, (2) env Vercel terisi, (3) uji di staging, (4) baru jalankan ini.
-- Menjalankan ini SEBELUM kode ter-deploy akan membuat dashboard & undangan error.
-- Backup dulu. Storage (bucket wedding-media) TIDAK diubah oleh skrip ini.
-- ============================================================================

do $$
declare t text;
begin
  foreach t in array array['users','activation_tokens','orders','weddings','guests',
                           'planner_budgets','planner_checklists','planner_items','templates','site_settings']
  loop
    if to_regclass('public.' || t) is not null then
      execute format('alter table public.%I enable row level security', t);
      execute format('revoke all on public.%I from anon, authenticated', t);
    end if;
  end loop;
end $$;

-- Hapus policy longgar lama (mis. "baca templates" dari Asset Copier) agar tidak ada jalur anon tersisa:
do $$
declare r record;
begin
  for r in select policyname, tablename from pg_policies
            where schemaname = 'public'
              and tablename in ('users','activation_tokens','orders','weddings','guests','planner_budgets',
                                'planner_checklists','planner_items','templates','site_settings')
  loop
    execute format('drop policy if exists %I on public.%I', r.policyname, r.tablename);
  end loop;
end $$;

-- Tabel & view bantu Asset Copier tetap terkunci (sudah RLS tanpa policy di asset-copier.sql).

-- Verifikasi (semua harus false):
-- select t, has_table_privilege('anon', 'public.'||t, 'select') as anon_select
--   from unnest(array['users','activation_tokens','orders','weddings','guests','planner_budgets',
--                     'planner_checklists','planner_items','templates','site_settings']) t;
-- Uji manual: curl "$SUPABASE_URL/rest/v1/users?select=*" -H "apikey: $ANON_KEY"  -> harus 401/403 atau []
