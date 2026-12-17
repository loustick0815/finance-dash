# finance_dash — Finanzmodul

Ein lokal laufendes Finanzmodul zur Auswertung von Kontoauszügen: CSV-Import
(z.B. aus Finanzblick oder direkt von der Bank), automatische Kategorisierung
mit Lernmechanismus, Erkennung wiederkehrender Verträge/Abos, monatlicher
Finanzbedarf, Jahres- und Detailanalysen sowie eine Prognoseansicht.

Läuft komplett lokal — keine externe Datenbank, die Daten liegen in einer
einzelnen SQLite-Datei (`data/finance.db`). Zugriff nur mit Passwort-Login.
Die Oberfläche ist für das Handy ausgelegt (Navigation unten, Buchungen als Karten).

## Tech-Stack

- Next.js (App Router, TypeScript)
- SQLite + Drizzle ORM (lokale Datei, kein Server-Prozess nötig)
- Tailwind CSS + Radix-basierte UI-Komponenten
- Recharts für die Visualisierungen

## Setup

```bash
npm install
npm run db:migrate   # legt data/finance.db an und wendet das Schema an
npm run db:seed      # befüllt Standardkategorien + Keyword-Regeln (einmalig)
npm run dev           # startet die App auf http://localhost:3000
```

Für einen Produktions-Build:

```bash
npm run build
npm start
```

## Login

Ohne gültige Sitzung leitet jede Seite auf `/login` um; zusätzlich prüft jede
Server Action die Sitzung. Fehlt die Konfiguration, ist **kein** Zugriff möglich
(fail closed).

```bash
cp .env.example .env
openssl rand -base64 48                       # Wert als AUTH_SECRET eintragen
npm run auth:hash -- "dein langes passwort"   # Ausgabe (APP_PASSWORD_HASH=…) in .env eintragen
```

Nach 5 Fehlversuchen pro IP gilt eine Sperre von 15 Minuten. `COOKIE_SECURE=true`
setzen, sobald die App nur noch über HTTPS erreichbar ist.

## Betrieb auf Proxmox (LXC, empfohlen)

Native Installation in einem unprivilegierten Debian-12-LXC: Node.js 22 +
systemd, kein Docker nötig. Skripte liegen in `deploy/proxmox/`.

**1. Container anlegen** – auf dem Proxmox-Host als root (Skripte z. B. per
`scp -r deploy/proxmox root@<proxmox-host>:/root/` hinüberkopieren):

```bash
cd /root/proxmox
bash create-lxc.sh                                   # DHCP, nächste freie CTID
# oder: CTID=120 IP=192.168.1.50/24 GW=192.168.1.1 bash create-lxc.sh
```

Standard: 2 Kerne, 2 GB RAM + 1 GB Swap (für `next build`), 8 GB Disk,
`nesting=1`, Autostart. Anpassbar über `STORAGE`, `BRIDGE`, `MEMORY`, `DISK` usw.

**2. Installieren** – im Container:

```bash
pct enter <CTID>
bash /root/install.sh
```

Das Skript klont das öffentliche Repository per HTTPS, ein Deploy Key ist nicht
nötig. Für ein privates Repository `REPO_URL=git@github.com:<user>/<repo>.git`
setzen: Dann erzeugt das Skript einen SSH-Deploy-Key, der im Repo unter
*Settings → Deploy keys* **nur mit Lesezugriff** eingetragen wird.
Anschließend werden Login-Passwort und optional der Anthropic-Key abgefragt;
`AUTH_SECRET` wird automatisch erzeugt.

| Was | Wo |
|---|---|
| Code | `/opt/finanzmodul` (Benutzer `finanzmodul`) |
| Konfiguration | `/opt/finanzmodul/.env` (chmod 600) |
| Datenbank | `/var/lib/finanzmodul/finance.db` |
| Backups | `/var/lib/finanzmodul/backups/` (täglich 03:15, 30 Tage) |
| Dienst | `systemctl status finanzmodul`, Logs: `journalctl -u finanzmodul -f` |

Die App läuft danach auf `http://<container-ip>:3000`.

**Update:** `finanzmodul-update` (Backup → `git pull` → Build → Migration →
Neustart; schlägt der Build fehl, wird auf den vorherigen Stand
zurückgerollt). `FORCE=1 finanzmodul-update` baut auch ohne neue Commits neu.

**Backup manuell:** `runuser -u finanzmodul -- finanzmodul-backup`.
Zusätzlich empfiehlt sich ein Proxmox-Backup (vzdump) des Containers.
Wiederherstellen: Dienst stoppen, Backup-Datei nach
`/var/lib/finanzmodul/finance.db` kopieren (Eigentümer `finanzmodul`),
`finance.db-wal`/`-shm` löschen, Dienst starten.

**Zugriff von unterwegs:** VPN (z. B. WireGuard/Tailscale) oder Reverse Proxy
mit HTTPS – die App nicht ungeschützt ins Internet stellen. Bei HTTPS in der
`.env` `COOKIE_SECURE=true` setzen und `systemctl restart finanzmodul`.

## Alternative: Docker

In einer VM oder einem LXC mit Docker:

```bash
git clone <repo> finanzmodul && cd finanzmodul
cp .env.example .env     # ausfüllen, siehe Login
sudo chown 1000:1000 data   # Container läuft als Benutzer node (UID 1000)
docker compose up -d --build
```

Die Datenbank liegt in `./data/finance.db` (Volume). Beim Start werden
Migrationen ausgeführt und die Standardkategorien einmalig angelegt. Backup:
`sqlite3 data/finance.db ".backup backup.db"`.

## Kategorien

Das Modul enthält die 35 Ausgabenkategorien des Haushaltsbuchs in
Oberkategorien sowie Einnahmen (Gehalt, Sonstige Einnahmen) und
**Interne Buchung** (z. B. Sparüberträge; zählt weder als Einnahme noch als
Ausgabe, auch nicht in Auswertung und Prognose). Fixkosten-Kategorien sind
markiert. Die Kategorien der Bank/von Finanzblick werden beim Import bewusst
**ignoriert**.

## KI-Vorschläge (optional, nur auf Knopfdruck)

Die Zuordnung erfolgt regelbasiert. Für Buchungen ohne Treffer erscheint auf der
Seite **Transaktionen** der Knopf „KI-Vorschläge holen“ (benötigt
`ANTHROPIC_API_KEY`). Gesendet werden nur Empfänger und Verwendungszweck,
bereinigt um IBAN, E-Mail-Adressen und lange Ziffernfolgen; keine Beträge,
Konten oder Datumsangaben. Vorschläge werden erst nach Bestätigung übernommen
und als Regel gespeichert, sodass derselbe Empfänger künftig ohne KI zugeordnet
wird.

## Kontoauszüge importieren

1. Seite **Import** öffnen und die CSV-Datei hochladen (z.B. Finanzblick-
   Export oder ein Bank-CSV-Export).
2. Spalten werden automatisch erkannt (Datum, Empfänger, Betrag, …). Falls
   die Erkennung unvollständig ist, können die Spalten manuell zugeordnet
   werden.
3. Vorschau prüfen und Import bestätigen. Bereits importierte Buchungen
   (gleiches Konto/Datum/Betrag/Empfänger) werden beim erneuten Import
   automatisch übersprungen (Duplikatserkennung).
4. Nach dem Import wird die Vertragserkennung automatisch neu ausgeführt.

## Kategorisierung

Neue Transaktionen werden anhand von Regeln kategorisiert (gelernte
Empfänger-Regel > Stichwort-Regel > Fallback "Sonstige Ausgaben"). Wird eine
Transaktion manuell umkategorisiert, legt das System automatisch eine Regel
für diesen Empfänger an — künftige Importe werden dann automatisch richtig
zugeordnet. Kategorien und Regeln lassen sich auf der Seite **Kategorien**
verwalten.

## Verträge

Auf der Seite **Verträge** werden automatisch erkannte wiederkehrende
Zahlungen (Miete, Abos, Versicherungen, aber auch wiederkehrendes Einkommen
wie Gehalt) angezeigt, inkl. erkanntem Intervall und nächster erwarteter
Fälligkeit. Einzelne Treffer lassen sich verwerfen oder reaktivieren.

## Tests

```bash
npm test
```

Unit-Tests decken die reinen Kernfunktionen ab: die Kategorisierungs-Regel-
Engine (`src/server/services/categorization.ts`) und die
Vertragserkennung (`src/server/services/contracts.ts`), sowie die
CSV-Hilfsfunktionen für Betrags- und Datumsparsing.
