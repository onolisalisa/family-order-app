#!/usr/bin/env bash
# pulse-wrapper.sh — Codex CLI wrapper for Engineering Pulse telemetry.
#
# Wraps the `codex` command to capture session start/end events.
# Events are appended to the local buffer (~/.pulse/buffer.jsonl).
# Run `pulse-sync` to submit buffered events to the Pulse API.
#
# Usage: pulse-codex [codex arguments...]
#   or alias codex='pulse-codex' in your shell profile

set -uo pipefail

PULSE_DIR="$HOME/.pulse"
BUFFER_FILE="$PULSE_DIR/buffer.jsonl"

# Find the real codex binary (skip this wrapper)
REAL_CODEX=""
while IFS= read -r p; do
  [[ "$p" != "${BASH_SOURCE[0]}" ]] && [[ "$p" != "$PULSE_DIR/codex-wrapper.sh" ]] && { REAL_CODEX="$p"; break; }
done < <(which -a codex 2>/dev/null)

# Fallback: try common install locations
if [[ -z "$REAL_CODEX" ]]; then
  for candidate in "$HOME/.local/bin/codex" "$HOME/.npm-global/bin/codex" /usr/local/bin/codex; do
    [[ -x "$candidate" ]] && { REAL_CODEX="$candidate"; break; }
  done
fi

if [[ -z "$REAL_CODEX" ]]; then
  echo "Error: codex binary not found. Is Codex CLI installed?" >&2
  exit 1
fi

# Generate session ID
SESSION_ID=$(uuidgen 2>/dev/null || cat /proc/sys/kernel/random/uuid 2>/dev/null || echo "$$-$(date +%s)")
TS_START=$(date -u +"%Y-%m-%dT%H:%M:%SZ" 2>/dev/null || date +"%Y-%m-%dT%H:%M:%SZ")
START_EPOCH=$(date +%s)

# Ensure buffer exists
mkdir -p "$PULSE_DIR"
touch "$BUFFER_FILE"

# Run real codex, passing through all args and exit code
"$REAL_CODEX" "$@"
EXIT_CODE=$?

TS_END=$(date -u +"%Y-%m-%dT%H:%M:%SZ" 2>/dev/null || date +"%Y-%m-%dT%H:%M:%SZ")
END_EPOCH=$(date +%s)
DURATION=$((END_EPOCH - START_EPOCH))

# Only log sessions longer than 5 seconds (skip --help, --version, etc.)
if [[ $DURATION -ge 5 ]]; then
  if command -v jq >/dev/null 2>&1; then
    jq -cn \
      --arg ts "$TS_END" \
      --arg sid "$SESSION_ID" \
      --argjson dur "$DURATION" \
      '{
        ts: $ts,
        tool: "codex",
        type: "session_end",
        sid: $sid,
        duration: $dur,
        it: 0,
        ot: 0,
        new_session: true
      }' >> "$BUFFER_FILE" 2>/dev/null
  else
    # Fallback without jq
    echo "{\"ts\":\"$TS_END\",\"tool\":\"codex\",\"type\":\"session_end\",\"sid\":\"$SESSION_ID\",\"duration\":$DURATION,\"it\":0,\"ot\":0,\"new_session\":true}" >> "$BUFFER_FILE" 2>/dev/null
  fi
fi

exit $EXIT_CODE
