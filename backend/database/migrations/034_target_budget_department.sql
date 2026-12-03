-- Target Department hanya untuk filter budget. Tidak mengubah approval "Untuk Divisi" RP.
-- Nullable agar dokumen historis tetap kompatibel.
SET @db = DATABASE();

SET @col_exists = (SELECT COUNT(*) FROM information_schema.COLUMNS
 WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'frp_requests' AND COLUMN_NAME = 'target_department_id');
SET @ddl = IF(@col_exists = 0,
 'ALTER TABLE frp_requests
   ADD COLUMN target_department_id INT NULL,
   ADD COLUMN target_department_name_snapshot VARCHAR(100) NULL,
   ADD COLUMN target_department_class_snapshot VARCHAR(100) NULL,
   ADD COLUMN target_department_code_snapshot VARCHAR(10) NULL,
   ADD COLUMN target_class_department_id INT NULL,
   ADD COLUMN target_class_name_snapshot VARCHAR(100) NULL,
   ADD COLUMN target_class_class_snapshot VARCHAR(100) NULL,
   ADD COLUMN target_class_code_snapshot VARCHAR(10) NULL,
   ADD KEY idx_frp_requests_target (target_department_id, target_class_department_id)',
 'SELECT 1');
PREPARE target_stmt FROM @ddl;
EXECUTE target_stmt;
DEALLOCATE PREPARE target_stmt;

SET @col_exists = (SELECT COUNT(*) FROM information_schema.COLUMNS
 WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'rp_requests' AND COLUMN_NAME = 'target_department_id');
SET @ddl = IF(@col_exists = 0,
 'ALTER TABLE rp_requests
   ADD COLUMN target_department_id INT NULL,
   ADD COLUMN target_department_name_snapshot VARCHAR(100) NULL,
   ADD COLUMN target_department_class_snapshot VARCHAR(100) NULL,
   ADD COLUMN target_department_code_snapshot VARCHAR(10) NULL,
   ADD COLUMN target_class_department_id INT NULL,
   ADD COLUMN target_class_name_snapshot VARCHAR(100) NULL,
   ADD COLUMN target_class_class_snapshot VARCHAR(100) NULL,
   ADD COLUMN target_class_code_snapshot VARCHAR(10) NULL,
   ADD KEY idx_rp_requests_target (target_department_id, target_class_department_id)',
 'SELECT 1');
PREPARE target_stmt FROM @ddl;
EXECUTE target_stmt;
DEALLOCATE PREPARE target_stmt;
