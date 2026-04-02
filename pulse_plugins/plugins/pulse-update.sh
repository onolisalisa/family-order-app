#!/usr/bin/env bash
# pulse-update.sh — Auto-update Pulse plugins from the server.
#
# Called by the hook once per day. Downloads new version if available,
# extracts, and re-runs install.sh silently.

set -uo pipefail

PULSE_DIR="$HOME/.pulse"
CONFIG_FILE="$PULSE_DIR/config"
VERSION_FILE="$PULSE_DIR/VERSION"
UPDATE_MARKER="$PULSE_DIR/.last-update-check"

# Load API URL
PULSE_API_URL="https://pulse.onewo.com"
if [[ -f "$CONFIG_FILE" ]]; then
  # shellcheck source=/dev/null
  source "$CONFIG_FILE"
fi

# Current local version
LOCAL_VER=$(cat "$VERSION_FILE" 2>/dev/null || echo "0.0.0")

# Check remote version
REMOTE_VER=$(curl -s --connect-timeout 5 --max-time 10 \
  "${PULSE_API_URL}/api/plugins/version" 2>/dev/null \
  | jq -r '.version // empty' 2>/dev/null || true)

if [[ -z "$REMOTE_VER" ]]; then
  exit 0  # Server unreachable, skip silently
fi

# Compare versions
if [[ "$LOCAL_VER" == "$REMOTE_VER" ]]; then
  exit 0  # Already up to date
fi

echo "[pulse-update] Updating $LOCAL_VER → $REMOTE_VER"

# Download and extract
TMP_DIR=$(mktemp -d)
trap 'rm -rf "$TMP_DIR"' EXIT

curl -s --connect-timeout 10 --max-time 60 \
  "${PULSE_API_URL}/api/plugins/download" \
  -o "$TMP_DIR/plugins.tar.gz" 2>/dev/null

if [[ ! -s "$TMP_DIR/plugins.tar.gz" ]]; then
  echo "[pulse-update] Download failed" >&2
  exit 1
fi

# Extract
cd "$TMP_DIR"
tar -xzf plugins.tar.gz 2>/dev/null

if [[ ! -d "$TMP_DIR/plugins" ]]; then
  echo "[pulse-update] Invalid archive" >&2
  exit 1
fi

# Copy updated files (preserve config and buffer)
cp -f "$TMP_DIR/plugins/pulse-scan.mjs" "$PULSE_DIR/pulse-scan.mjs" 2>/dev/null
cp -f "$TMP_DIR/plugins/pulse-sync.sh" "$PULSE_DIR/pulse-sync.sh" 2>/dev/null
cp -f "$TMP_DIR/plugins/pulse-update.sh" "$PULSE_DIR/pulse-update.sh" 2>/dev/null
chmod +x "$PULSE_DIR"/*.sh "$PULSE_DIR"/*.mjs 2>/dev/null

# Clean up legacy hooks/wrappers
rm -f "$PULSE_DIR/claude-code-hook.sh" 2>/dev/null
rm -f "$PULSE_DIR/codex-wrapper.sh" 2>/dev/null
rm -f "$PULSE_DIR/copilot-cli-wrapper.sh" 2>/dev/null
rm -f "$PULSE_DIR/pulse-hook.ps1" 2>/dev/null
# Remove hook from Claude Code settings if present
CLAUDE_SETTINGS="$HOME/.claude/settings.json"
if [[ -f "$CLAUDE_SETTINGS" ]] && command -v jq >/dev/null 2>&1; then
  HOOK_CMD="$PULSE_DIR/claude-code-hook.sh"
  if jq -e ".hooks.Stop[]? | select(.command == \"$HOOK_CMD\")" "$CLAUDE_SETTINGS" >/dev/null 2>&1; then
    UPDATED=$(jq --arg cmd "$HOOK_CMD" '
      if .hooks?.Stop then
        .hooks.Stop = [.hooks.Stop[] | select(.command != $cmd)] |
        if (.hooks.Stop | length) == 0 then del(.hooks.Stop) else . end |
        if (.hooks | keys | length) == 0 then del(.hooks) else . end
      else . end
    ' "$CLAUDE_SETTINGS")
    echo "$UPDATED" | jq . > "$CLAUDE_SETTINGS" 2>/dev/null
  fi
fi

# Save new version
echo "$REMOTE_VER" > "$VERSION_FILE"

echo "[pulse-update] Updated to $REMOTE_VER"
