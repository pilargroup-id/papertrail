-- Isi periode pemakaian budget FRP lama (sebelum migration 037) dari FRP Date masing-masing FRP,
-- supaya pemakaian lama ikut terhitung di rekap budget per periode.
-- Hanya mengisi baris yang periodenya masih NULL; RP tetap NULL karena tidak punya tanggal dokumen.
UPDATE budget_usage_logs u
JOIN frp_requests fr ON fr.id = u.source_header_id
SET
  u.period_year = YEAR(fr.frp_date),
  u.period_month = MONTH(fr.frp_date)
WHERE u.source_module = 'FRP'
  AND u.period_year IS NULL
  AND fr.frp_date IS NOT NULL;
