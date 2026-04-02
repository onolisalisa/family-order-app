#!/usr/bin/env bash
# install.sh — Install Engineering Pulse telemetry wrapper for GitHub Copilot CLI.
#
# Auth: uses your existing GitHub CLI login (gh auth token).
# No API key needed — if you're a member of the org, you're in.
#
# Requirements: curl, gh (logged in + copilot extension)

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PULSE_DIR="$HOME/.pulse"

echo "╔══════════════════════════════════════════════════╗"
echo "║  Engineering Pulse — Copilot CLI 遥测插件安装    ║"
echo "╚══════════════════════════════════════════════════╝"
echo ""

# ── Pre-flight checks ──────────────────────────────────────────────
for cmd in curl gh; do
  if ! command -v "$cmd" >/dev/null 2>&1; then
    echo "Error: $cmd is required." >&2
    exit 1
  fi
done

GH_LOGIN=$(gh api user --jq .login 2>/dev/null) || true
if [[ -z "$GH_LOGIN" ]]; then
  echo "Error: Not logged into GitHub CLI. Run 'gh auth login' first." >&2
  exit 1
fi
echo "GitHub login: $GH_LOGIN"

if ! gh extension list 2>/dev/null | grep -q copilot; then
  echo "Warning: gh copilot extension not found."
  echo "  Install: gh extension install github/gh-copilot"
  echo ""
fi

# ── Config ─────────────────────────────────────────────────────────
mkdir -p "$PULSE_DIR"

if [[ -f "$PULSE_DIR/config" ]]; then
  echo "Using existing config at $PULSE_DIR/config"
else
  read -rp "Pulse API URL [https://pulse.onewo.com]: " PULSE_API_URL
  PULSE_API_URL="${PULSE_API_URL:-https://pulse.onewo.com}"
  cat > "$PULSE_DIR/config" << EOF
PULSE_API_URL=$PULSE_API_URL
EOF
  chmod 600 "$PULSE_DIR/config"
fi

# ── Install files ──────────────────────────────────────────────────
cp "$SCRIPT_DIR/pulse-wrapper.sh" "$PULSE_DIR/copilot-cli-wrapper.sh"
chmod +x "$PULSE_DIR/copilot-cli-wrapper.sh"

cp "$SCRIPT_DIR/../pulse-sync.sh" "$PULSE_DIR/pulse-sync.sh"
chmod +x "$PULSE_DIR/pulse-sync.sh"

SYMLINK_DIR="$HOME/.local/bin"
mkdir -p "$SYMLINK_DIR"
ln -sf "$PULSE_DIR/copilot-cli-wrapper.sh" "$SYMLINK_DIR/pulse-ghcs"
ln -sf "$PULSE_DIR/pulse-sync.sh" "$SYMLINK_DIR/pulse-sync"

touch "$PULSE_DIR/buffer.jsonl"

echo ""
echo "Done! Installed as $GH_LOGIN."
echo ""
echo "  pulse-ghcs suggest \"...\"   # 替代 ghcs"
echo "  pulse-ghcs explain \"...\"   # 替代 ghce"
echo "  pulse-sync                  # 提交数据到 Pulse"
echo ""
echo "推荐: 设置 alias"
echo "  echo 'alias ghcs=\"pulse-ghcs suggest\"' >> ~/.bashrc"
echo "  echo 'alias ghce=\"pulse-ghcs explain\"' >> ~/.bashrc"
