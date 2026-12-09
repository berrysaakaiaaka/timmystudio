-- Promo Grand Opening: harga promo paket menjadi Rp72.000.
-- Banner di landing page dan harga paket otomatis mengikuti nilai ini.
-- Untuk mematikan promo (banner hilang): set discount_price = 0.
UPDATE site_settings SET discount_price = 72000 WHERE id = 1;
