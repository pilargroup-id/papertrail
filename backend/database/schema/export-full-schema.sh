#!/bin/sh
# Run on the actual MariaDB VM after migrations. Emits authoritative full DDL.
set -eu
DB_NAME="${1:-papertrail}"
SCRIPT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
OUT="$SCRIPT_DIR/papertrail_full_schema.sql"
# MariaDB socket authentication (sudo mariadb-dump if needed).
mariadb-dump --no-data --routines --triggers --events --single-transaction --skip-comments "$DB_NAME" > "$OUT"
printf 'Full schema exported: %s\n' "$OUT"
