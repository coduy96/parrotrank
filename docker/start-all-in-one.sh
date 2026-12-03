#!/bin/sh
set -e

echo "[parrotrank] Applying PostgreSQL migrations..."
node /app/packages/db/dist/migrate.js

echo "[parrotrank] Starting API (:4000), pg-boss Worker, and Web (:3000)..."
node /app/apps/api/dist/index.js &
API_PID=$!

node /app/apps/worker/dist/index.js &
WORKER_PID=$!

PORT=${WEB_PORT:-3000} HOSTNAME=0.0.0.0 node /app/apps/web/.next/standalone/apps/web/server.js &
WEB_PID=$!

trap 'echo "[parrotrank] Stopping services..."; kill $API_PID $WORKER_PID $WEB_PID 2>/dev/null; wait' INT TERM

wait -n $API_PID $WORKER_PID $WEB_PID
EXIT_CODE=$?
echo "[parrotrank] A process exited with code $EXIT_CODE, shutting down..."
kill $API_PID $WORKER_PID $WEB_PID 2>/dev/null || true
exit $EXIT_CODE
