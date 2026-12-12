'use strict';
/**
 * Migrasi massal password plaintext -> bcrypt (opsional; login juga memigrasi otomatis per-akun).
 * Jalankan SEKALI setelah backup, dari mesin tepercaya (bukan di Vercel):
 *   SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node scripts/migrate-passwords.js          # dry-run
 *   SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node scripts/migrate-passwords.js --apply  # tulis
 * Tidak mencetak password. Hanya baris yang BUKAN berformat bcrypt yang diubah.
 */
const bcrypt = require('bcryptjs');
const url = (process.env.SUPABASE_URL || '').replace(/\/+$/, ''), key = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const apply = process.argv.includes('--apply');
if (!url || !key) { console.error('Isi SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY'); process.exit(1); }
const H = { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' };
(async () => {
  const r = await fetch(`${url}/rest/v1/users?select=id,email,password_hash&limit=100000`, { headers: H });
  const rows = await r.json();
  const todo = rows.filter((u) => u.password_hash && !/^\$2[aby]\$\d{2}\$/.test(u.password_hash));
  console.log(`Total: ${rows.length}, perlu migrasi: ${todo.length}, mode: ${apply ? 'APPLY' : 'DRY-RUN'}`);
  if (!apply) return;
  let ok = 0;
  for (const u of todo) {
    const h = await bcrypt.hash(String(u.password_hash).slice(0, 72), 12);
    const p = await fetch(`${url}/rest/v1/users?id=eq.${encodeURIComponent(u.id)}&password_hash=eq.${encodeURIComponent(u.password_hash)}`,
      { method: 'PATCH', headers: { ...H, Prefer: 'return=minimal' }, body: JSON.stringify({ password_hash: h }) });
    if (p.ok) ok++; else console.error('Gagal id', u.id, p.status);
  }
  console.log(`Berhasil: ${ok}/${todo.length}`);
})();
