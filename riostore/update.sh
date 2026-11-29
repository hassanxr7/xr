#!/usr/bin/env bash
# Get the newest Rio Store code and restart. Database changes run by themselves.
set -euo pipefail
cd "$(dirname "$0")"
git pull --ff-only
docker compose up -d --build
echo "Rio Store updated."
