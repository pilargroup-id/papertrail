-- Ensure budget_code is a true business-key unique index, without duplicating an existing single-column UNIQUE index.
SET @has_unique_budget_code := (
 SELECT COUNT(*) FROM (
   SELECT INDEX_NAME FROM INFORMATION_SCHEMA.STATISTICS
   WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='master_budgets' AND NON_UNIQUE=0
   GROUP BY INDEX_NAME
   HAVING COUNT(*)=1 AND MAX(COLUMN_NAME)='budget_code'
 ) AS existing_unique
);
SET @sql_budget_code_unique := IF(@has_unique_budget_code>0,
 'SELECT 1',
 'ALTER TABLE master_budgets ADD UNIQUE KEY uq_master_budgets_budget_code (budget_code)'
);
PREPARE stmt_budget_unique FROM @sql_budget_code_unique;
EXECUTE stmt_budget_unique;
DEALLOCATE PREPARE stmt_budget_unique;
