-- Tambah status 'terdaftar' pada orders (idempotent). Jalankan sekali di Supabase > SQL Editor.
-- Status ini hanya diisi server saat pelanggan berhasil mengaktivasi token (api/auth.js, aksi register).
alter table public.orders drop constraint if exists orders_status_check;
alter table public.orders add constraint orders_status_check
  check (status in ('menunggu_konfirmasi','menunggu_pembayaran','diproses','selesai','terdaftar'));

-- Opsional (sekali jalan): pesanan lama yang tokennya sudah dipakai ditandai terdaftar.
update public.orders o set status = 'terdaftar', updated_at = now()
  from public.activation_tokens t
 where t.token_code = o.token_code and t.status = 'used' and o.status <> 'terdaftar';
