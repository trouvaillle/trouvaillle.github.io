#!/usr/bin/env bash
# Build the site into dist/.
#   ./build.sh            install (frozen), compile content, typecheck, build, verify
#   ./build.sh --no-install   skip pnpm install
set -euo pipefail

cd "$(dirname "$0")"

NODE_MIN_MAJOR=20
NODE_MIN_MINOR=19
NODE_VERSION="22.12.0"

node_ok() {
  command -v node >/dev/null 2>&1 || return 1
  local version major minor
  version="$(node -p 'process.versions.node')"
  major="${version%%.*}"
  minor="$(printf '%s' "$version" | cut -d. -f2)"
  [ "$major" -gt "$NODE_MIN_MAJOR" ] && return 0
  [ "$major" -eq "$NODE_MIN_MAJOR" ] && [ "$minor" -ge "$NODE_MIN_MINOR" ] && return 0
  return 1
}

if ! node_ok; then
  if [ -x .tools/bin/node ]; then
    export PATH="$PWD/.tools/bin:$PATH"
  elif [ "${BOOTSTRAP_NODE:-1}" != "0" ] && command -v curl >/dev/null 2>&1; then
    echo "[build] installing Node ${NODE_VERSION} into .tools/"
    mkdir -p .tools
    curl -fsSL "https://nodejs.org/dist/v${NODE_VERSION}/node-v${NODE_VERSION}-$(uname -s | tr '[:upper:]' '[:lower:]')-x64.tar.xz" \
      | tar -xJ --strip-components=1 -C .tools
    export PATH="$PWD/.tools/bin:$PATH"
  fi
fi

if ! node_ok; then
  echo "[build] Node >= ${NODE_MIN_MAJOR}.${NODE_MIN_MINOR} is required (found $(node -v 2>/dev/null || echo none))." >&2
  echo "[build] Install Node 22 or set BOOTSTRAP_NODE=1 to download it into .tools/." >&2
  exit 1
fi

if ! command -v pnpm >/dev/null 2>&1; then
  echo "[build] pnpm not found. Run: npm install -g pnpm@12.16.1" >&2
  exit 1
fi

if [ "${1:-}" != "--no-install" ]; then
  echo "[build] pnpm install"
  pnpm install --frozen-lockfile
fi

echo "[build] content"
pnpm content

echo "[build] typecheck"
pnpm typecheck

echo "[build] vite + ssg"
pnpm build:site

echo "[build] verify"
pnpm verify

echo "[build] done → dist/"
