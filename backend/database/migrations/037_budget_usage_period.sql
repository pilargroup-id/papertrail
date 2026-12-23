-- Periode pemakaian budget (RESERVE/FINALIZE/RELEASE/REVERT_FINALIZE) per transaksi.
-- Untuk FRP diisi dari bulan & tahun FRP Date (periode yang dipilih di form FRP),
-- sehingga pengurangan budget bisa direkap per periode walau periode master budget berbeda.
-- Log lama tetap NULL.
-- Idempotent: aman dijalankan ulang di database yang kolomnya sudah ada.
SET @col_exists = (SELECT COUNT(*) FROM information_schema.COLUMNS
 WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'budget_usage_logs' AND COLUMN_NAME = 'period_year');
SET @ddl = IF(@col_exists = 0,
 'ALTER TABLE budget_usage_logs
   ADD COLUMN period_year SMALLINT UNSIGNED NULL AFTER balance_after,
   ADD COLUMN period_month TINYINT UNSIGNED NULL AFTER period_year,
   ADD KEY idx_bul_budget_period (budget_id, period_year, period_month)',
 'SELECT 1');
PREPARE bul_period_stmt FROM @ddl;
EXECUTE bul_period_stmt;
DEALLOCATE PREPARE bul_period_stmt;
