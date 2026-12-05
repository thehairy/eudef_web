#!/usr/bin/env bash
# Datenbank-Backup für den Root-Server (Cron, z. B. täglich 04:00):
#   0 4 * * * cd /srv/eudef/eudef_web && ops/backup.sh >> /var/log/eudef-backup.log 2>&1
#
# Liest .env im Repo-Verzeichnis (MYSQL_*, BACKUP_DIR, BACKUP_KEEP_DAYS, BACKUP_RCLONE_REMOTE).
# Erzeugt eudef-<Zeitstempel>.sql.gz (konsistent per --single-transaction), löscht lokale Backups
# älter als BACKUP_KEEP_DAYS und kopiert optional per rclone außer Haus.
# Achtung DSGVO: Backups enthalten personenbezogene Daten. Gelöschte Mitglieder verschwinden erst,
# wenn das letzte Backup mit ihnen abgelaufen ist (Frist in der Datenschutzerklärung beachten).
set -euo pipefail
cd "$(dirname "$0")/.."

if [[ -f .env ]]; then
  set -a; source .env; set +a
fi

DB="${MYSQL_DATABASE:-eudef}"
DIR="${BACKUP_DIR:-/srv/eudef/backups}"
KEEP="${BACKUP_KEEP_DAYS:-14}"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
FILE="$DIR/eudef-$STAMP.sql.gz"

mkdir -p "$DIR"
chmod 700 "$DIR"
umask 077

# Root-Passwort nur im Container, nicht in der Prozessliste des Hosts
docker compose exec -T mysql sh -c 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" exec mysqldump -uroot \
  --single-transaction --routines --triggers --no-tablespaces --set-gtid-purged=OFF "$0"' "$DB" \
  | gzip -9 > "$FILE.part"

# Ein abgebrochener Dump endet ohne diese Zeile
if ! gzip -dc "$FILE.part" | tail -n 1 | grep -q 'Dump completed'; then
  echo "$(date -Is) Backup unvollständig, verworfen: $FILE" >&2
  rm -f "$FILE.part"
  exit 1
fi
mv "$FILE.part" "$FILE"
echo "$(date -Is) Backup $FILE ($(du -h "$FILE" | cut -f1))"

find "$DIR" -name 'eudef-*.sql.gz' -mtime +"$KEEP" -print -delete

if [[ -n "${BACKUP_RCLONE_REMOTE:-}" ]]; then
  # Außer Haus mit derselben Aufbewahrung; vorher `rclone config` (verschlüsseltes Ziel empfohlen: crypt)
  rclone copy "$FILE" "$BACKUP_RCLONE_REMOTE"
  rclone delete --min-age "${KEEP}d" "$BACKUP_RCLONE_REMOTE"
  echo "$(date -Is) Kopie nach $BACKUP_RCLONE_REMOTE"
fi
