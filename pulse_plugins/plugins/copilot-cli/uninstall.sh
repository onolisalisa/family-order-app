#!/usr/bin/env bash
# uninstall.sh — Remove Engineering Pulse telemetry wrapper for Copilot CLI.

set -euo pipefail

PULSE_DIR="$HOME/.pulse"

echo "Removing Copilot CLI telemetry wrapper..."

rm -f "$PULSE_DIR/copilot-cli-wrapper.sh"
rm -f "$HOME/.local/bin/pulse-ghcs"
echo "  Removed wrapper script and symlink"

for rc in "$HOME/.bashrc" "$HOME/.zshrc"; do
  if [[ -f "$rc" ]] && grep -q 'pulse-ghcs' "$rc" 2>/dev/null; then
    echo "  Note: Remove ghcs/ghce aliases from $rc manually."
  fi
done

echo ""
echo "Done. Config and buffer preserved at $PULSE_DIR/"
echo "To fully remove: rm -rf $PULSE_DIR"
