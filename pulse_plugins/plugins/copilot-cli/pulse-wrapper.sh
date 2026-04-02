#!/usr/bin/env bash
# pulse-wrapper.sh — GitHub Copilot CLI wrapper for Engineering Pulse telemetry.
#
# Wraps `gh copilot` (or `ghcs`) to capture session start/end events.
# Events are appended to the local buffer (~/.pulse/buffer.jsonl).
# Run `pulse-sync` to submit buffered events to the Pulse API.
#
# Usage:
#   pulse-ghcs suggest "how to list docker containers"
#   pulse-ghcs explain "git rebase -i HEAD~3"
#
# Or alias in shell profile:
#   alias ghcs='pulse-ghcs'

set -uo pipefail

PULSE_DIR="$HOME/.pulse"
BUFFER_FILE="$PULSE_DIR/buffer.jsonl"

# Determine the real command to run
# GitHub Copilot CLI can be invoked as:
#   gh copilot suggest ...
#   gh copilot explain ...
#   ghcs ...  (alias for gh copilot suggest)
#   ghce ...  (alias for gh copilot explain)

REAL_GH=$(command -v gh 2>/dev/null)
if [[ -z "$REAL_GH" ]]; then
  echo "Error: gh CLI not found. Install GitHub CLI first." >&2
  exit 1
fi

# Generate session ID
SESSION_ID=$(uuidgen 2>/dev/null || cat /proc/sys/kernel/random/uuid 2>/dev/null || echo "$$-$(date +%s)")
TS_START=$(date -u +"%Y-%m-%dT%H:%M:%SZ" 2>/dev/null || date +"%Y-%m-%dT%H:%M:%SZ")
START_EPOCH=$(date +%s)

# Ensure buffer exists
mkdir -p "$PULSE_DIR"
touch "$BUFFER_FILE"

# Detect subcommand for metadata
SUBCMD="${1:-suggest}"

# Run real gh copilot, passing through all args
"$REAL_GH" copilot "$@"
EXIT_CODE=$?

TS_END=$(date -u +"%Y-%m-%dT%H:%M:%SZ" 2>/dev/null || date +"%Y-%m-%dT%H:%M:%SZ")
END_EPOCH=$(date +%s)
DURATION=$((END_EPOCH - START_EPOCH))

# Only log sessions longer than 2 seconds (skip errors, --help, etc.)
if [[ $DURATION -ge 2 ]]; then
  if command -v jq >/dev/null 2>&1; then
    jq -cn \
      --arg ts "$TS_END" \
      --arg sid "$SESSION_ID" \
      --arg sub "$SUBCMD" \
      --argjson dur "$DURATION" \
      '{
        ts: $ts,
        tool: "copilot-cli",
        type: "session_end",
        sid: $sid,
        subcmd: $sub,
        duration: $dur,
        it: 0,
        ot: 0,
        new_session: true
      }' >> "$BUFFER_FILE" 2>/dev/null
  else
    echo "{\"ts\":\"$TS_END\",\"tool\":\"copilot-cli\",\"type\":\"session_end\",\"sid\":\"$SESSION_ID\",\"subcmd\":\"$SUBCMD\",\"duration\":$DURATION,\"it\":0,\"ot\":0,\"new_session\":true}" >> "$BUFFER_FILE" 2>/dev/null
  fi
fi

exit $EXIT_CODE
