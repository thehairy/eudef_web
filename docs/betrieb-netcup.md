# Betrieb auf dem netcup Webhosting

Anleitung für ein netcup Webhosting-Paket mit Node.js (z. B. Webhosting 4000). Dort laufen Node-Anwendungen über
Plesk und Phusion Passenger: Passenger startet die Website beim ersten Aufruf und beendet sie im Leerlauf. Deshalb
kommt der Takt der Hintergrund-Jobs zusätzlich von einem Cronjob, und alles, was die Website sich merken muss, liegt in
der Datenbank. Docker, Caddy und `ops/backup.sh` aus [betrieb.md](betrieb.md) gibt es hier nicht.

Getestet mit MariaDB 10.11 und 11.8 (auch mit Server-Zeitzone Europe/Berlin), Node.js 22 und Passenger 6.2 (lokal,
nicht auf dem echten Paket). **Noch auf dem Paket zu prüfen** sind die Punkte unter „Offene Annahmen“.

## Aufbau auf dem Server

```
<basis>/                z. B. /eudef (im Home-Verzeichnis des Webhostings)
├── .env                Zugangsdaten und Einstellungen, chmod 600, wird nie überschrieben
├── app/                Anwendungsstamm in Plesk (Inhalt von dist/netcup/app)
│   ├── app.cjs         Startdatei: liest ../.env, spielt Migrationen ein, startet die Website
│   ├── public/         Dokumentenstamm in Plesk
│   ├── server/  db/  ops/  tmp/  VERSION
├── app.old/            vorheriger Stand (für --rollback)
└── backups/            Datenbank-Backups (ops/backup.sh)
```

## Einrichtung (einmalig)

1. **Datenbank** im WCP anlegen (MariaDB oder MySQL), Name, Benutzer und Passwort notieren.
2. **Domain** im WCP: SSL/TLS mit Let's Encrypt aktivieren, „Permanente SEO-sichere 301-Weiterleitung von HTTP zu HTTPS“ an.
3. **SSH-Zugang** im WCP aktivieren. Für das Deploy aus GitHub einen Schlüssel ohne Passwort hinterlegen
   (`ssh-keygen -t ed25519 -f netcup_deploy`).
4. **`.env`** in `<basis>/.env` anlegen (Vorlage: `.env.example`), `chmod 600`. Wichtig:
   - `NUXT_DATABASE_URL=mysql://<benutzer>:<passwort>@<host>:3306/<datenbank>` – Host steht im WCP bei der Datenbank
     (oft `localhost`). Sonderzeichen im Passwort prozent-kodieren (`@` → `%40`, `:` → `%3A`, `/` → `%2F`).
   - `NUXT_CRON_SECRET=` langer Zufallswert (`openssl rand -hex 32`).
   - `NUXT_PUBLIC_SITE_URL=https://<domain>`, Discord (`NUXT_DISCORD_*`), Impressum (`NUXT_PUBLIC_LEGAL_*`) wie in
     [betrieb.md](betrieb.md). `NUXT_SESSION_COOKIE_SECURE` weglassen.
   - `NUXT_PUBLIC_LEGAL_SERVER_LOG_DAYS=` so viele Tage, wie Plesk die Zugriffsprotokolle aufbewahrt (siehe Datenschutz).
   - `BACKUP_DIR=<basis>/backups`, `BACKUP_KEEP_DAYS=14`.
5. **Erstes Paket hochladen** (siehe „Aktualisieren“), dann im WCP › Node.js:
   - Node.js-Version: die höchste angebotene **gerade** Version, mindestens 22 (22.18 oder neuer).
   - Anwendungsstamm: `<basis>/app`, Dokumentenstamm: `<basis>/app/public`, Anwendungsstartdatei: `app.cjs`.
   - Anwendungsmodus: `production`. Node.js aktivieren. Kein „NPM install“ nötig, das Paket bringt alles mit.
6. **Cronjobs** im WCP (Zeiten in Serverzeit):

   | Wann | Befehl |
   |---|---|
   | jede Minute | `curl -fsS -m 50 -H "Authorization: Bearer <NUXT_CRON_SECRET>" https://<domain>/api/cron/tick > /dev/null` |
   | täglich 04:00 | `bash <basis>/app/ops/backup.sh >> <basis>/backups/backup.log 2>&1` |

   Ohne `curl` geht der Takt auch mit `wget -q -O /dev/null --header="Authorization: Bearer <…>" https://<domain>/api/cron/tick`.
   Der Takt weckt die Website auf, falls Passenger sie beendet hatte.
7. **Prüfen:** `https://<domain>/api/health` → `"status":"ok"`, alle Jobs mit `lastOk` nach ein paar Minuten.
8. Discord-Redirect, Monitoring und Go-live-Checkliste wie in [betrieb.md](betrieb.md#go-live-checkliste).

## Aktualisieren

Paket bauen und hochladen, wahlweise:

- **GitHub Actions** (empfohlen, auch von Windows aus): Actions › „Deploy netcup Webhosting“ › Run workflow. Einmalig im
  Repo unter Settings › Environments › `netcup` anlegen:
  - Secrets: `NETCUP_SSH` (`<benutzer>@<host>`), `NETCUP_SSH_KEY` (privater Schlüssel aus Schritt 3),
    `NETCUP_SSH_KNOWN_HOSTS` (Ausgabe von `ssh-keyscan <host>`).
  - Variablen: `NETCUP_BASE` (absoluter Pfad von `<basis>`), `NETCUP_SITE_URL` (`https://<domain>`), optional `NETCUP_SSH_PORT`.
- **Lokal** (Linux, macOS oder Git Bash): `pnpm netcup:bundle`, dann
  `NETCUP_SSH=<benutzer>@<host> NETCUP_BASE=<basis> NETCUP_SITE_URL=https://<domain> ops/netcup/deploy.sh`.
- **Von Hand** (wenn SSH-Upload nicht geht): `pnpm netcup:bundle`, Inhalt von `dist/netcup/app` per SFTP (z. B. WinSCP)
  nach `<basis>/app.new`, dann im Dateimanager `app` → `app.old` und `app.new` → `app` umbenennen und
  `app/tmp/restart.txt` anlegen bzw. neu speichern.

Vorher ein Backup ziehen. Die Migrationen laufen beim Start der Website (`app.cjs`); mehrere gleichzeitig startende
Prozesse warten per Datenbank-Sperre aufeinander. Schlägt eine Migration fehl, startet die Website nicht (Fehlerseite);
dann `ops/netcup/deploy.sh --rollback` und das Backup einspielen.

## Hintergrund-Jobs

Dieselben Jobs wie in [betrieb.md](betrieb.md#hintergrund-jobs). Den Takt geben der Cronjob und, solange die Website
läuft, der Website-Prozess selbst. Doppelte Läufe verhindert die Sperre in `job_run`. Tagesjobs (03:15 und 03:30 UTC),
die verpasst wurden, holt der nächste Takt nach. `/api/cron/tick` antwortet mit dem Ergebnis je Job (`ok`, `not-due`,
`locked`, `error`) und HTTP 500, wenn ein Job fehlschlug; ohne `NUXT_CRON_SECRET` gibt es den Endpunkt nicht.

## Backup

`app/ops/backup.sh` liest `NUXT_DATABASE_URL` aus `<basis>/.env`, nutzt `mariadb-dump` oder `mysqldump`, prüft den Dump
und löscht Backups älter als `BACKUP_KEEP_DAYS`. Gibt es keines der beiden Programme in der SSH-Umgebung, die Datenbank
im WCP sichern (Datenbanken › Sicherung) und die automatischen netcup-Sicherungen nutzen; die Aufbewahrung in der
Datenschutzerklärung (14 Tage) muss dann zu dem passen, was netcup tatsächlich aufbewahrt.

Einspielen (Probe vorher in eine leere Datenbank):
`gunzip -c <basis>/backups/eudef-<zeit>.sql.gz | mariadb -h <host> -u <benutzer> -p <datenbank>` oder per phpMyAdmin im WCP.

## Datenschutz

- **Zugriffsprotokolle (DS-11):** Plesk schreibt sie selbst, mit voller IP-Adresse; kürzen wie mit Caddy lässt sich das
  hier nicht. In Plesk unter Logs › Log-Rotation die Aufbewahrung einstellen (z. B. 7 Tage) und denselben Wert als
  `NUXT_PUBLIC_LEGAL_SERVER_LOG_DAYS` setzen; die Datenschutzerklärung nennt ihn.
- **Auftragsverarbeitung:** AV-Vertrag mit netcup im CCP abschließen (gilt für Webhosting wie Root-Server).
- Alles Übrige wie in [betrieb.md](betrieb.md#datenschutz-im-betrieb).

## Grenzen gegenüber dem Root-Server

- Die Node.js-Version bestimmt netcup (Plesk). Sicherheitsupdates kommen, wenn netcup sie bereitstellt.
- Passenger startet die Website neu, wann es will; der erste Aufruf danach dauert einige Sekunden.
- Discord-Bot und TeamSpeak-Sync (Phase 9/10) brauchen eine dauerhafte Verbindung und laufen hier nicht; dafür braucht
  es einen Root-Server oder VPS.

## Offene Annahmen (beim Einrichten prüfen)

- Welche Node.js-Versionen das Paket anbietet (mindestens 22.18 nötig).
- Welche Datenbank und Version (MariaDB 10.11+ oder MySQL 8 getestet).
- Ob das kürzeste Cron-Intervall 1 Minute ist (sonst kommt die Zufallsverteilung zum Missionsbeginn entsprechend später).
- Ob in der SSH-Umgebung `tar`, `curl` und `mariadb-dump`/`mysqldump` vorhanden sind.
- Ob Passenger nach dem Umbenennen von `app.new` → `app` mit `tmp/restart.txt` den neuen Stand lädt (lokal getestet:
  Neustart per `restart.txt` funktioniert).
