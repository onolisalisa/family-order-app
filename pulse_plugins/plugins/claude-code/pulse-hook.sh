#!/usr/bin/env bash
# pulse-hook.sh — Claude Code Stop hook for Engineering Pulse telemetry.
#
# 1. Appends a telemetry event to the local buffer
# 2. Once per day: auto-syncs yesterday's data via pulse-scan --submit (background)
#
# Hook type: Stop
# Input: JSON on stdin from Claude Code

set -uo pipefail

PULSE_DIR="$HOME/.pulse"
BUFFER_FILE="$PULSE_DIR/buffer.jsonl"
STATE_FILE="$PULSE_DIR/.claude-code-session"
DAILY_MARKER="$PULSE_DIR/.last-daily-sync"

# Ensure buffer dir exists
[[ -d "$PULSE_DIR" ]] || exit 0

# Read hook payload from stdin
PAYLOAD=$(cat)

# Extract fields (best-effort)
SESSION_ID=$(echo "$PAYLOAD" | jq -r '.session_id // empty' 2>/dev/null || true)
INPUT_TOKENS=$(echo "$PAYLOAD" | jq -r '.input_tokens // 0' 2>/dev/null || echo 0)
OUTPUT_TOKENS=$(echo "$PAYLOAD" | jq -r '.output_tokens // 0' 2>/dev/null || echo 0)

# Detect new session
NEW_SESSION=false
if [[ -n "$SESSION_ID" ]]; then
  LAST_SESSION=$(cat "$STATE_FILE" 2>/dev/null || true)
  if [[ "$SESSION_ID" != "$LAST_SESSION" ]]; then
    NEW_SESSION=true
    echo "$SESSION_ID" > "$STATE_FILE"
  fi
fi

# Timestamp in UTC
TS=$(date -u +"%Y-%m-%dT%H:%M:%SZ" 2>/dev/null || date +"%Y-%m-%dT%H:%M:%SZ")

# Append event to buffer
jq -cn \
  --arg ts "$TS" \
  --arg sid "$SESSION_ID" \
  --argjson it "${INPUT_TOKENS:-0}" \
  --argjson ot "${OUTPUT_TOKENS:-0}" \
  --argjson ns "$NEW_SESSION" \
  '{ts:$ts,tool:"claude-code",type:"request",sid:$sid,it:$it,ot:$ot,new_session:$ns}' \
  >> "$BUFFER_FILE" 2>/dev/null

# ── Daily tasks (background, once per day) ─────────────────────────
TODAY=$(date +%Y-%m-%d)
LAST_SYNC=$(cat "$DAILY_MARKER" 2>/dev/null || echo "")
if [[ "$TODAY" != "$LAST_SYNC" ]]; then
  echo "$TODAY" > "$DAILY_MARKER"
  (
    # 1. Auto-update plugins
    [[ -f "$PULSE_DIR/pulse-update.sh" ]] && bash "$PULSE_DIR/pulse-update.sh" 2>/dev/null
    # 2. Sync yesterday's data
    if [[ -f "$PULSE_DIR/pulse-scan.mjs" ]]; then
      node "$PULSE_DIR/pulse-scan.mjs" --submit 2>/dev/null
    elif [[ -f "$PULSE_DIR/pulse-scan.py" ]]; then
      python3 "$PULSE_DIR/pulse-scan.py" --submit 2>/dev/null
    fi
  ) &
fi

exit 0
