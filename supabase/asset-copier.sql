-- Asset Copier: tabel log & antrean penyalinan aset Storage.
-- Jalankan sekali di Supabase TUJUAN (project baru) > SQL Editor.
-- JANGAN dijalankan di Supabase lama: database utama dan sumber aset tidak disentuh.
--
-- Tabel hanya diakses lewat serverless function /api/asset-copier dengan service role key,
-- jadi RLS DIAKTIFKAN tanpa policy: anon/publishable key tidak bisa membaca atau menulis.

create extension if not exists pgcrypto;

create table if not exists asset_copy_jobs (
  id              uuid primary key default gen_random_uuid(),
  label           text,                                   -- ringkasan: "3 file", "Bucket wedding-media", "Semua aset"
  scope           text not null check (scope in ('files','bucket','all')),
  target_mode     text not null check (target_mode in ('mirror','fixed')),
  target_bucket   text,                                   -- diisi bila target_mode = 'fixed'
  prefix_source   boolean not null default false,         -- tambahkan nama bucket sumber sebagai folder awal
  overwrite       boolean not null default false,         -- timpa file tujuan yang berbeda (atas konfirmasi admin)
  deep_verify     boolean not null default true,          -- verifikasi checksum SHA-256 dengan unduh ulang bila ETag tak bisa dipakai
  source_host     text,
  target_host     text,
  created_by      text,
  status          text not null default 'draft' check (status in ('draft','ready','done')),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create table if not exists asset_copy_items (
  id            bigint generated always as identity primary key,
  job_id        uuid not null references asset_copy_jobs(id) on delete cascade,
  src_bucket    text not null,
  src_path      text not null,
  dst_bucket    text,
  dst_path      text,
  size          bigint,
  mimetype      text,
  status        text not null default 'pending'
                check (status in ('pending','processing','success','failed','skipped')),
  attempts      int not null default 0,
  error         text,
  note          text,                                     -- alasan dilewati / cara verifikasi
  checksum      text,                                     -- md5:... atau sha256:...
  claimed_at    timestamptz,
  finished_at   timestamptz,
  created_at    timestamptz not null default now(),
  unique (job_id, src_bucket, src_path)
);

create index if not exists asset_copy_items_job_status_idx on asset_copy_items (job_id, status);
create index if not exists asset_copy_items_finished_idx on asset_copy_items (finished_at desc);

-- Ringkasan jumlah per status untuk tiap job (dibaca oleh panel progres).
create or replace view asset_copy_job_stats as
select
  j.id as job_id,
  count(i.id)                                              as total,
  count(i.id) filter (where i.status = 'success')          as success,
  count(i.id) filter (where i.status = 'failed')           as failed,
  count(i.id) filter (where i.status = 'skipped')          as skipped,
  count(i.id) filter (where i.status = 'pending')          as pending,
  count(i.id) filter (where i.status = 'processing')       as processing,
  coalesce(sum(i.size) filter (where i.status = 'success'), 0) as bytes_copied
from asset_copy_jobs j
left join asset_copy_items i on i.job_id = j.id
group by j.id;

alter table asset_copy_jobs  enable row level security;
alter table asset_copy_items enable row level security;
revoke all on asset_copy_jobs, asset_copy_items, asset_copy_job_stats from anon, authenticated;
