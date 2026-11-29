#!/usr/bin/env bash
# Get the newest Rio Store code and restart. Database changes run by themselves.
set -euo pipefail
cd "$(dirname "$0")"
git pull --ff-only
docker compose up -d --build
# Redraw demo product pictures in the current style (your own photos are not touched).
docker compose exec -T api python -m rio.cli demo-art || true
echo "Rio Store updated."
