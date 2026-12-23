-- Periode pemakaian budget (RESERVE/FINALIZE/RELEASE/REVERT_FINALIZE) per transaksi.
-- Untuk FRP diisi dari bulan & tahun FRP Date (periode yang dipilih di form FRP),
-- sehingga pengurangan budget bisa direkap per periode walau periode master budget berbeda.
-- Log lama tetap NULL.
ALTER TABLE budget_usage_logs
  ADD COLUMN period_year SMALLINT UNSIGNED NULL AFTER balance_after,
  ADD COLUMN period_month TINYINT UNSIGNED NULL AFTER period_year,
  ADD KEY idx_bul_budget_period (budget_id, period_year, period_month);
