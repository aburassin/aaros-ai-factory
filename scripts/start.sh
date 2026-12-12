#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"

# Discover Node 24+ automatically across PATH, nvm, fnm, or Homebrew
find_node24() {
  if command -v node >/dev/null 2>&1; then
    local major
    major="$(node -p 'process.versions.node.split(".")[0]' 2>/dev/null || echo 0)"
    if [ "$major" -ge 24 ]; then
      command -v node
      return 0
    fi
  fi
  if [ -d "${NVM_DIR:-$HOME/.nvm}/versions/node" ]; then
    local candidate
    candidate="$(ls -d "${NVM_DIR:-$HOME/.nvm}/versions/node"/v2[4-9].*/bin/node "${NVM_DIR:-$HOME/.nvm}/versions/node"/v3*.*/bin/node 2>/dev/null | sort -V | tail -n 1 || true)"
    if [ -n "$candidate" ] && [ -x "$candidate" ]; then
      echo "$candidate"
      return 0
    fi
  fi
  return 1
}

NODE_BIN="$(find_node24 || true)"
if [ -z "$NODE_BIN" ]; then
  echo "Error: AAROS requires Node.js 24.0.0 or newer (for built-in node:sqlite)." >&2
  echo "Install Node 24+ via nvm (nvm install 24) or https://nodejs.org and retry." >&2
  exit 1
fi

# Keep local user CLIs (agy, codex, claude) discoverable across nvm & ~/.local/bin
EXTRA_PATHS="$(dirname "$NODE_BIN"):$HOME/.local/bin"
if [ -d "${NVM_DIR:-$HOME/.nvm}/versions/node" ]; then
  for d in "${NVM_DIR:-$HOME/.nvm}/versions/node"/*/bin; do
    [ -d "$d" ] && EXTRA_PATHS="$EXTRA_PATHS:$d"
  done
fi
export PATH="$EXTRA_PATHS:$PATH"

cd "$ROOT_DIR"
exec "$NODE_BIN" server/index.js "$@"
