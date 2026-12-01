-- Periode efektif khusus Budget Adjustment, terpisah dari tanggal pencatatan.
-- Jalankan SATU KALI setelah migration 031. Transfer lama/baru tetap NULL.
-- Adjustment lama tetap NULL karena tidak ada periode historis yang dapat dipastikan.
ALTER TABLE budget_management_transactions
  ADD COLUMN period_year SMALLINT UNSIGNED NULL AFTER reason,
  ADD COLUMN period_month TINYINT UNSIGNED NULL AFTER period_year,
  ADD KEY idx_bmt_period (transaction_type, period_year, period_month);
