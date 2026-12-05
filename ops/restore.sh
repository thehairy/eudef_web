#!/usr/bin/env bash
# Spielt ein Backup aus ops/backup.sh ein.
#   ops/restore.sh <datei.sql.gz>                 → in die Produktionsdatenbank (fragt nach)
#   ops/restore.sh <datei.sql.gz> eudef_restore   → in eine Probe-Datenbank (Wiederherstellungsprobe, GL-04)
# Die Probe-Datenbank wird neu angelegt; danach z. B. Tabellen zählen und wieder löschen (siehe docs/betrieb.md).
set -euo pipefail
cd "$(dirname "$0")/.."

FILE="${1:?Backup-Datei angeben}"
if [[ -f .env ]]; then
  set -a; source .env; set +a
fi
TARGET="${2:-${MYSQL_DATABASE:-eudef}}"

[[ -f "$FILE" ]] || { echo "Datei fehlt: $FILE" >&2; exit 1; }
gzip -t "$FILE"

if [[ "$TARGET" == "${MYSQL_DATABASE:-eudef}" ]]; then
  read -r -p "Produktionsdatenbank '$TARGET' mit $FILE überschreiben? Website vorher stoppen (docker compose stop web). [ja/NEIN] " answer
  [[ "$answer" == "ja" ]] || { echo "Abgebrochen."; exit 1; }
fi

docker compose exec -T mysql sh -c 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" exec mysql -uroot -e "DROP DATABASE IF EXISTS \`$0\`; CREATE DATABASE \`$0\` CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci"' "$TARGET"
gzip -dc "$FILE" | docker compose exec -T mysql sh -c 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" exec mysql -uroot "$0"' "$TARGET"

docker compose exec -T mysql sh -c 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" exec mysql -uroot -N -e "SELECT COUNT(*) AS tabellen FROM information_schema.tables WHERE table_schema = \"$0\"; SELECT COUNT(*) AS mitglieder FROM \`$0\`.member"' "$TARGET" \
  | { read -r tables; read -r members; echo "Eingespielt in '$TARGET': $tables Tabellen, $members Mitglieder"; }
