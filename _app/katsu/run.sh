#!/usr/bin/env bash
set -e
cd "$(dirname "$0")/_app/katsu"
chmod +x run.sh
pnpm install
pnpm dev
