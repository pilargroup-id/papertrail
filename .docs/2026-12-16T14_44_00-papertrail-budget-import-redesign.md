# Papertrail — Budget Code, Import Access, UPSERT, and Audit

**Source of Truth:** `backend(3).zip` (16 December 2026). This package is a **development patch** and not yet DB-tested against the VM.

## Behavior

- Each budget is an independent record per year/period. `PRO2601` and `PRO2701` are not linked via a parent record.
- `master_budgets.id` remains the database primary key; `budget_code` is the **immutable unique business key** for import lookup.
- New budgets created via `POST /api/master/budgets` are assigned codes automatically: `{department_code}{YY}{sequence starting 01}`. The department code is loaded from the centralized directory (not supplied by FE). Sequence is scoped to department ID and budget period year. Example `SIT2601`, `SIT2602`, `FIN2601`. The code sent by FE during create is ignored.
- Imported *new* budgets must supply a code following the same prefix/year/sequence format. A code not present in DB creates a budget in `UPSERT` mode, provided required fields are present. Gaps in imported sequence are allowed; invalid prefixes/years are rejected. Sequence is updated to the highest imported number. Budget code format supports years 2000–2099; period 2100 cannot be represented unambiguously with two-digit YY.
- Imported existing budget with the same `budget_code` is updated in `UPSERT`; the sheet can contain only `budget_code` plus fields to change, e.g. `is_active`. The code itself is never edited.
- `budget_amount` may be updated through import if `new_budget_amount >= budget_used + budget_reserved`. Remaining balance is derived as `new_amount - used - reserved`. Used and reserved values cannot be supplied/edited via Excel. The *delta* is reflected in `budget_management_transactions`, `budget_management_transaction_lines`, `budget_usage_logs` as `ADJUST`, and `activity_logs` as `IMPORT_UPDATE`.
- Budget company/department/class changes are permitted only when budget has no USED/RESERVED amount. Department and period year remain constrained by immutable budget code format.
- Existing budget data/FRP/RP transactions are not reset. Each import executes inside one DB transaction and rolls back entirely if any row fails.
- For **all master import groups** (not only budgets), actual row creates/updates produce separate `activity_logs` entries (`IMPORT_CREATE` / `IMPORT_UPDATE`) with `batch_id`, file name, sheet and Excel row number, old/new values. A batch-level `IMPORT` entry is also generated. No-op rows are skipped.

## New dedicated budget import permissions

`master_budget_import_users` is a dedicated allowlist. Only active registered users may *validate or execute* budget imports, regardless of ordinary `MASTER_BUDGET` create/update permission. App authentication remains required. Export still follows normal module view permission.

Only IT users may manage the allowlist through:

```http
GET  /api/master/data-exchange/budget-import-users
POST /api/master/data-exchange/budget-import-users
Content-Type: application/json

{"user_id":"<auth/me UUID>","username":"user","name":"User Name","is_active":1}
```

Set `is_active:0` to revoke. All grants/revocations also write `activity_logs`.

## Import endpoints

```http
GET /api/master/data-exchange/template?group=budget&sheet=Budgets
GET /api/master/data-exchange/export?group=budget&sheet=Budgets
POST /api/master/data-exchange/validate
POST /api/master/data-exchange/import
```

`validate` and `import` use `multipart/form-data`:

- `file`: `.xlsx` workbook
- `group`: `budget`
- `sheet`: `Budgets` (recommended to avoid editing BudgetTypes/BudgetAccessRules unintentionally)
- `mode`: `UPSERT`, `INSERT_ONLY`, or `SKIP_DUPLICATES`

FE must call `validate` and show the summary/errors, then submit to `import` using the same file. Backend rechecks balances and permissions; validation does not reserve funds and does not guarantee success if data changes before import.

**Excel minimal update:** sheet `Budgets` has header row `[budget_code, is_active]` and one budget row `[SIT2601, 0]`.

**Excel update nominal:** `[budget_code, budget_amount]`, e.g. `[SIT2601, 8000000.00]`. The backend locks the budget and rejects if current USED+RESERVED exceeds 8 million.

**Excel create:** `budget_code`, `company_id`, `department_id`, `class_department_id`, `budget_type_id`, `project_name`, `budget_amount`, `period_year`, `period_month`, optionally `is_active`.

**Response:** Includes `batch_id`, `applied`, `skipped` and per-sheet `report`.

### Import modes

- `INSERT_ONLY`: reject any existing budget_code.
- `UPSERT`: existing code updates; otherwise create.
- `SKIP_DUPLICATES`: existing codes skipped, new codes created.

## Database changes

1. `database/migrations/035_budget_import_access_sequence.sql` creates `master_budget_import_users`, `budget_code_sequences`, `master_import_batches`.
2. `database/migrations/036_budget_code_unique.sql` enforces a one-column UNIQUE index on `master_budgets.budget_code` if one is not already present. Pre-existing duplicate codes must be resolved before applying this migration.
3. `database/schema/export-full-schema.sh` exports the **full authoritative schema** from an available Papertrail database into `database/schema/papertrail_full_schema.sql`.

**Important:** The supplied ZIP only contained migrations 031–034, not DDL of all the existing Papertrail tables. Therefore this archive **cannot contain a verified static full-schema SQL**. After migration, run the included exporter against the development MariaDB DB and commit the generated SQL file. This prevents accidental schema fabrication or column loss.

```bash
cd /var/www/papertrail/backend
npm run migrate
sh database/schema/export-full-schema.sh papertrail
```

The `mariadb-dump` command needs a database user with metadata read permissions and access to routines/triggers as requested; adjust options or permissions if required.

## Test checklist before use

1. Run migrations 035 and 036 on a **development DB**. Check there are no duplicate budget codes.
2. Grant a test user via allowlist endpoint; verify non-registered user gets 403.
3. Create IT budget via normal POST, observe `SITYY01` sequence; create a second and confirm `SITYY02`.
4. Import new valid code, wrong prefix, invalid period year, duplicate rows, and partial status-only update.
5. Budget: amount 10m, used 4m, reserved 2m. Import 5m must fail; 6m must leave remaining 0; 8m must leave remaining 2m.
6. For a multi-row import, check the number of `IMPORT_UPDATE` logs matches changed rows; check `master_import_batches` and budget management ledgers.
7. Verify non-budget import updates also write per-row log; no-op row does not.
8. Verify `budget_code` cannot be changed via the ordinary budget edit endpoint.
9. Test simultaneous budget reserve vs import and two concurrent budget code creations. Verify no negative balances or duplicate codes.

## Notes

- Changing the code-generation rule may leave historical budget codes in legacy formats. These are preserved, but new imports using invalid format are rejected; plan a data-cleanup strategy before attempting to import/modify legacy codes.
- All changes are limited to backend; FE must expose budget import allowlist and rework create budget form to treat budget code as read-only/auto-generated.
