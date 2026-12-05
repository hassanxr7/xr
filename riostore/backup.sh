#!/bin/sh
# Runs inside the "backup" container: one compressed database copy per day, the last 14 kept.
# Restore one with:  gunzip -c backups/rio-YYYYMMDD-HHMM.sql.gz | docker compose exec -T db psql -U rio rio
while true; do
  f="/backups/rio-$(date +%Y%m%d-%H%M).sql.gz"
  if pg_dump -h db -U rio rio | gzip > "$f.tmp"; then
    mv "$f.tmp" "$f"
    echo "backup written: $f"
  else
    echo "backup FAILED"
  fi
  # keep 14 days of copies
  find /backups -name 'rio-*.sql.gz' -mtime +14 -exec rm {} \;
  sleep 86400
done
