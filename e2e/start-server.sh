#!/usr/bin/env bash
# Serves the built frontend with the real API and a fictional school.
# Usage: bun run build && bun run e2e
# Mail goes to e2e/mailbox.ts, only open during its test.
# Needs PostgreSQL 18 on DB_HOST:DB_PORT. Its database "gadia_e2e" is emptied.
set -euo pipefail

cd "$(dirname "$0")/.."
root=$PWD
revision=$(node -p "require('./package.json').apiRevision")
api=$root/.e2e/api

if [ "$(git -C "$api" rev-parse HEAD 2>/dev/null)" != "$revision" ] || [ ! -d "$api/node_modules" ]; then
  rm -rf "$api"
  git clone --quiet https://github.com/GadiaApp/gadia-api.git "$api"
  git -C "$api" checkout --quiet "$revision"
  (cd "$api" && bun install --frozen-lockfile)
fi

cat >"$api/.env" <<ENV
TZ=UTC
NODE_ENV=development
HOST=127.0.0.1
PORT=3399
LOG_LEVEL=warn
APP_URL=http://127.0.0.1:3399
APP_KEY=$(openssl rand -base64 32)
MFA_KEY_BASE64=$(openssl rand -base64 32)
DB_HOST=${DB_HOST:-127.0.0.1}
DB_PORT=${DB_PORT:-5432}
DB_USER=${DB_USER:-gadia}
DB_PASSWORD=${DB_PASSWORD:-}
DB_DATABASE=gadia_e2e
LIMITER_STORE=database
RATE_GLOBAL_POINTS=100000
RATE_GLOBAL_DURATION=60
STORAGE_DISK=local
STORAGE_PATH=tmp/storage
SMTP_HOST=127.0.0.1
SMTP_PORT=3398
SMTP_SECURITY=none
MAIL_FROM=gadia@lycee.example
ENV

rm -rf "$api/public"
cp -R dist/gadia/browser "$api/public"
cd "$api"
unset DB_HOST DB_PORT DB_USER DB_PASSWORD DB_DATABASE
node ace migration:fresh
node ace demo:school | tee "$root/.e2e/accounts.txt"
node ace worker &
exec node ace serve
