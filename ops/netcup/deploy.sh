#!/usr/bin/env bash
# Spielt das Paket aus dist/netcup/app (pnpm netcup:bundle) per SSH auf das netcup Webhosting.
# Läuft unter Linux, macOS, Git Bash unter Windows und in GitHub Actions (.github/workflows/deploy-netcup.yml).
#
#   NETCUP_SSH=<benutzer>@<host> NETCUP_BASE=/<pfad>/eudef ops/netcup/deploy.sh
#
# NETCUP_BASE ist der Ordner über dem Anwendungsstamm: dort liegen .env, app/ (Plesk-Anwendungsstamm) und backups/.
# Ablauf: hochladen nach app.new, alten Stand nach app.old, app.new nach app, Passenger-Neustart.
# Die Migrationen spielt app.cjs beim Start ein. Zurück zum alten Stand: ops/netcup/deploy.sh --rollback
# Optional: NETCUP_SSH_PORT (Standard 22), NETCUP_SITE_URL (prüft danach /api/health).
set -euo pipefail
SSH_TARGET="${NETCUP_SSH:?NETCUP_SSH=<benutzer>@<host> fehlt}"
BASE="${NETCUP_BASE:?NETCUP_BASE=<Ordner über dem Anwendungsstamm> fehlt}"
PORT="${NETCUP_SSH_PORT:-22}"
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
PKG="$ROOT/dist/netcup/app"
ssh_run() { ssh -p "$PORT" -o BatchMode=yes "$SSH_TARGET" "$@"; }

if [[ "${1:-}" == "--rollback" ]]; then
  ssh_run "set -e; cd '$BASE'; test -d app.old || { echo 'Kein app.old vorhanden' >&2; exit 1; }
    rm -rf app.broken; mv app app.broken; mv app.old app; mkdir -p app/tmp; touch app/tmp/restart.txt; cat app/VERSION"
  echo "Zurückgesetzt. Achtung: Migrationen des neueren Stands bleiben in der Datenbank (vorher Backup einspielen, docs/betrieb-netcup.md)."
  exit 0
fi

[[ -f "$PKG/app.cjs" ]] || { echo "Kein Paket in $PKG – zuerst pnpm netcup:bundle" >&2; exit 1; }
echo "Lade $(cat "$PKG/VERSION") nach $SSH_TARGET:$BASE"
tar -C "$PKG" -czf - . | ssh_run "set -e; cd '$BASE'; test -f .env || { echo \"$BASE/.env fehlt\" >&2; exit 1; }
  rm -rf app.new; mkdir app.new; tar -xzf - -C app.new"
ssh_run "set -e; cd '$BASE'; rm -rf app.old; if [ -d app ]; then mv app app.old; fi; mv app.new app
  mkdir -p app/tmp; touch app/tmp/restart.txt; echo Aktiv: \$(cat app/VERSION)"

if [[ -n "${NETCUP_SITE_URL:-}" ]]; then
  # Der erste Aufruf startet die Anwendung (und die Migrationen), das kann dauern
  for i in 1 2 3 4 5 6; do
    if curl -fsS --max-time 60 "${NETCUP_SITE_URL%/}/api/health"; then echo; echo "Website läuft."; exit 0; fi
    sleep 10
  done
  echo "Health-Check fehlgeschlagen. Log in Plesk prüfen, ggf. ops/netcup/deploy.sh --rollback" >&2
  exit 1
fi
