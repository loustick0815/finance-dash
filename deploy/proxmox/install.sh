#!/usr/bin/env bash
# Läuft IM LXC-CONTAINER (Debian 12, als root). Installiert finance_dash nativ
# (Node.js 22 + systemd, ohne Docker). Mehrfach ausführbar.
set -euo pipefail

REPO_URL="${REPO_URL:-https://github.com/loustick0815/finance-dash.git}"
BRANCH="${BRANCH:-main}"
PORT="${PORT:-3000}"
APP_USER="finanzmodul"
APP_DIR="/opt/finanzmodul"
DATA_DIR="/var/lib/finanzmodul"
ENV_FILE="$APP_DIR/.env"

[[ $EUID -eq 0 ]] || { echo "Bitte als root ausführen." >&2; exit 1; }
# HOME explizit setzen: runuser übernimmt sonst /root (npm-Cache!)
as_app() { runuser -u "$APP_USER" -- env HOME="$DATA_DIR" "$@"; }

echo "==> Pakete installieren"
apt-get update
DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends \
  ca-certificates curl gnupg git openssh-client openssl sqlite3 build-essential python3

if ! command -v node >/dev/null || [[ "$(node -p 'process.versions.node.split(".")[0]')" != "22" ]]; then
  echo "==> Node.js 22 (NodeSource) installieren"
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y nodejs
fi
echo "    node $(node -v), npm $(npm -v)"

echo "==> Benutzer und Verzeichnisse"
id "$APP_USER" >/dev/null 2>&1 || useradd --system --home-dir "$DATA_DIR" --shell /usr/sbin/nologin "$APP_USER"
install -d -o "$APP_USER" -g "$APP_USER" -m 700 "$DATA_DIR" "$DATA_DIR/backups" "$DATA_DIR/.ssh"
install -d -o "$APP_USER" -g "$APP_USER" -m 755 "$APP_DIR"

if [[ "$REPO_URL" == git@github.com:* ]]; then
  # GitHub-Hostkey fest hinterlegt (statt ssh-keyscan), siehe docs.github.com "GitHub's SSH key fingerprints"
  KNOWN="$DATA_DIR/.ssh/known_hosts"
  grep -q '^github.com ssh-ed25519' "$KNOWN" 2>/dev/null || \
    echo 'github.com ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIOMqqnkVzrm0SdG6UOoqKLsabgH5C9okWi0dh2l9GKJl' >> "$KNOWN"
  KEY="$DATA_DIR/.ssh/id_ed25519"
  if [[ ! -f "$KEY" ]]; then
    as_app ssh-keygen -t ed25519 -N "" -C "finanzmodul-deploy@$(hostname)" -f "$KEY" >/dev/null
  fi
  chown -R "$APP_USER:$APP_USER" "$DATA_DIR/.ssh"; chmod 600 "$KNOWN"
  # ssh -T liefert bei GitHub immer Exit 1, daher nur die Ausgabe prüfen
  gh_ok() { local out; out="$(as_app ssh -o BatchMode=yes -T git@github.com 2>&1 || true)"; [[ "$out" == *"successfully authenticated"* ]]; }
  until gh_ok; do
    cat <<EOF

Das Repository ist privat. Diesen Public Key als Deploy Key eintragen
(GitHub → Repository → Settings → Deploy keys → Add deploy key, NUR Lesezugriff):

$(cat "$KEY.pub")

EOF
    read -rp "Danach Enter drücken …" _
  done
  echo "    GitHub-Zugriff ok"
fi

echo "==> Code holen ($BRANCH)"
if [[ -d "$APP_DIR/.git" ]]; then
  as_app git -C "$APP_DIR" fetch origin "$BRANCH"
  as_app git -C "$APP_DIR" checkout "$BRANCH"
  as_app git -C "$APP_DIR" pull --ff-only origin "$BRANCH"
else
  as_app git clone --branch "$BRANCH" "$REPO_URL" "$APP_DIR"
fi

echo "==> Abhängigkeiten installieren"
as_app bash -c "cd '$APP_DIR' && npm ci --no-audit --no-fund"

if [[ ! -f "$ENV_FILE" ]]; then
  echo "==> Konfiguration (.env) anlegen"
  while true; do
    read -rsp "Login-Passwort (mind. 12 Zeichen): " PW1; echo
    read -rsp "Passwort wiederholen: " PW2; echo
    [[ "$PW1" == "$PW2" && ${#PW1} -ge 12 ]] && break
    echo "Passwörter stimmen nicht überein oder sind zu kurz."
  done
  HASH_LINE="$(as_app bash -c "cd '$APP_DIR' && npm run --silent auth:hash -- \"\$0\"" "$PW1" | grep '^APP_PASSWORD_HASH=')"
  unset PW1 PW2
  read -rp "Anthropic API-Key für KI-Vorschläge (optional, Enter = aus): " AI_KEY
  umask 077
  cat > "$ENV_FILE" <<EOF
AUTH_SECRET=$(openssl rand -base64 48 | tr -d '\n')
$HASH_LINE
# Auf true setzen, sobald die App nur über HTTPS erreichbar ist (Reverse Proxy).
COOKIE_SECURE=false
ANTHROPIC_API_KEY=$AI_KEY
DATABASE_PATH=$DATA_DIR/finance.db
EOF
  chown "$APP_USER:$APP_USER" "$ENV_FILE"; chmod 600 "$ENV_FILE"
  umask 022
fi

echo "==> Build, Migration, Seed"
as_app bash -c "cd '$APP_DIR' && set -a && . ./.env && set +a && npm run build && npm run db:migrate && npm run db:seed"

echo "==> Hilfsskripte und systemd-Units"
install -m 755 "$APP_DIR/deploy/proxmox/update.sh" /usr/local/bin/finanzmodul-update
install -m 755 "$APP_DIR/deploy/proxmox/backup.sh" /usr/local/bin/finanzmodul-backup

cat > /etc/systemd/system/finanzmodul.service <<EOF
[Unit]
Description=finance_dash (Finanzmodul)
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=$APP_USER
Group=$APP_USER
WorkingDirectory=$APP_DIR
EnvironmentFile=$ENV_FILE
Environment=NODE_ENV=production
ExecStart=/usr/bin/node $APP_DIR/node_modules/next/dist/bin/next start -H 0.0.0.0 -p $PORT
Restart=on-failure
RestartSec=5
NoNewPrivileges=true
UMask=0077

[Install]
WantedBy=multi-user.target
EOF

cat > /etc/systemd/system/finanzmodul-backup.service <<EOF
[Unit]
Description=finance_dash Datenbank-Backup

[Service]
Type=oneshot
User=$APP_USER
ExecStart=/usr/local/bin/finanzmodul-backup
EOF

cat > /etc/systemd/system/finanzmodul-backup.timer <<EOF
[Unit]
Description=Tägliches Backup der finance_dash-Datenbank

[Timer]
OnCalendar=*-*-* 03:15
Persistent=true

[Install]
WantedBy=timers.target
EOF

systemctl daemon-reload
systemctl enable --now finanzmodul.service finanzmodul-backup.timer
systemctl restart finanzmodul.service

IP_ADDR="$(hostname -I | awk '{print $1}')"
ok=0
for _ in $(seq 1 20); do
  curl -fsS -o /dev/null "http://127.0.0.1:$PORT/login" && { ok=1; break; }
  sleep 1
done
if [[ $ok -eq 1 ]]; then
  echo
  echo "Fertig: http://$IP_ADDR:$PORT"
else
  echo "Dienst antwortet (noch) nicht – Logs: journalctl -u finanzmodul -n 50" >&2
  exit 1
fi
