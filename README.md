# EUDEF Web

Website und Einsatz-Portal der **European Defence Force** (Arma 3 MilSim). Neubau der Portal-Demo vom
04.12.2026 mit voller Funktionsparität (siehe [docs/paritaet.md](docs/paritaet.md)).

## Stack

| Bereich | Wahl |
|---|---|
| Laufzeit | Node.js 26 (LTS), pnpm 12; auf dem Webhosting reicht Node.js 22.18 |
| Website | Nuxt 4.7, Vue 3, Nuxt UI 4, Tailwind CSS 4 |
| Sprache | TypeScript 6, `strict` |
| Datenbank | MySQL 8.4 LTS, Drizzle ORM 0.45, Migrationen mit drizzle-kit |
| Tests | Vitest (Regeln, Schema gegen MySQL), Playwright (Browser) |
| Betrieb | Docker Compose, lokal und auf dem Root-Server |

## Aufbau

```
apps/web            Nuxt-App: Landingpage (SSR) und Portal (/portal, im Browser gerendert)
packages/db         Drizzle-Schema (101 Tabellen), Migrationen, Datenbank-Client
packages/domain     Fachregeln ohne Datenbank: Rechte, Zeiten; später Slotregeln, Stunden, Sanktionen
packages/ui-tokens  Design-Tokens „EUDEF Tactical UI“ → Tailwind-Theme (erzeugt, nicht von Hand ändern)
tools/import        Datenimport aus Demo und Google-Sheets-Exporten (Phase 2)
tools/accounts      Discord-Zuordnungen per Kommandozeile (Notbehelf; im Alltag über 03 Mitglieder im Portal)
docs/paritaet.md    Abnahmeliste: jede Funktion der Demo
docs/betrieb.md     Betrieb auf dem Root-Server, Backup, Monitoring, Go-live
docs/betrieb-netcup.md  Betrieb auf dem netcup Webhosting (Plesk/Passenger, MariaDB)
ops/                Caddyfile, Backup- und Restore-Skript
```

Regeln für den Code:

- **Fachregeln gehören in `packages/domain`**, nicht in Vue-Komponenten. Reine Funktionen mit Vitest-Tests.
- **Der Server entscheidet, der Browser zeigt an.** Jede Aktion geht über eine API-Route, die Rechte prüft und mit Zod validiert.
- **Zeitpunkte in UTC**, Anzeige in Europe/Berlin (`@eudef/domain` → `time.ts`). Kalendertage als `YYYY-MM-DD`.
- **Farben und Schriften nur über Tokens** (`bg-surface-200`, `text-ink-muted`, `type-heading-m` …), nie als Hex-Wert.
- Pakete werden als TypeScript-Quelltext genutzt (kein Build-Schritt); relative Importe mit `.ts`-Endung, damit Node 26 sie direkt ausführen kann.

## Lokal starten

Voraussetzungen: Node 26, pnpm 12 (`npm i -g pnpm@12`), MySQL 8.4 (per Docker oder lokal installiert).

```bash
cp .env.example .env
pnpm install
pnpm db:up          # MySQL 8.4 in Docker (ohne Docker: siehe unten)
pnpm db:migrate     # Schema einspielen
pnpm dev            # http://localhost:3000, Portal unter /portal
```

**MySQL ohne Docker** (z. B. MySQL Community Server unter Windows): Datenbank und Benutzer einmal anlegen, dann wie oben
weiter ab `pnpm db:migrate`. Die Werte passen zu `DATABASE_URL` in `.env.example`.

```sql
CREATE DATABASE eudef CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
CREATE USER 'eudef'@'localhost' IDENTIFIED BY 'eudef';
GRANT ALL ON eudef.* TO 'eudef'@'localhost';
```

### Discord-Login einrichten

1. Unter <https://discord.com/developers/applications> eine Anwendung anlegen.
2. *OAuth2 › Redirects*: `http://localhost:3000/auth/discord/callback` (lokal) bzw. `https://<domain>/auth/discord/callback`.
3. Client-ID und Client-Secret in `.env` eintragen (`NUXT_DISCORD_CLIENT_ID`, `NUXT_DISCORD_CLIENT_SECRET`).
4. Server-ID des EUDEF-Discords und die Rollen, die das Portal freischalten, eintragen (`NUXT_DISCORD_GUILD_ID`,
   `NUXT_DISCORD_MEMBER_ROLE_IDS`, kommagetrennt). Rechtsklick › „ID kopieren“ geht nach Einschalten des Entwicklermodus.
   Ohne diese beiden Werte prüft das Portal keine Rollen – nur für die lokale Entwicklung gedacht.

Abgefragt werden nur die Scopes `identify` und `guilds.members.read`. Das Discord-Token wird direkt nach dem Login
zurückgegeben und nie gespeichert.

### Wer kommt ins Portal?

Die Akte wird **nur über die Discord-ID** gefunden (`external_identity`), nie über Namen. Weil der Import keine Discord-IDs
kennt, ordnet die Verwaltung sie zu. Seit Phase 4 geht das im Portal (Recht „Discord-Konten zuordnen“): Anfragen
aus dem Login bestätigt man unter **03 Mitglieder › Discord-Zuordnungen**, eine Discord-ID trägt man im Dossier unter
**Verwaltung › Discord-Konto** ein. Für den allerersten Superuser, solange noch niemand im Portal zuordnen kann, gibt es
weiter die Kommandozeile:

| Befehl | Zweck |
|---|---|
| `pnpm accounts list` | Offene Anfragen „Konto zuordnen“ und eingetragene, unbestätigte Discord-IDs |
| `pnpm accounts link <callsign> <discord-id>` | Discord-ID einer Akte eintragen; beim nächsten Login fragt das Portal „Bist du das?“ |
| `pnpm accounts accept <nr> [callsign]` | Anfrage aus dem Login annehmen (optional mit korrigiertem Callsign) |
| `pnpm accounts reject <nr>` | Anfrage ablehnen |
| `pnpm accounts unlink <callsign>` | Verbindung lösen; alle Sitzungen enden sofort |

Ins Portal kommt, wer eine bestätigte Akte hat, nicht entlassen ist und auf Discord eine der Freischalt-Rollen hat.
Entlassene sehen „Zugang gesperrt“ und erreichen nur ihre Kontoseite; alle anderen sehen ihr Profil „nicht freigeschaltet“.
Die Rollen werden bei jedem Login geprüft und mit „Freischaltung erneut prüfen“ (ohne Bot-Token: kurzer Umweg über Discord).

## Befehle

| Befehl | Zweck |
|---|---|
| `pnpm lint` / `pnpm lint:fix` | ESLint (Nuxt-Konfiguration, Stil inklusive) |
| `pnpm typecheck` | TypeScript in allen Paketen, `nuxt typecheck` für die App |
| `pnpm test` | Vitest; die Schema-Tests laufen nur mit `DATABASE_URL` |
| `pnpm build` && `pnpm test:e2e` | Playwright gegen den gebauten Server und eine Discord-Attrappe; Login-Abläufe nur mit `DATABASE_URL` (legt erfundene `E2E-…`-Daten an) |
| `pnpm tokens` | `theme.css` aus `tokens.json` neu erzeugen |
| `pnpm db:generate` | Nach Schema-Änderung eine Migration erzeugen und committen |
| `pnpm db:migrate` | Migrationen einspielen |
| `pnpm db:reset --yes` | Lokale Datenbank leeren und neu migrieren, z. B. um den Import von vorn zu testen (nur localhost; löscht auch Konten und Discord-Zuordnungen) |
| `pnpm db:studio` | Drizzle Studio |
| `pnpm data:import --dry-run` | Probelauf des Datenimports, schreibt nur den Bericht nach `import-data/` |
| `pnpm data:import` | Datenimport in die Datenbank (nur wenn der Probelauf sauber ist) |
| `pnpm data:import --org-only` | Nur Organisation und Rechte aus `Demo-Datenbestand*.json` (ohne Mitgliederliste) |
| `pnpm data:verify` | Wirksame Rechte aller Mitglieder mit der Demo vergleichen (Abnahme Phase 4) |
| `pnpm data:import --missions` | Nur Missions-Stammdaten aus `Demo-Datenbestand*.json`: Karten, DLCs, Loadouts, Funkgeräte, Freigaben der Rollen, Team-Vorlagen, Presets, Begrenzungen |
| `pnpm data:import --missions --demo-missions` | Zusätzlich die anstehenden Demo-Missionen mit Rückmeldungen und Belegung (nur lokal zum Ausprobieren) |
| `pnpm data:import --modset` | Nur das Modset (05.1) aus `Demo-Datenbestand*.json`: Version, Preset-Namen, Kern-Mods, Creator DLCs, optionale Mods |

**Schema ändern:** `packages/db/src/schema/*.ts` anpassen → `pnpm db:generate` → Migration prüfen und committen. Die CI bricht ab,
wenn Schema und Migrationen nicht zusammenpassen.

## CI

GitHub Actions (`.github/workflows/ci.yml`) bei jedem Pull Request: Tokens aktuell, Lint, Typprüfung, Migration gegen
MySQL 8.4, Abgleich Schema ↔ Migrationen, Unit- und Schema-Tests, Build, Playwright (Desktop und Handy) und ein
Probe-Build des Docker-Images.

## Betrieb

`docker compose --profile app up -d --build` startet MySQL, die Website und Caddy (TLS, Reverse Proxy, Zugriffsprotokoll
7 Tage). Der Container spielt beim Start die Migrationen ein. Einrichtung, Backup (`ops/backup.sh`, `ops/restore.sh`),
Monitoring über `/api/health` (Datenbank und Hintergrund-Jobs), Datenschutz im Betrieb und die Go-live-Checkliste stehen
in [docs/betrieb.md](docs/betrieb.md).

Hintergrund-Jobs (Nitro-Tasks, `nuxt.config.ts` → `scheduledTasks`): `missions:autoassign` jede Minute,
`sanctions:decay` 03:15, `privacy:retention` 03:30 (IP-Adressen nach 90 Tagen, Ehemalige 12 Monate nach dem Austritt).

## Datenimport

Der Import liest aus dem Ordner `import-data/` (von Git ignoriert):

| Datei | Inhalt |
|---|---|
| `Mitgliederliste*.xlsx` | Export der **Original**-Mitgliederliste (nicht die „Kopie von …“) |
| `*.html` | Die Demo; daraus kommen Bereiche, Laufbahnen, Ränge, Rollenkatalog und OEs (Demo gewinnt bei Stammdaten) |
| `Demo-Datenbestand*.json` | Datenbestand der Demo (aus dem EUDEF-Paket, `2-Datenbank/`); daraus kommen Dienstposten mit Voraussetzungen, Organigramm, OE-Leitungen, Rechtevergabe, Superuser, Aufnahme-Checkliste und bestätigter Urlaub |
| `aliases.json` | Von Hand gepflegt: Schreibweisen → Callsign, Ausgeschiedene, Testeinträge, Rollennamen (Vorlage: `tools/import/aliases.example.json`) |

Ablauf: `pnpm data:import --dry-run` erzeugt `import-data/importbericht-….md` mit Umfang, unbekannten Namen und Hinweisen.
Unbekannte Namen in `aliases.json` eintragen, bis der Bericht „Sauber“ meldet; dann `pnpm data:import`.

Regeln: Gelesen werden nur Eingaben, Formelergebnisse höchstens als Prüfwert. In der Rollen-Matrix leitet das Sheet viele
Freigaben per Spaltenformel ab (z. B. Grenadier 2-UP → MG-Hilfsschütze 2-UP). Jede solche Formel wird zur bedingten Freigabe
(`unlock_rule`, Bedingung als Stufenliste) und gilt im Portal live; der Bericht gleicht die Regeln mit den angezeigten Werten
ab („Regel-Abgleich“). Passt eine Formel nicht ins Muster, wird ihr Ergebnis als feste Freigabe übernommen. Ausgeschiedene werden nicht importiert, ihre
Teilnahmen stehen als „Ehemaliges Mitglied“ (erkannt über die Namen in „Ausg. Spieler“). In der Rollen-Matrix wird „NE“
wie „V“ als verboten importiert, mit `source = 'NE'`. Der Import ist bis zum Go-live beliebig oft wiederholbar: Stammdaten
und Mitglieder werden aktualisiert (IDs bleiben), Einsätze, Ausbildungen, Altstunden und Slotfreigaben ersetzt. Gibt es
Einsätze aus dem Portal, bricht er ab.

Organisation und Rechte (Phase 4): Der Import baut Organigramm, Dienstposten-Zuordnungen und Rechtevergabe aus
`Demo-Datenbestand*.json` neu auf. Sobald im Portal unter 06 Rechte oder 06.6 Organisation etwas geändert wurde, bricht
er ab, damit nichts überschrieben wird (`--force-org` erzwingt es). Die Aufnahme-Checkliste wird nur ergänzt, Urlaub nur
hinzugefügt. Hinweis: Die Demo-HTML aus dem Paket hat ein neueres Format, das der Phase-2-Leser nicht versteht; für
Stammdaten weiter die bisherige Demo-HTML verwenden.

Missionen (Phase 5): `--missions` übernimmt die Stammdaten für Missionen aus `Demo-Datenbestand*.json`. Wurden im
Portal schon Slotvorlagen, Begrenzungen oder der Katalog (06.1, 06.3) geändert, bricht er ab (`--force-missions`
erzwingt es). Der volle `pnpm data:import` macht diesen Schritt am Ende mit.

Modset (Phase 8): `--missions` und der volle Import übernehmen auch das Modset (`--modset` nur das Modset). Wurde es im
Portal schon gespeichert (05.1 „Modset bearbeiten“), bleibt es mit Hinweis unverändert; `--force-modset` überschreibt es.

Lexikon & Technik (05): TeamSpeak und Gameserver kommen aus `NUXT_PUBLIC_TEAMSPEAK_ADDRESS`,
Gameserver im Adminpanel › Verbindungen › Gameserver (`NUXT_PUBLIC_GAMESERVER_ADDRESS` nur noch als einmalige Übernahme) und `NUXT_PUBLIC_GAMESERVER_PASSWORD_CHANNEL` (Discord-Kanal mit dem Passwort).
Der Skilltree (05.2) bettet `NUXT_PUBLIC_SKILLTREE_URL` (Standard `https://lms.eudef.eu`) als iFrame ein.
Die Guides pflegt im Portal, wer „Modset & optionale Mods bearbeiten“ hat; den Changelog (07) pflegen Superuser.

Bedingte Freigaben: Der Mitglieder-Import macht aus den Spaltenformeln der Rollen-Matrix Regeln. Wurden die Regeln im
Portal (06.2 „Bedingte Freigaben“) geändert, behält er sie und meldet das; `--force-rules` überschreibt sie. Rollen
(06.2) zählen wie Slotvorlagen und Katalog als Portal-Änderung für `--missions`.

Stunden (Phase 6, Abnahme AA-31): Der Import rechnet die Stunden wie die Mitgliederliste. Abgebrochene Einsätze
(„Ausgefallen …“) mit Teilnehmern zählen wie in den Sheets, nur Spalten ohne Teilnehmer entfallen. Teilnahmen zählen im
Bereich laut Sheets (Slotbezeichnung), nicht laut Rollenkatalog. Die Weitergaben kommen aus dem Kopf von „Liste 2.0“
(V3 Faktor ZgFhrng., Z3 Faktor GrpFhrng., AT3 Faktor Kern-Infanterie; jeder andere Bereich gibt × 1 an KI). Wurden
Bereiche im Portal (06.2) geändert, behält er die Weitergaben; `--force-areas` überschreibt sie. „Extra“-Zellen
mit konstanter Formel (z. B. `=300+8+0.5`) werden ausgerechnet. Slot-Kennzeichen E/U der Wochenblätter werden zu
entschuldigtem bzw. unentschuldigtem Fehlen. Der Bericht enthält den Abschnitt „Stundenabgleich“: je Mitglied und
Bereich Gesamt- und Ausbildungszeit gegen „Liste 2.0“ (Toleranz 0,1 h). Bekannt und dort getrennt ausgewiesen: Die
KI-Formel der Mitgliederliste zählt die Extras von San, FzB, Präzi, KSupp, FSupp, LFz und AFz doppelt, das Portal nicht.

Zufallsverteilung zum Missionsbeginn: Der Server prüft jede Minute (Nitro-Task `missions:autoassign`), ob eine
veröffentlichte Mission begonnen hat, und verteilt einmalig alle „Ja“ ohne Slot. Dafür muss nur der Server laufen.

## Wichtig: Das Repository ist öffentlich

Echte Mitgliederdaten (Demo, Google-Sheets-Exporte, Importberichte, Dumps) kommen **nie** ins Repository. Der Import
liest sie aus `import-data/`, das Git ignoriert. Tests arbeiten nur mit erfundenen Daten.
