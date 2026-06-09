#!/usr/bin/env bash
#
# Deploy / update the Pickleball (or Tennis) Scheduler.
#
# Runs the app + Postgres via docker-compose.prod.yml. Database migrations run
# automatically when the app container boots (docker-entrypoint.sh → prisma
# migrate deploy), so this just rebuilds and restarts.
#
#   ./deploy/deploy.sh            # app + db only (reverse-proxy with host nginx)
#   NGINX=1 ./deploy/deploy.sh    # also run nginx inside Docker (TLS + proxy)
#
set -euo pipefail
cd "$(dirname "$0")/.."

# First run: create .env from the template and auto-generate the secrets.
if [ ! -f .env ]; then
  echo "==> No .env found — bootstrapping from .env.example"
  cp .env.example .env
  secret=$(openssl rand -base64 33)
  dbpass=$(openssl rand -base64 24 | tr -d '/+=' | cut -c1-32)
  # Portable in-place edit (GNU + BSD/macOS sed).
  sed -i.bak "s|^AUTH_SECRET=.*|AUTH_SECRET=\"$secret\"|" .env
  sed -i.bak "s|^POSTGRES_PASSWORD=.*|POSTGRES_PASSWORD=\"$dbpass\"|" .env
  rm -f .env.bak
  echo "==> Generated AUTH_SECRET and a strong POSTGRES_PASSWORD."
  echo "==> Now edit .env and set AUTH_URL, RESEND_API_KEY, and EMAIL_FROM"
  echo "    (and POSTGRES_USER/POSTGRES_DB if you want non-defaults), then re-run."
  exit 1
fi

# Guard against deploying with required values still unset.
missing=""
grep -Eq '^AUTH_URL="https?://[^"]+' .env || missing="$missing AUTH_URL"
grep -Eq '^EMAIL_FROM="[^"]+' .env || missing="$missing EMAIL_FROM"
grep -Eq '^EMAIL_FROM="[^"]*resend\.dev' .env && missing="$missing EMAIL_FROM(must-not-be-resend.dev)"
if [ -n "$missing" ]; then
  echo "ERROR: .env still needs:$missing — edit it and re-run." >&2
  exit 1
fi

COMPOSE=(docker compose -f docker-compose.prod.yml)
if [ "${NGINX:-0}" = "1" ]; then
  COMPOSE+=(-f docker-compose.nginx.yml)
fi

echo "==> Pulling latest code"
git pull --ff-only

echo "==> Building and starting containers"
"${COMPOSE[@]}" up -d --build

echo "==> Waiting for the app to become healthy"
ok=0
for _ in $(seq 1 40); do
  status=$(docker inspect --format '{{.State.Health.Status}}' "$(docker compose -f docker-compose.prod.yml ps -q app)" 2>/dev/null || echo "starting")
  if [ "$status" = "healthy" ]; then ok=1; break; fi
  sleep 3
done

"${COMPOSE[@]}" ps
if [ "$ok" = "1" ]; then
  echo "==> Deployed and healthy ✅"
else
  echo "==> App did not report healthy in time. Check logs:" >&2
  echo "    docker compose -f docker-compose.prod.yml logs -f app" >&2
  exit 1
fi
