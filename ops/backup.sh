#!/usr/bin/env bash
# Datenbank-Backup für das netcup Webhosting (Cronjob im WCP, z. B. täglich 04:00):
#   bash /<pfad>/app/ops/backup.sh
#
# Liest die .env eine Ebene über dem Anwendungsstamm (NUXT_DATABASE_URL, BACKUP_DIR, BACKUP_KEEP_DAYS).
# Erzeugt eudef-<Zeitstempel>.sql.gz (konsistent per --single-transaction), löscht Backups älter als BACKUP_KEEP_DAYS.
# Braucht mysqldump oder mariadb-dump in der SSH-Umgebung. Fehlt beides: Sicherung im WCP (docs/betrieb-netcup.md).
# Achtung DSGVO: Backups enthalten personenbezogene Daten. Gelöschte Mitglieder verschwinden erst, wenn das letzte
# Backup mit ihnen abgelaufen ist (Frist in der Datenschutzerklärung beachten).
set -euo pipefail
APP="$(cd "$(dirname "$0")/.." && pwd)"
BASE="$(dirname "$APP")"

if [[ -f "$BASE/.env" ]]; then
  set -a; source "$BASE/.env"; set +a
fi

URL="${NUXT_DATABASE_URL:?NUXT_DATABASE_URL fehlt in $BASE/.env}"
# mysql://user:passwort@host:port/datenbank?optionen
rest="${URL#*://}"
creds="${rest%%@*}"
hostpart="${rest#*@}"
DB_USER="${creds%%:*}"
DB_PASS="${creds#*:}"
hostport="${hostpart%%/*}"
DB_NAME="${hostpart#*/}"; DB_NAME="${DB_NAME%%\?*}"
DB_HOST="${hostport%%:*}"
DB_PORT=3306; [[ "$hostport" == *:* ]] && DB_PORT="${hostport##*:}"
# Prozent-Kodierung im Passwort auflösen (z. B. %40 für @)
DB_PASS="$(printf '%b' "${DB_PASS//%/\\x}")"

DIR="${BACKUP_DIR:-$BASE/backups}"
KEEP="${BACKUP_KEEP_DAYS:-14}"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
FILE="$DIR/eudef-$STAMP.sql.gz"
DUMP="$(command -v mariadb-dump || command -v mysqldump || true)"
[[ -n "$DUMP" ]] || { echo "$(date -Is) Weder mariadb-dump noch mysqldump gefunden" >&2; exit 1; }

mkdir -p "$DIR"
chmod 700 "$DIR"
umask 077

# Passwort per Umgebung, nicht in der Prozessliste
MYSQL_PWD="$DB_PASS" "$DUMP" -h "$DB_HOST" -P "$DB_PORT" -u "$DB_USER" \
  --single-transaction --routines --triggers --no-tablespaces "$DB_NAME" \
  | gzip -9 > "$FILE.part"

# Ein abgebrochener Dump endet ohne diese Zeile
if ! gzip -dc "$FILE.part" | tail -n 1 | grep -q 'Dump completed'; then
  echo "$(date -Is) Backup unvollständig, verworfen: $FILE" >&2
  rm -f "$FILE.part"
  exit 1
fi
mv "$FILE.part" "$FILE"
find "$DIR" -name 'eudef-*.sql.gz' -mtime +"$KEEP" -delete
echo "$(date -Is) Backup $FILE ($(du -h "$FILE" | cut -f1))"
