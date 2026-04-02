#!/usr/bin/env bash
# install.sh — Install Engineering Pulse telemetry hook for Claude Code CLI.
#
# Auth: uses your existing GitHub CLI login (gh auth token).
# No API key needed — if you're a member of the org, you're in.
#
# Requirements: jq, curl, gh (logged in), Claude Code CLI

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PULSE_DIR="$HOME/.pulse"
CLAUDE_SETTINGS="$HOME/.claude/settings.json"

echo "╔══════════════════════════════════════════════════╗"
echo "║  Engineering Pulse — Claude Code 遥测插件安装    ║"
echo "╚══════════════════════════════════════════════════╝"
echo ""

# ── Pre-flight checks ──────────────────────────────────────────────
for cmd in jq curl gh; do
  if ! command -v "$cmd" >/dev/null 2>&1; then
    echo "Error: $cmd is required. Please install it first." >&2
    exit 1
  fi
done

if [[ ! -d "$HOME/.claude" ]]; then
  echo "Error: ~/.claude not found. Is Claude Code CLI installed?" >&2
  exit 1
fi

# Verify GitHub login
GH_LOGIN=$(gh api user --jq .login 2>/dev/null) || true
if [[ -z "$GH_LOGIN" ]]; then
  echo "Error: Not logged into GitHub CLI. Run 'gh auth login' first." >&2
  exit 1
fi
echo "GitHub login: $GH_LOGIN"
echo ""

# ── Config (only API URL needed) ──────────────────────────────────
read -rp "Pulse API URL [https://pulse.onewo.com]: " PULSE_API_URL
PULSE_API_URL="${PULSE_API_URL:-https://pulse.onewo.com}"

# ── Install files ──────────────────────────────────────────────────
mkdir -p "$PULSE_DIR"

# Save minimal config
cat > "$PULSE_DIR/config" << EOF
PULSE_API_URL=$PULSE_API_URL
EOF
chmod 600 "$PULSE_DIR/config"

# Install hook script
cp "$SCRIPT_DIR/pulse-hook.sh" "$PULSE_DIR/claude-code-hook.sh"
chmod +x "$PULSE_DIR/claude-code-hook.sh"

# Install sync script + scanner
cp "$SCRIPT_DIR/../pulse-sync.sh" "$PULSE_DIR/pulse-sync.sh"
chmod +x "$PULSE_DIR/pulse-sync.sh"
cp "$SCRIPT_DIR/pulse-scan.py" "$PULSE_DIR/pulse-scan.py"
chmod +x "$PULSE_DIR/pulse-scan.py"

# Create symlinks
SYMLINK_DIR="$HOME/.local/bin"
mkdir -p "$SYMLINK_DIR"
ln -sf "$PULSE_DIR/pulse-sync.sh" "$SYMLINK_DIR/pulse-sync"
ln -sf "$PULSE_DIR/pulse-scan.py" "$SYMLINK_DIR/pulse-scan"

# Create empty buffer
touch "$PULSE_DIR/buffer.jsonl"

# ── Register hook in Claude Code settings ──────────────────────────
HOOK_CMD="$PULSE_DIR/claude-code-hook.sh"

if [[ -f "$CLAUDE_SETTINGS" ]]; then
  EXISTING=$(cat "$CLAUDE_SETTINGS")
else
  EXISTING='{}'
fi

# Add Stop hook (preserving any existing hooks)
UPDATED=$(echo "$EXISTING" | jq --arg cmd "$HOOK_CMD" '
  .hooks //= {} |
  .hooks.Stop //= [] |
  if (.hooks.Stop | map(select(.command == $cmd)) | length) == 0
  then .hooks.Stop += [{"type": "command", "command": $cmd}]
  else .
  end
')

echo "$UPDATED" | jq . > "$CLAUDE_SETTINGS"

echo ""
echo "Done! Hook installed for $GH_LOGIN."
echo ""

# ── First-time sync: scan all history and submit ──────────────────
echo "Syncing historical session data..."
python3 "$PULSE_DIR/pulse-scan.py" --full --submit 2>&1 || {
  echo ""
  echo "Note: Auto-sync failed (server unreachable?). Run later:"
  echo "  pulse-scan --full --submit"
}

echo ""
echo "Commands:"
echo "  pulse-scan              # 查看使用统计"
echo "  pulse-scan --submit     # 提交新数据到 Pulse"
echo "  pulse-sync              # 提交 Hook 缓冲数据"
echo ""
echo "Auto-sync (optional):"
echo "  (crontab -l 2>/dev/null; echo \"0 * * * * $PULSE_DIR/pulse-sync.sh\") | crontab -"
