/**
 * orders.js - Pesanan manual via WhatsApp
 * Dipakai oleh index.html (formulir pemesanan) dan admin/orders.html (kelola pesanan).
 * Bergantung pada config.js (supabaseClient, formatRupiah, buildWaUrl).
 */
(function (global) {
  'use strict';

  // Status pesanan manual. Tidak ada status "lunas otomatis": admin yang mengubahnya.
  const ORDER_STATUSES = [
    { value: 'menunggu_konfirmasi', label: 'Menunggu Konfirmasi' },
    { value: 'menunggu_pembayaran', label: 'Menunggu Pembayaran' },
    { value: 'diproses', label: 'Diproses' },
    { value: 'selesai', label: 'Selesai' },
    // Diisi OTOMATIS oleh server saat token aktivasi dipakai di halaman register; admin tidak bisa mengaturnya.
    { value: 'terdaftar', label: 'Terdaftar' }
  ];
  const ADMIN_SETTABLE_STATUSES = ORDER_STATUSES.filter(s => s.value !== 'terdaftar');
  const DEFAULT_ORDER_STATUS = ORDER_STATUSES[0].value;

  function getOrderStatusLabel(value) {
    const found = ORDER_STATUSES.find(s => s.value === value);
    return found ? found.label : 'Menunggu Konfirmasi';
  }

  // Satu-satunya paket yang dijual saat ini (harga diambil dari site_settings).
  const PACKAGE_NAME = 'Paket Lengkap Pengantin';

  // Detail layanan: sumber tunggal untuk daftar di halaman dan isi pesan WhatsApp.
  const SERVICE_DETAILS = [
    { title: 'Smart Budgeting 7 pos anggaran', desc: 'Pelacak vendor, DP dan termin, serta kalkulator katering.' },
    { title: 'Timeline checklist 16 tahap', desc: 'Dari H-12 bulan sampai berkas KUA N1–N4 dan hari H.' },
    { title: 'Undangan digital dengan tautan unik', desc: 'Pilih tema dari katalog, alamat /u/nama-anda.' },
    { title: 'Master tamu dan generator WhatsApp', desc: 'Kirim tautan undangan atas nama tamu, tanpa batas kuota.' },
    { title: 'RSVP real-time', desc: 'Konfirmasi kehadiran, jumlah tamu, dan ucapan langsung masuk dashboard.' },
    { title: 'Modul perlengkapan', desc: 'Seserahan, seragam bridesmaid, panitia, dan rundown acara.' },
    { title: 'Cetak format A4', desc: 'Buku tamu meja resepsi dan rundown untuk panitia lapangan.' }
  ];

  function generateOrderCode() {
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // tanpa karakter yang mirip (0/O, 1/I)
    const d = new Date();
    const ymd = String(d.getFullYear()).slice(2) + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0');
    let rand = '';
    const buf = new Uint32Array(4);
    (global.crypto || {}).getRandomValues ? global.crypto.getRandomValues(buf) : buf.forEach((_, i) => { buf[i] = Math.floor(Math.random() * 1e9); });
    for (let i = 0; i < 4; i++) rand += alphabet[buf[i] % alphabet.length];
    return `MB-${ymd}-${rand}`;
  }

  /**
   * Susun pesan WhatsApp yang rapi.
   * order: { order_code, customer_name, customer_wa, customer_email, package_name,
   *          template_name, total_price, notes }
   */
  function buildOrderMessage(order) {
    const lines = [];
    lines.push('Halo Admin Timmy Studio, saya ingin memesan paket berikut.');
    lines.push('');
    lines.push(`*Kode pesanan:* ${order.order_code}`);
    lines.push(`*Nama:* ${order.customer_name}`);
    lines.push(`*WhatsApp:* +${order.customer_wa}`);
    if (order.customer_email) lines.push(`*Email:* ${order.customer_email}`);
    lines.push('');
    lines.push(`*Paket:* ${order.package_name}`);
    if (order.template_name) lines.push(`*Tema undangan:* ${order.template_name}`);
    lines.push('');
    lines.push('*Detail layanan:*');
    SERVICE_DETAILS.forEach(s => lines.push(`- ${s.title}`));
    lines.push('');
    lines.push(`*Total harga:* ${global.formatRupiah ? global.formatRupiah(order.total_price) : 'Rp ' + order.total_price}`);
    lines.push(`*Catatan:* ${order.notes && order.notes.trim() ? order.notes.trim() : '-'}`);
    lines.push('');
    lines.push('Mohon konfirmasi pesanan dan informasi pembayarannya. Terima kasih.');
    return lines.join('\n');
  }

  /** Simpan pesanan ke tabel orders. Tidak melempar error; mengembalikan { saved, error }. */
  async function saveOrder(order) {
    try {
      const payload = {
        order_code: order.order_code,
        customer_name: order.customer_name,
        customer_wa: order.customer_wa,
        customer_email: order.customer_email || null,
        package_name: order.package_name,
        service_detail: SERVICE_DETAILS.map(s => s.title).join('; '),
        template_name: order.template_name || null,
        notes: order.notes || null
      };
      // Harga & status ditentukan server; nilai dari browser tidak dipercaya.
      const resp = await fetch('/api/orders', {
        method: 'POST', credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
      });
      const out = await resp.json().catch(() => ({}));
      if (!resp.ok) return { saved: false, code: out.code || null, error: new Error(out.error || 'Pesanan gagal disimpan') };
      return { saved: true, error: null };
    } catch (err) {
      return { saved: false, error: err };
    }
  }

  global.ORDER_STATUSES = ORDER_STATUSES;
  global.ADMIN_SETTABLE_STATUSES = ADMIN_SETTABLE_STATUSES;
  global.DEFAULT_ORDER_STATUS = DEFAULT_ORDER_STATUS;
  global.getOrderStatusLabel = getOrderStatusLabel;
  global.PACKAGE_NAME = PACKAGE_NAME;
  global.SERVICE_DETAILS = SERVICE_DETAILS;
  global.generateOrderCode = generateOrderCode;
  global.buildOrderMessage = buildOrderMessage;
  global.saveOrder = saveOrder;
})(window);
