#!/usr/bin/env bash
# uninstall.sh — Remove Engineering Pulse telemetry wrapper for Codex.

set -euo pipefail

PULSE_DIR="$HOME/.pulse"

echo "Removing Codex telemetry wrapper..."

rm -f "$PULSE_DIR/codex-wrapper.sh"
rm -f "$HOME/.local/bin/pulse-codex"
echo "  Removed wrapper script and symlink"

# Check if codex alias exists in shell profile
for rc in "$HOME/.bashrc" "$HOME/.zshrc"; do
  if [[ -f "$rc" ]] && grep -q 'alias codex=pulse-codex' "$rc" 2>/dev/null; then
    echo "  Note: Remove 'alias codex=pulse-codex' from $rc manually."
  fi
done

echo ""
echo "Done. Config and buffer preserved at $PULSE_DIR/"
echo "To fully remove: rm -rf $PULSE_DIR"
