#!/usr/bin/env bash
# Online-Backup der SQLite-Datenbank (konsistent auch bei laufender App). Behält 30 Tage.
set -euo pipefail
DATA_DIR="${DATA_DIR:-/var/lib/finanzmodul}"
DB="$DATA_DIR/finance.db"
DEST="$DATA_DIR/backups"
KEEP_DAYS="${KEEP_DAYS:-30}"

[[ -f "$DB" ]] || { echo "Keine Datenbank unter $DB" >&2; exit 1; }
mkdir -p "$DEST"
FILE="$DEST/finance-$(date +%Y%m%d-%H%M%S).db"
sqlite3 "$DB" ".backup '$FILE'"
sqlite3 "$FILE" "PRAGMA integrity_check;" | grep -qx ok
find "$DEST" -name 'finance-*.db' -mtime +"$KEEP_DAYS" -delete
echo "$FILE"
