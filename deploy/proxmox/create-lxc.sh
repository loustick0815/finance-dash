#!/usr/bin/env bash
# Läuft auf dem PROXMOX-HOST (als root). Legt einen unprivilegierten Debian-12-LXC
# für finance_dash an und kopiert das Installationsskript hinein.
#
# Anpassbar über Umgebungsvariablen, z. B.:
#   CTID=120 IP=192.168.1.50/24 GW=192.168.1.1 bash create-lxc.sh
set -euo pipefail

CTID="${CTID:-$(pvesh get /cluster/nextid)}"
CT_HOSTNAME="${CT_HOSTNAME:-finanzmodul}"
STORAGE="${STORAGE:-local-lvm}"          # Storage für das Root-Dateisystem
TEMPLATE_STORAGE="${TEMPLATE_STORAGE:-local}"
BRIDGE="${BRIDGE:-vmbr0}"
IP="${IP:-dhcp}"                         # oder z. B. 192.168.1.50/24 (dann GW setzen)
GW="${GW:-}"
CORES="${CORES:-2}"
MEMORY="${MEMORY:-2048}"                 # next build braucht ~1,5 GB
SWAP="${SWAP:-1024}"
DISK="${DISK:-8}"                        # GB

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
[[ -f "$SCRIPT_DIR/install.sh" ]] || { echo "install.sh nicht neben create-lxc.sh gefunden." >&2; exit 1; }
command -v pct >/dev/null || { echo "Dieses Skript muss auf dem Proxmox-Host laufen." >&2; exit 1; }

echo "==> Debian-12-Template suchen"
pveam update >/dev/null
TEMPLATE="$(pveam available --section system | awk '/debian-12-standard/ {print $2}' | sort -V | tail -1)"
[[ -n "$TEMPLATE" ]] || { echo "Kein debian-12-standard Template gefunden." >&2; exit 1; }
if [[ "$(pveam list "$TEMPLATE_STORAGE")" != *"$TEMPLATE"* ]]; then
  pveam download "$TEMPLATE_STORAGE" "$TEMPLATE"
fi

NET="name=eth0,bridge=$BRIDGE,ip=$IP"
[[ "$IP" != "dhcp" && -n "$GW" ]] && NET="$NET,gw=$GW"

echo "==> Container $CTID ($CT_HOSTNAME) anlegen"
pct create "$CTID" "$TEMPLATE_STORAGE:vztmpl/$TEMPLATE" \
  --hostname "$CT_HOSTNAME" \
  --cores "$CORES" --memory "$MEMORY" --swap "$SWAP" \
  --rootfs "$STORAGE:$DISK" \
  --net0 "$NET" \
  --unprivileged 1 --features nesting=1 \
  --onboot 1 --start 1

echo "==> Warten auf Netzwerk"
for _ in $(seq 1 30); do
  pct exec "$CTID" -- getent hosts deb.debian.org >/dev/null 2>&1 && break
  sleep 2
done

pct push "$CTID" "$SCRIPT_DIR/install.sh" /root/install.sh --perms 755

cat <<EOF

Container $CTID ist angelegt und läuft.
Weiter mit der Installation (interaktiv: Deploy-Key + Passwort):

  pct enter $CTID
  bash /root/install.sh

EOF
