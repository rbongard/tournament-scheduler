#!/bin/sh
set -e

# Apply any pending database migrations before starting the server. Safe to run
# on every boot — `migrate deploy` only applies migrations not yet recorded.
echo "[entrypoint] running prisma migrate deploy…"
prisma migrate deploy --schema=./prisma/schema.prisma

echo "[entrypoint] starting server…"
exec "$@"
