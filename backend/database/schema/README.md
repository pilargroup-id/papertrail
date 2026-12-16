# Full schema (all Papertrail tables)
The provided SOT ZIP includes only migrations `031`–`034`, not original DDL for all existing tables. Do not invent missing tables.

After deploying `035_budget_import_access_sequence.sql`, run from backend directory:

```bash
sh database/schema/export-full-schema.sh papertrail
```

If the VM requires root socket access, run using sudo. The resulting `database/schema/papertrail_full_schema.sql` is the actual **complete** schema for all tables, indexes, foreign keys, and triggers accessible in the database. Store it with the backend source. Do not run schema dump SQL against live production (export only).
