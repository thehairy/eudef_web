# Betrieb auf dem netcup Webhosting

Anleitung für ein netcup Webhosting-Paket mit Node.js (Webhosting 4000) und Plesk-Oberfläche. Node-Anwendungen laufen
dort über Phusion Passenger: Passenger startet die Website beim ersten Aufruf und beendet sie im Leerlauf. Deshalb
kommt der Takt der Hintergrund-Jobs zusätzlich von einer geplanten Aufgabe, und alles, was die Website sich merken muss,
liegt in der Datenbank. Docker, Caddy und `ops/backup.sh` aus [betrieb.md](betrieb.md) gibt es hier nicht.

Stand des Pakets (Dezember 2026, aus dem Panel): Node.js 26.14, MySQL 8.4.13 auf eigenem Datenbankserver, Plesk mit
Node.js-Umgebung/Secrets, Git-Bereitstellung und geplanten Aufgaben vom Typ „URL abrufen“.
Getestet sind die Anwendung auf MySQL 8.4 und MariaDB (auch mit Server in Ortszeit) und das Paket unter Passenger 6.2,
lokal; auf dem echten Paket noch nicht.

## Ablauf

```
Push auf netcup ──► GitHub Actions „Deploy netcup Webhosting“ ──► Branch deploy-netcup (fertiges Paket, ein Commit)
                                                                       │
Plesk › Git (Webhook oder „Jetzt abrufen“) ◄───────────────────────────┘
   └─► /portal.eudef.eu/app  ──►  tmp/restart.txt  ──►  Passenger startet app.cjs: Migrationen, dann Website
```

Auf dem Server wird nichts gebaut und kein `npm install` ausgeführt: Der Branch `deploy-netcup` enthält das fertige
Paket aus `pnpm netcup:bundle` (Nuxt-Build mit allen Abhängigkeiten, Migrationen als Einzeldatei, Startdatei `app.cjs`).

## Einrichtung (einmalig)

Pfade am Beispiel `portal.eudef.eu`; Plesk zeigt sie relativ zum Webspace.

1. **SSL:** Websites & Domains › portal.eudef.eu › SSL/TLS-Zertifikate › Let's Encrypt, mit Weiterleitung HTTP → HTTPS.
2. **Datenbank:** Datenbanken › Datenbank hinzufügen. Name und Benutzer notieren, Passwort über „Erstellen“ erzeugen.
   Zugriffssteuerung **„Nur lokale Verbindungen zulassen“** (nicht „von beliebigem Host“). Falls die Website danach keine
   Verbindung bekommt, „Remoteverbindungen zulassen von“ mit der IP des Webservers wählen.
3. **GitHub:** einmal auf `netcup` pushen (oder Actions › „Deploy netcup Webhosting“ › Run workflow). Danach gibt es den
   Branch `deploy-netcup`.
4. **Git in Plesk:** portal.eudef.eu › Git › Repository hinzufügen:
   - Remote-Repository, URL `https://github.com/thehairy/eudef_web.git`, Name z. B. `portal.git`.
   - Bereitstellungsmodus „Automatisch“, Serverpfad **`/portal.eudef.eu/app`**.
   - „Zusätzliche Bereitstellungsaktionen“ an: `mkdir -p tmp && touch tmp/restart.txt`
   - Nach dem Anlegen in den Einstellungen des Repositorys den Branch **`deploy-netcup`** wählen und einmal abrufen.
   - Für automatisches Abrufen die Webhook-URL aus Plesk in GitHub unter Settings › Webhooks eintragen (Content type
     `application/json`, nur Push-Events). Ohne Webhook: in Plesk „Jetzt abrufen“ klicken.
5. **Node.js** (portal.eudef.eu › Node.js › Dashboard):
   - Node.js-Version 26.x, Anwendungsmodus `production`.
   - Anwendungsstamm `/portal.eudef.eu/app`, Dokumentenstamm `/portal.eudef.eu/app/public`, Anwendungsstartdatei `app.cjs`.
   - Kein „NPM install“.
6. **Umgebung** (Node.js › Umgebung). Passwörter und Schlüssel unter **Secrets**, den Rest unter Umgebungsvariablen:

   | Secret | Wert |
   |---|---|
   | `NUXT_DATABASE_URL` | `mysql://<benutzer>:<passwort>@<db-server>:3306/<datenbank>?allowPublicKeyRetrieval=true` (Server wie im Panel, z. B. `10.35.232.23`; Sonderzeichen im Passwort prozent-kodieren: `@` → `%40`, `:` → `%3A`, `/` → `%2F`, `?` → `%3F`) |
   | `NUXT_CRON_SECRET` | langer Zufallswert (Git Bash: `openssl rand -hex 32`) |
   | `NUXT_DISCORD_CLIENT_SECRET` | aus dem Discord Developer Portal |
   | `NUXT_DISCORD_BOT_TOKEN` | optional (auch im Adminpanel 06.8 Discord möglich) |
   | `NUXT_SECRET_KEY` | langer Zufallswert, mind. 32 Zeichen (`openssl rand -base64 48`); verschlüsselt Token und Secrets aus dem Adminpanel |
   | `NUXT_GITHUB_TOKEN` | optional, für Entwicklerportal › 03 GitHub und den Changelog-Eingang: fine-grained Token nur mit „Contents: read“ und „Pull requests: read“ (ohne Token gelten 60 GitHub-Abfragen je Stunde und ausgehender IP, die auf dem Webhosting womöglich mit anderen Kunden geteilt ist). Weitere Repos (Mods, Server-Skripte) liest es mit, wenn sie öffentlich sind; für fremde private Repos lässt sich im Portal je Repo ein eigenes Token hinterlegen (braucht `NUXT_SECRET_KEY`) |
   | `NUXT_DEPLOY_TOKEN` | optional, für Entwicklerportal › 02 Deploy: Deploy-PR main → netcup anlegen und per Merge-Commit mergen. Fine-grained Token mit „Pull requests: Read and write“ und „Contents: Read and write“; leer = `NUXT_GITHUB_TOKEN` (dann braucht der diese Rechte). Nicht nötig, wenn die Superuser in 02 Deploy unter „Dein GitHub-Token“ ihr eigenes Token hinterlegen (verschlüsselt mit `NUXT_SECRET_KEY`, geht vor diesem Wert). Ohne Schreibrecht zeigt 02 Deploy nur den Stand |
   | `NUXT_DATABASE_RO_URL` | optional, für Entwicklerportal › 06 Datenbank (Datagrid, SQL-Konsole): Verbindung wie `NUXT_DATABASE_URL`, aber mit einem eigenen DB-Benutzer, der nur `SELECT` auf die Portal-Datenbank hat (Plesk › Datenbanken › Benutzer, Rolle „Nur lesen“). Ohne den Wert laufen die Abfragen über den Portal-Benutzer in einer READ-ONLY-Transaktion. Statt hier lässt sich der Lese-Benutzer auch im Portal hinterlegen (06 Datenbank › Verbindungen, verschlüsselt mit `NUXT_SECRET_KEY`); der Wert hier geht vor. Weitere Datenbanken (z. B. Arma 3, bis zu 10, nur MySQL/MariaDB) werden nur dort eingerichtet |
   | `NUXT_DEPLOY_PLESK_URL` | optional: Link auf Plesk › Git dieser Domain, für den Knopf „Plesk öffnen“, wenn Plesk einen neuen Stand nicht geholt hat |

   | Variable | Wert |
   |---|---|
   | `NUXT_PUBLIC_SITE_URL` | `https://portal.eudef.eu` |
   | `NUXT_DISCORD_CLIENT_ID`, `NUXT_DISCORD_GUILD_ID`, `NUXT_DISCORD_MEMBER_ROLE_IDS` | wie in `.env.example` |
   | `NUXT_PUBLIC_LEGAL_*` | Impressum und Datenschutz (Name, Anschrift, E-Mail, `NUXT_PUBLIC_LEGAL_HOSTING_LOCATION`) |
   | `NUXT_PUBLIC_LEGAL_SERVER_LOG_DAYS` | Tage, die Plesk die Zugriffsprotokolle aufbewahrt (siehe Datenschutz) |

   `NUXT_SESSION_COOKIE_SECURE` weglassen. Keine leeren Variablen anlegen (eine leere Zuweisung überschreibt den Standard).
   Statt der Panel-Werte geht auch eine Datei `/portal.eudef.eu/.env` (eine Ebene über `app/`); Werte aus dem Panel haben Vorrang.
7. **Node.js aktivieren.** Der erste Aufruf von `https://portal.eudef.eu` spielt die Migrationen ein und dauert einige Sekunden.
   Prüfen: `https://portal.eudef.eu/api/health` → `"status":"ok"`.
8. **Takt der Jobs:** portal.eudef.eu › Geplante Aufgaben › Aufgabe hinzufügen:
   - Aufgabentyp „URL abrufen“, URL `https://portal.eudef.eu/api/cron/tick?key=<NUXT_CRON_SECRET>`
   - Ausführen: Cron-Stil `* * * * *`, Benachrichtigen „Nur Fehler“.
   - Nach ein paar Minuten zeigt `/api/health` bei jedem Job ein `lastOk`.
   Der Aufruf weckt die Website auch auf, falls Passenger sie beendet hatte.
9. **Discord:** im Developer Portal unter OAuth2 › Redirects `https://portal.eudef.eu/auth/discord/callback` eintragen;
   Login mit einem Mitglied und einem Gast testen. Bot, Rollen-Abgleich und Ankündigungen: [discord.md](discord.md).
10. **Daten:** lokal importieren (`pnpm data:import`, `pnpm data:verify`), lokal einen Dump ziehen
    (`docker compose exec mysql sh -c 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysqldump -uroot --single-transaction --no-tablespaces --set-gtid-purged=OFF eudef' > eudef.sql`)
    und in Plesk unter Datenbanken › Dump importieren (oder phpMyAdmin) einspielen. Der Dump ersetzt vorhandene Tabellen
    (`DROP TABLE IF EXISTS`) und bringt den Migrationsstand mit. Beide Seiten sind MySQL 8.4, eine Umwandlung ist nicht nötig.
    Danach Node.js › „App neu starten“.

## Aktualisieren

Auf `netcup` pushen (bzw. mergen). Der Workflow baut das Paket und schiebt es nach `deploy-netcup`, Plesk holt es per
Webhook (oder „Jetzt abrufen“) und startet die Anwendung über `tmp/restart.txt` neu. Die Migrationen laufen beim Start;
mehrere gleichzeitig startende Prozesse warten per Datenbank-Sperre aufeinander. Schlägt eine Migration fehl, startet die
Website nicht (Fehlerseite, Log unter portal.eudef.eu › Protokolle).

Vorher eine Datenbanksicherung ziehen (siehe Backup). Zurück zu einem älteren Stand: den Workflow von Hand auf einem
älteren Commit starten (Run workflow › Branch/Tag) und die Sicherung einspielen, falls Migrationen dazwischen lagen.

Falls die Bereitstellungsaktion den Neustart nicht auslöst: Node.js › Dashboard › „App neu starten“.

## Hintergrund-Jobs

Dieselben Jobs wie in [betrieb.md](betrieb.md#hintergrund-jobs). Den Takt geben die geplante Aufgabe und, solange die
Website läuft, der Website-Prozess selbst; doppelte Läufe verhindert die Sperre in `job_run`. Tagesjobs (03:15 und
03:30 UTC), die verpasst wurden, holt der nächste Takt nach. `/api/cron/tick` antwortet mit dem Ergebnis je Job (`ok`,
`not-due`, `locked`, `error`) und HTTP 500, wenn ein Job fehlschlug, dann meldet Plesk den Fehler. Der Schlüssel geht
als `?key=` oder als Header `Authorization: Bearer …`; ohne `NUXT_CRON_SECRET` gibt es den Endpunkt nicht.

## Portal als App (PWA) und Push

Manifest, Symbole, `sw.js` und `offline.html` liegen in `public/` und kommen auf dem Webhosting direkt vom Webserver
(Dokumentenstamm). Push braucht `NUXT_SECRET_KEY` (verschlüsselt den privaten Push-Schlüssel, Einstellung `push.vapid`)
und `NUXT_PUBLIC_SITE_URL` mit https (Kontaktadresse für die Push-Dienste; Apple lehnt Platzhalter wie localhost ab).
Ausgehende https-Verbindungen zu `fcm.googleapis.com`, `*.push.apple.com` und `*.push.services.mozilla.com` müssen
erlaubt sein. Zugestellt wird im Job `push:send` (Takt) und direkt nach jeder neuen Benachrichtigung.
Prüfen nach dem Ausrollen: Konto › „App & Push“ einschalten, „Test senden“. Kommt nichts an, steht der Grund im
Protokoll der Node-Anwendung (`[push]`) bzw. in `outbox.last_error` (kind `push.notify`).
Wird `sw.js` vom Webserver lange zwischengespeichert, kommen Änderungen am Service Worker verzögert an (Browser prüfen
spätestens nach 24 Stunden); bei Bedarf in Plesk für `/sw.js` den Header `Cache-Control: no-cache` setzen.

## Backup

Plesk: portal.eudef.eu › Backup und Wiederherstellen (Datenbank einschließen), vor jedem Update und regelmäßig.
Ohne Plesk-Rechte: Entwicklerportal › 02 Deploy (auch im Deploy-Dialog) oder 06 Datenbank › „Sicherung herunterladen“.
Das ist die ganze Portal-Datenbank als `.sql.gz` (DROP/CREATE + INSERTs, Zeiten in UTC, Anmeldesitzungen nur als
Struktur), einspielbar über phpMyAdmin › Importieren oder `mysql -u BENUTZER -p DATENBANK < datei.sql`. Ziehen dürfen
nur Personen auf der Schreib-Liste der Datenbank (leer = alle Superuser). Die Datei enthält alle Mitgliederdaten:
sicher ablegen und nach dem erfolgreichen Deploy löschen.
Zusätzlich die automatischen netcup-Sicherungen. Die Aufbewahrung in der Datenschutzerklärung (14 Tage) muss zu dem
passen, was dort tatsächlich aufbewahrt wird; bei Abweichung den Text anpassen lassen.
`app/ops/backup.sh` (mysqldump per Cron) braucht SSH-Zugang und die Datenbank-URL in `/portal.eudef.eu/.env`; mit den
Panel-Secrets ist es nicht nötig.

## Datenschutz

- **Zugriffsprotokolle (DS-11):** Plesk schreibt sie selbst, mit voller IP-Adresse; kürzen wie mit Caddy geht hier nicht.
  Unter Protokolle › Log-Rotation die Aufbewahrung einstellen (z. B. 7 Tage) und denselben Wert als
  `NUXT_PUBLIC_LEGAL_SERVER_LOG_DAYS` setzen; die Datenschutzerklärung nennt ihn.
- **Cron-Schlüssel im Log:** Der Aufruf mit `?key=` steht im Zugriffsprotokoll. Der Schlüssel kann nur die fälligen Jobs
  anstoßen; wer ihn hat, erreicht nichts, was nicht ohnehin jede Minute passiert.
- **Auftragsverarbeitung:** AV-Vertrag mit netcup im CCP abschließen.
- Alles Übrige wie in [betrieb.md](betrieb.md#datenschutz-im-betrieb).

## Alternative ohne Plesk-Git: Upload per SSH

`pnpm netcup:bundle`, dann `NETCUP_SSH=<benutzer>@<host> NETCUP_BASE=/portal.eudef.eu ops/netcup/deploy.sh`
(lädt nach `app.new`, tauscht gegen `app`, `--rollback` stellt den vorigen Stand wieder her). Braucht SSH mit `tar`.

## Grenzen gegenüber dem Root-Server

- Die Node.js-Version bestimmt netcup (Plesk). Sicherheitsupdates kommen, wenn netcup sie bereitstellt.
- Passenger startet die Website neu, wann es will; der erste Aufruf danach dauert einige Sekunden.
- Der Discord-Bot läuft ohne Dauerverbindung über die REST-API im Minutentakt ([discord.md](discord.md)); Live-Ereignisse aus Discord (Gateway) gibt es hier nicht.
- Der TeamSpeak-Abgleich braucht keine Dauerverbindung: Er verbindet sich bei jedem Takt per ServerQuery (TCP,
  Port meist 10011), fragt ab, setzt Gruppen und trennt wieder. Voraussetzung: netcup lässt ausgehende Verbindungen
  auf diesen Port zu. Prüfen im Adminpanel 06.7 mit „Verbindung testen“; „Keine Verbindung … (Zeitüberschreitung)“
  heißt dann meist, dass der Port gesperrt ist (Webhosting) oder der TS-Hoster die IP nicht zulässt.

## Offene Annahmen (beim Einrichten prüfen)

- Ob ausgehende TCP-Verbindungen zum TeamSpeak-Query-Port (10011) erlaubt sind (siehe oben, „Verbindung testen“).
- Ob geplante Aufgaben jede Minute laufen dürfen (sonst kommt die Zufallsverteilung zum Missionsbeginn entsprechend später).
- Ob „Nur lokale Verbindungen“ für den Webserver reicht, obwohl der Datenbankserver eine eigene Adresse hat.
- Ob Plesk-Git den jedes Mal neu geschriebenen Branch `deploy-netcup` sauber abholt (er wird per Force-Push ersetzt,
  damit das Repo nicht wächst). Falls nicht: Repository in Plesk entfernen und neu hinzufügen, oder mir Bescheid geben.
- In welchem Verzeichnis Plesk die zusätzliche Bereitstellungsaktion ausführt (erwartet: im Serverpfad). Falls `tmp/`
  falsch landet, den absoluten Pfad `/portal.eudef.eu/app/tmp/restart.txt` verwenden.

## Entwicklerportal › 02 Deploy

Das Paket trägt in der Datei `VERSION` seinen Quell-Commit (volle SHA) und die Bauzeit. `app.cjs` reicht beides als `EUDEF_BUILD` an den Server weiter, dazu die Dauer der Migrationen als `EUDEF_MIGRATE_MS`. So weiß das Portal, mit welchem Stand es läuft, und vergleicht ihn mit dem Kopf von `netcup`:

- Liegt das neue Paket in `deploy-netcup` bereit, das Portal läuft aber nach 15 Minuten noch mit dem alten Stand, zeigt 02 Deploy „Plesk hat nicht geholt“. Dann in Plesk unter Git „Jetzt Pull“ und „Jetzt bereitstellen“.
- Zwischen „Plesk hat die Dateien getauscht“ und dem Neustart läuft der alte Prozess weiter und lädt Routen aus dem neuen Paket nach. Das ergibt kurz zufällige 500er (z. B. `Invalid lazy handler result`, `page.blocks is not iterable`), auch für Gäste. Das Portal erkennt das (Datei `VERSION` ≠ Start-Stand), führt solche Fehler im Fehlerprotokoll als „erwartet“ und fasst `tmp/restart.txt` selbst an, damit Passenger sofort neu startet.
- Den ersten Start je Stand hält die Tabelle `deploy_run` fest („bis live“ im Verlauf).
- Ohne `VERSION` (lokal, Docker) kennt das Portal seinen Stand nicht; 02 Deploy zeigt dann „Stand unbekannt“. Docker kann `EUDEF_BUILD="<sha> <zeit>"` selbst setzen.
