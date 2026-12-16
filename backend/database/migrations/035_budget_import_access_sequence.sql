-- Budget import allowlist and per-department/year code sequences.
CREATE TABLE IF NOT EXISTS master_budget_import_users (
  user_id VARCHAR(36) NOT NULL PRIMARY KEY,
  username_snapshot VARCHAR(100) NULL,
  name_snapshot VARCHAR(255) NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  granted_by_user_id VARCHAR(36) NULL,
  granted_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_budget_import_active (is_active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
CREATE TABLE IF NOT EXISTS budget_code_sequences (
  department_id INT NOT NULL,
  period_year SMALLINT UNSIGNED NOT NULL,
  last_number INT NOT NULL DEFAULT 0,
  PRIMARY KEY (department_id, period_year)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
CREATE TABLE IF NOT EXISTS master_import_batches (
 id VARCHAR(36) NOT NULL PRIMARY KEY,
 group_code VARCHAR(40) NOT NULL,
 import_mode VARCHAR(25) NOT NULL,
 file_name VARCHAR(255) NOT NULL,
 applied_count INT NOT NULL DEFAULT 0,
 skipped_count INT NOT NULL DEFAULT 0,
 actor_user_id VARCHAR(36) NOT NULL,
 actor_name VARCHAR(255) NULL,
 created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 KEY idx_master_import_actor (actor_user_id),
 KEY idx_master_import_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
