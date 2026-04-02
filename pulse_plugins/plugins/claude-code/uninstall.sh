#!/usr/bin/env bash
# uninstall.sh — Remove Engineering Pulse telemetry hook from Claude Code.

set -euo pipefail

PULSE_DIR="$HOME/.pulse"
CLAUDE_SETTINGS="$HOME/.claude/settings.json"
HOOK_CMD="$PULSE_DIR/claude-code-hook.sh"

echo "Removing Claude Code telemetry hook..."

# Remove hook from Claude Code settings
if [[ -f "$CLAUDE_SETTINGS" ]] && command -v jq >/dev/null 2>&1; then
  UPDATED=$(jq --arg cmd "$HOOK_CMD" '
    if .hooks?.Stop then
      .hooks.Stop = [.hooks.Stop[] | select(.command != $cmd)] |
      if (.hooks.Stop | length) == 0 then del(.hooks.Stop) else . end |
      if (.hooks | keys | length) == 0 then del(.hooks) else . end
    else . end
  ' "$CLAUDE_SETTINGS")
  echo "$UPDATED" | jq . > "$CLAUDE_SETTINGS"
  echo "  Removed hook from $CLAUDE_SETTINGS"
fi

# Remove installed files
rm -f "$PULSE_DIR/claude-code-hook.sh"
rm -f "$PULSE_DIR/.claude-code-session"
rm -f "$HOME/.local/bin/pulse-sync"
echo "  Removed hook script and symlink"

# Keep config and buffer (user may have codex plugin too)
echo ""
echo "Done. Config and buffer preserved at $PULSE_DIR/"
echo "To fully remove: rm -rf $PULSE_DIR"
