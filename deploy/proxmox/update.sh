#!/usr/bin/env bash
# Läuft IM LXC-CONTAINER als root: neuen Stand holen, bauen, migrieren, neu starten.
# Schlägt der Build fehl, wird auf den vorherigen Commit zurückgerollt.
set -euo pipefail
APP_USER="finanzmodul"
APP_DIR="/opt/finanzmodul"
BRANCH="${BRANCH:-main}"
as_app() { runuser -u "$APP_USER" -- env HOME=/var/lib/finanzmodul "$@"; }
build() { as_app bash -c "cd '$APP_DIR' && npm ci --no-audit --no-fund && npm run build"; }

[[ $EUID -eq 0 ]] || { echo "Bitte als root ausführen." >&2; exit 1; }

OLD="$(as_app git -C "$APP_DIR" rev-parse HEAD)"
as_app git -C "$APP_DIR" fetch origin "$BRANCH"
NEW="$(as_app git -C "$APP_DIR" rev-parse "origin/$BRANCH")"
if [[ "$OLD" == "$NEW" && "${FORCE:-0}" != "1" ]]; then
  echo "Bereits aktuell ($OLD). FORCE=1 erzwingt einen Neubau."; exit 0
fi

echo "==> Backup"
BACKUP="$(as_app /usr/local/bin/finanzmodul-backup)"
echo "    $BACKUP"

echo "==> Update ${OLD:0:7} -> ${NEW:0:7}"
as_app git -C "$APP_DIR" merge --ff-only "origin/$BRANCH"   # vor dem Stopp: schlägt fehl, läuft die App weiter
systemctl stop finanzmodul
if ! build; then
  echo "!! Build fehlgeschlagen – Rollback auf ${OLD:0:7}" >&2
  as_app git -C "$APP_DIR" reset --hard "$OLD"
  build && systemctl start finanzmodul
  exit 1
fi

echo "==> Migration"
if ! as_app bash -c "cd '$APP_DIR' && set -a && . ./.env && set +a && npm run db:migrate && npm run db:seed"; then
  echo "!! Migration fehlgeschlagen. Dienst bleibt gestoppt. Backup: $BACKUP" >&2
  exit 1
fi

install -m 755 "$APP_DIR/deploy/proxmox/backup.sh" /usr/local/bin/finanzmodul-backup
install -m 755 "$APP_DIR/deploy/proxmox/update.sh" /usr/local/bin/finanzmodul-update.new
mv /usr/local/bin/finanzmodul-update.new /usr/local/bin/finanzmodul-update   # atomar, läuft gerade selbst

systemctl start finanzmodul
echo "Fertig: $(as_app git -C "$APP_DIR" log -1 --oneline)"
