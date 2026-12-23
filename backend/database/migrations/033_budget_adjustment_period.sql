-- Periode efektif khusus Budget Adjustment, terpisah dari tanggal pencatatan.
-- Jalankan SATU KALI setelah migration 031. Transfer lama/baru tetap NULL.
-- Adjustment lama tetap NULL karena tidak ada periode historis yang dapat dipastikan.
-- Idempotent: aman dijalankan ulang di database yang kolomnya sudah ada.
SET @col_exists = (SELECT COUNT(*) FROM information_schema.COLUMNS
 WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'budget_management_transactions' AND COLUMN_NAME = 'period_year');
SET @ddl = IF(@col_exists = 0,
 'ALTER TABLE budget_management_transactions
   ADD COLUMN period_year SMALLINT UNSIGNED NULL AFTER reason,
   ADD COLUMN period_month TINYINT UNSIGNED NULL AFTER period_year,
   ADD KEY idx_bmt_period (transaction_type, period_year, period_month)',
 'SELECT 1');
PREPARE bmt_period_stmt FROM @ddl;
EXECUTE bmt_period_stmt;
DEALLOCATE PREPARE bmt_period_stmt;
