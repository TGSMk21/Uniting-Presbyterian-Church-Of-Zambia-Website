#!/bin/sh
set -eu

if [ -z "${LIVE_RELAY_TOKEN:-}" ]; then
  echo "Error: LIVE_RELAY_TOKEN must be set." >&2
  exit 1
fi

export INTERNAL_HOOK_SECRET="${INTERNAL_HOOK_SECRET:-$(openssl rand -hex 24)}"
export PORT="${PORT:-8080}"

mediamtx /app/mediamtx.yml &
MTX_PID=$!

trap 'kill "$MTX_PID" 2>/dev/null || true' EXIT INT TERM

exec node /app/server.mjs
