#!/usr/bin/env bash
# Rio Store: first-time install on an Ubuntu VPS with Docker.
#   ./install.sh                                         (asks for the domain and your email)
#   DOMAIN=riostore.net EMAIL=you@example.com ./install.sh
set -euo pipefail
cd "$(dirname "$0")"

say() { printf '\n\033[1;33m%s\033[0m\n' "$*"; }

command -v docker >/dev/null || { echo "Docker is not installed. Run: curl -fsSL https://get.docker.com | sh"; exit 1; }
docker compose version >/dev/null || { echo "The Docker Compose plugin is missing. Run: apt-get install -y docker-compose-plugin"; exit 1; }

if [ ! -f .env ]; then
  DOMAIN="${DOMAIN:-}"
  EMAIL="${EMAIL:-}"
  [ -n "$DOMAIN" ] || read -rp "Domain for the shop [riostore.net]: " DOMAIN
  DOMAIN="${DOMAIN:-riostore.net}"
  while [ -z "$EMAIL" ]; do read -rp "Your email (SSL certificate + first admin login): " EMAIL; done
  umask 077
  {
    echo "DOMAIN=$DOMAIN"
    echo "ACME_EMAIL=$EMAIL"
    echo "ADMIN_EMAIL=$EMAIL"
    echo "POSTGRES_PASSWORD=$(openssl rand -hex 24)"
    echo "RIO_SECRET_KEY=$(openssl rand -hex 32)"
    echo "API_WORKERS=3"
  } > .env
  umask 022
  say "Saved settings in .env (keep this file private)."
fi
set -a; . ./.env; set +a
mkdir -p backups

if ! docker compose ps --status running 2>/dev/null | grep -q caddy; then
  for p in 80 443; do
    if ss -ltnH "sport = :$p" 2>/dev/null | grep -q .; then
      echo "Port $p is already used by another program (Apache, Nginx, Traefik or a panel)."
      echo "See what it is with:  ss -ltnp 'sport = :$p'   then stop it and run ./install.sh again."
      exit 1
    fi
  done
fi

say "Building and starting Rio Store (the first build takes 3-6 minutes)..."
docker compose up -d --build

say "Waiting for the API..."
ready=no
for i in $(seq 1 60); do
  if docker compose exec -T api python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/api/health', timeout=3)" >/dev/null 2>&1; then
    ready=yes
    break
  fi
  sleep 3
done
[ "$ready" = yes ] || { echo "The API did not start. See the reason with:  docker compose logs api"; exit 1; }

if [ ! -f .installed ]; then
  say "Adding the demo catalogue (replace it with your own products from the dashboard)..."
  docker compose exec -T api python -m rio.cli seed-demo
  say "Your admin account:"
  docker compose exec -T api python -m rio.cli create-admin --email "$ADMIN_EMAIL" --name "Owner"
  touch .installed
fi

say "Rio Store is live:"
echo "  Shop:       https://$DOMAIN"
echo "  Dashboard:  https://$DOMAIN/admin"
echo "The SSL certificate is created on the first visit (allow up to a minute)."
