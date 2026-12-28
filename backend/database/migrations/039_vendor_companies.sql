-- Vendor may be linked to multiple SSO companies. No guessed assignment for legacy vendors.
CREATE TABLE IF NOT EXISTS master_vendor_companies (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  vendor_id INT NOT NULL,
  company_id VARCHAR(36) NOT NULL,
  company_name_snapshot VARCHAR(150) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_vendor_company (vendor_id, company_id),
  KEY idx_vendor_companies_company (company_id, vendor_id),
  CONSTRAINT fk_vendor_companies_vendor FOREIGN KEY (vendor_id)
    REFERENCES master_vendors (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
