#!/usr/bin/env bash
#
# Back up the app database (pg_dump from the Postgres container) to ./backups/.
# Schedule via cron, e.g. nightly at 03:00:
#   0 3 * * * cd /srv/tournament-scheduler && ./deploy/backup.sh >> backups/backup.log 2>&1
#
# Restore a dump:
#   gunzip -c backups/tournament-scheduler-YYYYmmdd-HHMMSS.sql.gz \
#     | docker compose -f docker-compose.prod.yml exec -T db psql -U tournament_scheduler tournament_scheduler
#
set -euo pipefail
cd "$(dirname "$0")/.."

set -a
[ -f .env ] && . ./.env
set +a

mkdir -p backups
STAMP=$(date +%Y%m%d-%H%M%S)
OUT="backups/tournament-scheduler-${STAMP}.sql.gz"

docker compose -f docker-compose.prod.yml exec -T db \
  pg_dump -U "${POSTGRES_USER:-tournament_scheduler}" "${POSTGRES_DB:-tournament_scheduler}" \
  | gzip > "$OUT"

echo "Backup written: $OUT"

# Keep 30 days of backups.
find backups -name "tournament-scheduler-*.sql.gz" -mtime +30 -delete 2>/dev/null || true
