# Betrieb und Go-live

Anleitung für den Netcup Root-Server. Alles läuft mit Docker Compose aus diesem Repo: `mysql` (MySQL 8.4),
`web` (Nuxt/Nitro, spielt beim Start die Migrationen ein) und `caddy` (TLS, Reverse Proxy, Zugriffsprotokoll).

## Einrichtung

1. Docker Engine mit Compose-Plugin installieren, Firewall: nur 22, 80, 443 (TCP) und 443 (UDP) offen.
2. Repo nach `/srv/eudef/eudef_web` klonen, `cp .env.example .env`, `chmod 600 .env` und ausfüllen:
   - Starke Werte für `MYSQL_PASSWORD` und `MYSQL_ROOT_PASSWORD`. `DATABASE_URL`/`NUXT_DATABASE_URL` aus der
     `.env` gelten nur außerhalb von Docker; im Container setzt `docker-compose.yml` die Adresse selbst.
   - `NUXT_PUBLIC_SITE_URL=https://<domain>`, `SITE_DOMAIN=<domain>` (ohne `https://`), `ACME_EMAIL`.
   - Discord: `NUXT_DISCORD_CLIENT_ID`, `NUXT_DISCORD_CLIENT_SECRET`, `NUXT_DISCORD_GUILD_ID`,
     `NUXT_DISCORD_MEMBER_ROLE_IDS` (ohne Rollen kommt jede zugeordnete Akte ins Portal).
   - `NUXT_SESSION_COOKIE_SECURE` **weglassen** (Standard `true`).
   - Impressum/Datenschutz: alle `NUXT_PUBLIC_LEGAL_*` (LP-07). Solange etwas fehlt, zeigen beide Seiten den
     Entwurfs-Hinweis.
   - Gameserver: im Adminpanel › Verbindungen › Gameserver (mehrere Server mit IP, Port, Passwort; je Mission einer). `NUXT_PUBLIC_GAMESERVER_ADDRESS` wird nur einmalig als „Hauptserver“ übernommen; `NUXT_PUBLIC_GAMESERVER_PASSWORD_CHANNEL` (LP-06).
   - Discord-Einladung und TeamSpeak nur setzen, wenn sie vom Standard abweichen. Eine leere Zuweisung
     (`NUXT_PUBLIC_DISCORD_INVITE=`) überschreibt den Standard mit nichts.
3. Starten: `docker compose --profile app up -d --build`. Caddy holt das Zertifikat, sobald die Domain auf den Server zeigt.
4. Prüfen: `curl -s https://<domain>/api/health` → `"status":"ok"`.

## Aktualisieren

```bash
cd /srv/eudef/eudef_web
ops/backup.sh                      # vorher sichern
git pull
docker compose --profile app up -d --build web
docker compose logs -f web         # Migrationen und Start ansehen
```

Migrationen laufen beim Start des Containers. Schlägt eine fehl, startet die Website nicht; dann das Backup
mit `ops/restore.sh` zurückspielen und den alten Stand bauen (`git checkout <vorheriger Commit>`).

## Hintergrund-Jobs

Den Takt gibt der Website-Prozess jede Minute (Nitro-Task `jobs:tick`); welche Jobs dran sind, steht in
`apps/web/server/lib/jobs.ts`. Zeiten in UTC:

| Job | Wann | Was |
|---|---|---|
| `missions:autoassign` | jede Minute | „Ja“ ohne Slot zum Missionsbeginn verteilen (MI-25) |
| `discord:outbox` | jede Minute | Discord-Nachrichten aus der Outbox: DMs (Gesprächstermine), Changelog-Posts, „Server offen“, Personalankündigung; braucht ein Bot-Token und den Hauptschalter (06.8 Discord), sonst verfallen Aufträge nach einem Tag |
| `discord:roles` | jede Minute | Discord-Rollen nach Rang, Laufbahn, Dienstposten und OE abgleichen ([discord.md](discord.md)), nur wenn eingeschaltet |
| `discord:missions` | jede Minute | Missions-Channels anlegen, „Anmeldung offen“ und UPs posten, nach dem Ende archivieren, nur wenn eingeschaltet |
| `bingo:tick` | jede Minute | Missions-Bingo (nur mit eingeschaltetem Modul): Karten zum Missionsbeginn austeilen, automatische Felder setzen, beendete Runden abschließen und das Ergebnis posten, wenn unter Verbindungen → Discord „Missions-Bingo“ an ist (Standard aus) |
| `changelog:tick` | jede Minute | Changelog: geplante und „sobald live“ wartende Ausgaben veröffentlichen, gemergte PRs in den Eingang der Redaktion holen (07.2), PR-Umfang/Migrationen nachladen (mit `NUXT_GITHUB_TOKEN` 10 PRs je Minute, ohne gedrosselt 1 PR alle 10 Minuten), ungenutzte Changelog-Bilder nach einem Tag löschen |
| `status:check` | jede Minute | Serverstatus (05.3): TeamSpeak, Gameserver, Skilltree und Portal prüfen, Ausfall nach drei Fehlversuchen mit automatischer Störungsmeldung, Meldungen auf Discord posten ([Serverstatus](#serverstatus-053)) |
| `uploads:prune` | täglich 03:50 | Hochgeladene Dateien (Tabelle `upload`), auf die nichts mehr zeigt, nach einem Tag löschen |
| `status:prune` | täglich 04:00 | Messwerte des Serverstatus nach 35 Tagen, Meldungen nach einem Jahr löschen |
| `errors:prune` | täglich 04:15 | Fehlerprotokoll (Entwicklerportal 05): einzelne Vorkommen nach 30 Tagen löschen, Gruppen bleiben; „Nach Deploy erwartet“ nach 2 h Ruhe schließen |
| `db:snapshot` | täglich 04:30 | Entwicklerportal › 06 Datenbank: Größe je Tabelle messen (Wachstum, Prognose), Messungen nach 400 Tagen löschen |
| `db:log-prune` | täglich 04:45 | Entwicklerportal › 06 Datenbank: Protokoll des Datenbank-Werkzeugs nach 180 Tagen löschen |
| `dev:view-as` | jede Minute | Entwicklerportal › 08 Als Mitglied ansehen: abgelaufene Ansichten (30 min) schließen und protokollieren |
| `sanctions:decay` | täglich 03:15 | abgebaute Sanktionspunkte in der Akte vermerken (SA-15) |
| `privacy:retention` | täglich 03:30 | Login-IPs nach 90 Tagen, abgelaufene Sitzungen, Ehemalige 12 Monate nach dem Austritt, Terminanfragen von Anwärtern nach 90 Tagen löschen (DS-02, DS-12) |

Lauf, Erfolg und Fehler stehen in der Tabelle `job_run`; eine Sperre dort verhindert doppelte Läufe, auch wenn mehrere
Prozesse takten. Tagesjobs, die wegen eines Neustarts ihren Termin verpasst haben, holt der nächste Takt nach.

Betrieb auf dem netcup Webhosting statt mit Docker: [betrieb-netcup.md](betrieb-netcup.md).

## Monitoring (GL-03)

`GET /api/health` liefert `status`, `database`, `uptime` und je Job den letzten Erfolg und Fehler. HTTP 503, wenn
die Datenbank nicht antwortet oder ein Job überfällig ist (Verteilung > 5 min, Tagesjobs > 26 h ohne Erfolg; nach
einem Neustart zählt die Startzeit). Die Antwort enthält keine personenbezogenen Daten.

- Docker-Healthcheck (`docker compose ps` zeigt `healthy`/`unhealthy`) und Caddy nutzen den Endpunkt bereits.
- Von außen: einen Monitor (z. B. Uptime Kuma auf einem anderen Rechner oder ein Dienst wie UptimeRobot) auf
  `https://<domain>/api/health` alle 1–5 Minuten, Alarm per Discord-Webhook oder Mail bei Status ≠ 200.
- Fehler der Jobs stehen zusätzlich im Log: `docker compose logs web | grep fehlgeschlagen`.
- Container-Logs rollen bei 10 MB (3 Dateien). Sie enthalten keine IP-Adressen.

## Serverstatus (05.3)

Mitglieder erreichen die Seite über das Statussymbol oben rechts im Seitenkopf (neben „Feedback“); es zeigt bei Ausfall, Wartung, Langsamkeit oder einer Wartung in den nächsten 24 Stunden einen Kurztext.

Der Job `status:check` prüft jede Minute (einzeln abschaltbar unter Adminpanel › Verbindungen › Status, nur Superuser):

| Dienst | Prüfung | Voraussetzung |
|---|---|---|
| TeamSpeak | eigene ServerQuery-Sitzung, `serverinfo` (Nutzer, Slots, Laufzeit, Version) | Zugangsdaten aus Verbindungen › TeamSpeak; ausgehend TCP 10011 |
| Gameserver | Steam-Abfrage A2S per UDP (Name, Karte, Mission, Spieler, auf Wunsch Namen) | je Server mit „Status prüfen“ unter Verbindungen › Gameserver (Dienst `gs:<id>`); Abfrage-Port = Spielport + 1 (2302 → 2303) oder eigener Wert; **ausgehend UDP** |
| Skilltree | HTTPS-Aufruf der Startseite, langsam ab 1500 ms (einstellbar), Zertifikat höchstens stündlich | Adresse aus Verbindungen › Skilltree oder eigener Wert |
| Portal | Datenbank (`SELECT 1`) und die Minuten-Jobs | – |

- Ein Dienst gilt erst nach **drei Fehlversuchen in Folge** als ausgefallen. Dann legt der Job eine Störungsmeldung an,
  läutet die Glocke bei allen mit „Serverstatus: Meldungen schreiben“ (und Superusern) und postet – wenn unter Status
  eingeschaltet und Discord eingerichtet ist – in den gewählten Channel. Die erste erfolgreiche Prüfung beendet die
  Meldung („Wieder erreichbar nach …“) und postet auf Wunsch eine Entwarnung.
- Während einer laufenden Wartungsmeldung zeigt der betroffene Dienst „Wartung“ statt „Ausfall“.
- „Gameserver aus ohne Einsatz“: außerhalb des Fensters um veröffentlichte Missionen (Vorlauf einstellbar) gilt ein
  nicht erreichbarer Gameserver als „Aus“, nicht als Ausfall.
- Antwortet ein Dienst mit einem Anmeldefehler (z. B. falsches Query-Passwort), zeigt der Status „unbekannt“ statt
  Ausfall – die Prüfung selbst ist dann kaputt, nicht der Dienst.
- **Netcup Webhosting:** ob ausgehend UDP (A2S) und TCP 10011 erlaubt sind, ist ungeprüft. Nach dem Deploy unter
  Verbindungen › Status „Jetzt prüfen“ drücken: steht beim Gameserver dauerhaft „Prüfung scheitert“ bzw. „Ausfall“, obwohl
  der Server läuft, blockiert das Hosting den Weg.
- Ist das ganze Portal weg, kann es das nicht selbst melden. Dafür den externen Monitor aus dem Abschnitt Monitoring
  nutzen (`/api/health`).
- Öffentliche Seite `/status` (Standard aus): nur Zustände, Verlauf und Meldungen, keine Adressen, Spielernamen oder
  Verfasser.

## Backup und Wiederherstellung (GL-02)

`ops/backup.sh` schreibt einen konsistenten Dump nach `BACKUP_DIR` (Standard `/srv/eudef/backups`), prüft, dass er
vollständig ist, löscht Backups älter als `BACKUP_KEEP_DAYS` (Standard 14) und kopiert mit `BACKUP_RCLONE_REMOTE`
außer Haus (z. B. Netcup Storage Box, per `rclone config` als verschlüsseltes `crypt`-Ziel einrichten).

```cron
0 4 * * * cd /srv/eudef/eudef_web && ops/backup.sh >> /var/log/eudef-backup.log 2>&1
```

**Wiederherstellung proben** (vor dem Go-live und danach etwa vierteljährlich):

```bash
ops/restore.sh /srv/eudef/backups/eudef-<Zeitstempel>.sql.gz eudef_restore
# → „Eingespielt in 'eudef_restore': N Tabellen, M Mitglieder“ – mit der Website vergleichen
docker compose exec mysql sh -c 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysql -uroot -e "DROP DATABASE eudef_restore"'
```

Ernstfall: `docker compose stop web`, `ops/restore.sh <datei>` (fragt nach), `docker compose start web`.

Datenschutz: Backups enthalten personenbezogene Daten. Ein gelöschtes Mitglied steckt noch bis zu
`BACKUP_KEEP_DAYS` Tage in alten Backups. Wird ein Backup eingespielt, Löschaufträge seit diesem Zeitpunkt erneut
ausführen (Karte „DSGVO · Löschaufträge“ unter 06 Adminpanel › Rechte bzw. Tabelle `deletion_log`).

## Datenschutz im Betrieb

- **Zugriffsprotokoll (DS-11):** Caddy schreibt nach `caddy-data:/logs/access.log`, rollt täglich und behält 7 Tage;
  IP-Adressen werden auf /24 bzw. /48 gekürzt, Cookies nicht protokolliert.
- **Auskunft (Art. 15):** jedes Mitglied unter Konto › „Meine Daten“ als JSON; die Datenschutzverantwortlichen
  (Superuser) für jede Akte unter 06 Adminpanel › Rechte.
- **Löschauftrag (Art. 17):** Mitglied stellt ihn unter Konto, ein Superuser führt ihn unter 06 Adminpanel › Rechte
  aus. Frist: 1 Monat; die Karte im Dashboard zeigt offene und überfällige Aufträge. Die Akte wird gelöscht,
  Teilnahmen bleiben als „Gelöschtes Mitglied #n“, Namen in Freitexten werden ersetzt.
- **Ausgetretene:** 12 Monate nach dem Austrittsdatum löscht `privacy:retention` Konto und Akte automatisch
  („Ehemaliges Mitglied“).
- **Nach dem Go-live kein `pnpm data:import` mehr:** Der Import würde gelöschte Personen aus den Sheets neu anlegen.

## Go-live-Checkliste

1. **Daten (GL-01):** Auf dem Arbeitsrechner `pnpm data:import --dry-run` mit den aktuellen xlsx-Exporten, Bericht
   ohne unbekannte Namen, dann echter Import gegen eine lokale DB, `pnpm data:verify`. Danach Backup lokal ziehen
   und auf dem Server mit `ops/restore.sh` einspielen (oder den Import direkt gegen den Server-Tunnel laufen lassen).
2. **Angaben (LP-06, LP-07):** `NUXT_PUBLIC_LEGAL_*` und Gameserver in `.env`; `/impressum` und `/datenschutz` ohne
   Entwurfs-Hinweis, Lexikon zeigt die Serveradresse.
3. **Discord (GL-04):** In der Discord-Anwendung unter *OAuth2 › Redirects* `https://<domain>/auth/discord/callback`
   eintragen; Login einmal mit einem Mitglied und einem Gast testen.
4. **Backup (GL-02):** Cron eingerichtet, erstes Backup außer Haus angekommen, Wiederherstellung geprobt.
5. **Monitoring (GL-03):** externer Monitor auf `/api/health` alarmiert (einmal mit `docker compose stop web` testen).
6. **Umstieg (GL-04):** DNS der Domain (und `www`) auf den Server; alte Forum-Adressen leiten per 301 weiter
   (`nuxt.config.ts` → `routeRules`). Bisherige Landingpage abschalten, wenn die neue erreichbar ist.
7. **Zugriffsprotokoll (DS-11):** nach einem Tag prüfen, dass `access.log` gekürzte IPs enthält:
   `docker compose exec caddy sh -c 'tail -n 1 /data/logs/access.log'`.
