-- orders: pesanan manual via WhatsApp (menggantikan checkout payment gateway)
-- Jalankan sekali di Supabase > SQL Editor.

create extension if not exists pgcrypto;

create table if not exists orders (
  id            uuid primary key default gen_random_uuid(),
  order_code    text not null unique,            -- contoh: MB-261206-7K3Q
  customer_name text not null,
  customer_wa   text not null,                   -- format 628xxxxxxxxxx
  customer_email text,
  package_name  text not null,
  service_detail text,                           -- ringkasan detail layanan saat dipesan
  template_name text,                            -- tema undangan pilihan (opsional)
  total_price   numeric not null default 0,      -- harga saat dipesan (setelah diskon bila ada)
  notes         text,                            -- catatan dari pelanggan
  status        text not null default 'menunggu_konfirmasi'
                check (status in ('menunggu_konfirmasi','menunggu_pembayaran','diproses','selesai','terdaftar')),
  token_code    text,                            -- token aktivasi yang dikirim ke pelanggan
  admin_notes   text,                            -- catatan internal admin
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create index if not exists orders_status_idx on orders (status);
create index if not exists orders_created_idx on orders (created_at desc);

-- Mengikuti konvensi tahap Alpha/Beta proyek ini (lihat GEMINI.md): RLS nonaktif.
-- PERHATIAN: dengan RLS nonaktif, siapa pun yang memegang anon key dapat membaca tabel ini
-- (berisi nama dan nomor WhatsApp pelanggan). Sebelum rilis publik, pindahkan pembacaan
-- pesanan admin ke Supabase Auth atau Edge Function, lalu aktifkan RLS dengan kebijakan
-- "anon hanya boleh INSERT".
alter table orders disable row level security;
