# EUDEF Web

Website und Einsatz-Portal der **European Defence Force** (Arma 3 MilSim). Neubau der Portal-Demo vom
04.12.2026 mit voller Funktionsparität (siehe [docs/paritaet.md](docs/paritaet.md)).

## Stack

| Bereich | Wahl |
|---|---|
| Laufzeit | Node.js 26 (LTS), pnpm 12 |
| Website | Nuxt 4.7, Vue 3, Nuxt UI 4, Tailwind CSS 4 |
| Sprache | TypeScript 6, `strict` |
| Datenbank | MySQL 8.4 LTS, Drizzle ORM 0.45, Migrationen mit drizzle-kit |
| Tests | Vitest (Regeln, Schema gegen MySQL), Playwright (Browser) |
| Betrieb | Docker Compose, lokal und auf dem Root-Server |

## Aufbau

```
apps/web            Nuxt-App: Landingpage (SSR) und Portal (/portal, im Browser gerendert)
packages/db         Drizzle-Schema (100 Tabellen), Migrationen, Datenbank-Client
packages/domain     Fachregeln ohne Datenbank: Rechte, Zeiten; später Slotregeln, Stunden, Sanktionen
packages/ui-tokens  Design-Tokens „EUDEF Tactical UI“ → Tailwind-Theme (erzeugt, nicht von Hand ändern)
tools/import        Datenimport aus Demo und Google-Sheets-Exporten (Phase 2)
docs/paritaet.md    Abnahmeliste: jede Funktion der Demo
```

Regeln für den Code:

- **Fachregeln gehören in `packages/domain`**, nicht in Vue-Komponenten. Reine Funktionen mit Vitest-Tests.
- **Der Server entscheidet, der Browser zeigt an.** Jede Aktion geht über eine API-Route, die Rechte prüft und mit Zod validiert.
- **Zeitpunkte in UTC**, Anzeige in Europe/Berlin (`@eudef/domain` → `time.ts`). Kalendertage als `YYYY-MM-DD`.
- **Farben und Schriften nur über Tokens** (`bg-surface-200`, `text-ink-muted`, `type-heading-m` …), nie als Hex-Wert.
- Pakete werden als TypeScript-Quelltext genutzt (kein Build-Schritt); relative Importe mit `.ts`-Endung, damit Node 26 sie direkt ausführen kann.

## Lokal starten

Voraussetzungen: Node 26, pnpm 12 (`npm i -g pnpm@12`), Docker.

```bash
cp .env.example .env
pnpm install
pnpm db:up          # MySQL 8.4 in Docker
pnpm db:migrate     # Schema einspielen
pnpm dev            # http://localhost:3000, Portal unter /portal
```

## Befehle

| Befehl | Zweck |
|---|---|
| `pnpm lint` / `pnpm lint:fix` | ESLint (Nuxt-Konfiguration, Stil inklusive) |
| `pnpm typecheck` | TypeScript in allen Paketen, `nuxt typecheck` für die App |
| `pnpm test` | Vitest; die Schema-Tests laufen nur mit `DATABASE_URL` |
| `pnpm build` && `pnpm test:e2e` | Playwright gegen den gebauten Server |
| `pnpm tokens` | `theme.css` aus `tokens.json` neu erzeugen |
| `pnpm db:generate` | Nach Schema-Änderung eine Migration erzeugen und committen |
| `pnpm db:migrate` | Migrationen einspielen |
| `pnpm db:studio` | Drizzle Studio |
| `pnpm data:import --dry-run` | Probelauf des Datenimports, schreibt nur den Bericht nach `import-data/` |
| `pnpm data:import` | Datenimport in die Datenbank (nur wenn der Probelauf sauber ist) |

**Schema ändern:** `packages/db/src/schema/*.ts` anpassen → `pnpm db:generate` → Migration prüfen und committen. Die CI bricht ab,
wenn Schema und Migrationen nicht zusammenpassen.

## CI

GitHub Actions (`.github/workflows/ci.yml`) bei jedem Pull Request: Tokens aktuell, Lint, Typprüfung, Migration gegen
MySQL 8.4, Abgleich Schema ↔ Migrationen, Unit- und Schema-Tests, Build, Playwright (Desktop und Handy) und ein
Probe-Build des Docker-Images.

## Betrieb

`docker compose --profile app up -d --build` startet MySQL und die Website. Der Container spielt beim Start die
Migrationen ein und lauscht auf Port 3000 (nur `127.0.0.1`, davor gehört ein Reverse Proxy mit TLS, z. B. Caddy).
`/api/health` meldet Website und Datenbank.

## Datenimport

Der Import liest aus dem Ordner `import-data/` (von Git ignoriert):

| Datei | Inhalt |
|---|---|
| `Mitgliederliste*.xlsx` | Export der **Original**-Mitgliederliste (nicht die „Kopie von …“) |
| `*.html` | Die Demo; daraus kommen Bereiche, Laufbahnen, Ränge, Rollenkatalog und OEs (Demo gewinnt bei Stammdaten) |
| `aliases.json` | Von Hand gepflegt: Schreibweisen → Callsign, Ausgeschiedene, Testeinträge, Rollennamen (Vorlage: `tools/import/aliases.example.json`) |

Ablauf: `pnpm data:import --dry-run` erzeugt `import-data/importbericht-….md` mit Umfang, unbekannten Namen und Hinweisen.
Unbekannte Namen in `aliases.json` eintragen, bis der Bericht „Sauber“ meldet; dann `pnpm data:import`.

Regeln: Gelesen werden nur Eingaben, Formelergebnisse höchstens als Prüfwert. Ausgeschiedene werden nicht importiert, ihre
Teilnahmen stehen als „Ehemaliges Mitglied“ (erkannt über die Namen in „Ausg. Spieler“). In der Rollen-Matrix wird „NE“
wie „V“ als verboten importiert, mit `source = 'NE'`. Der Import ist bis zum Go-live beliebig oft wiederholbar: Stammdaten
und Mitglieder werden aktualisiert (IDs bleiben), Einsätze, Ausbildungen, Altstunden und Slotfreigaben ersetzt. Gibt es
Einsätze aus dem Portal, bricht er ab.

## Wichtig: Das Repository ist öffentlich

Echte Mitgliederdaten (Demo, Google-Sheets-Exporte, Importberichte, Dumps) kommen **nie** ins Repository. Der Import
liest sie aus `import-data/`, das Git ignoriert. Tests arbeiten nur mit erfundenen Daten.
