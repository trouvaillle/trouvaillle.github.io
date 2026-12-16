#!/usr/bin/env bash
# Start Neon Sudoku locally. Default port: 40001.
# App URL: http://localhost:40001/app/sudoku/
set -euo pipefail

cd "$(dirname "$0")"

PORT="${PORT:-40001}"

if [ ! -d node_modules ]; then
  echo "[run] installing dependencies"
  npm ci --no-audit --no-fund
fi

exec npm run dev -- --host 0.0.0.0 --port "$PORT" --strictPort
