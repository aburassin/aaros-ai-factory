#!/usr/bin/env bash
set -euo pipefail

# Install AAROS AI Factory as a local skill for Antigravity, Claude Code, and/or Codex.
# Usage: ./scripts/install-skill.sh [antigravity|claude|codex|all]

TARGET="${1:-all}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
SKILL_NAME="aaros-ai-factory"

link_skill() {
  local base_dir="$1"
  local label="$2"
  mkdir -p "$base_dir"
  local dest="$base_dir/$SKILL_NAME"
  if [ -L "$dest" ] || [ -e "$dest" ]; then
    rm -rf "$dest"
  fi
  ln -s "$ROOT_DIR" "$dest"
  echo "✓ Installed $SKILL_NAME for $label -> $dest"
}

case "$TARGET" in
  antigravity) link_skill "$HOME/.gemini/config/skills" "Antigravity" ;;
  claude)      link_skill "$HOME/.claude/skills" "Claude Code" ;;
  codex)       link_skill "$HOME/.codex/skills" "Codex" ;;
  all)
    link_skill "$HOME/.gemini/config/skills" "Antigravity"
    link_skill "$HOME/.claude/skills" "Claude Code"
    link_skill "$HOME/.codex/skills" "Codex"
    ;;
  *)
    echo "Usage: $0 [antigravity|claude|codex|all]" >&2
    exit 1
    ;;
esac

echo ""
echo "Next steps:"
echo "  1. Start AAROS locally:  $ROOT_DIR/scripts/start.sh"
echo "  2. Open in browser:      http://127.0.0.1:4173"
echo "  3. Optional demo data:   npm run seed"
