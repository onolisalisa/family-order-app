#!/usr/bin/env bash
# pulse-sync.sh — Read local telemetry buffer and submit to Engineering Pulse API.
#
# Auth: uses `gh auth token` — if you're logged into GitHub CLI, you're good.
# No API key, no org, no login config needed. Server verifies your org membership.
#
# Usage:
#   pulse-sync              # sync and clear buffer
#   pulse-sync --dry-run    # show what would be sent without submitting
#
# Requires: jq, curl, gh (GitHub CLI, logged in)
# Optional config: ~/.pulse/config with PULSE_API_URL (defaults to https://pulse.onewo.com)

set -euo pipefail

PULSE_DIR="$HOME/.pulse"
CONFIG_FILE="$PULSE_DIR/config"
BUFFER_FILE="$PULSE_DIR/buffer.jsonl"
DRY_RUN=false

[[ "${1:-}" == "--dry-run" ]] && DRY_RUN=true

# ── Pre-flight checks ──────────────────────────────────────────────
for cmd in jq curl gh; do
  command -v "$cmd" >/dev/null 2>&1 || { echo "Error: $cmd is required but not installed." >&2; exit 1; }
done

# Get GitHub token (this is the auth — no separate API key needed)
GH_TOKEN=$(gh auth token 2>/dev/null) || true
if [[ -z "$GH_TOKEN" ]]; then
  echo "Error: Not logged into GitHub CLI. Run 'gh auth login' first." >&2
  exit 1
fi

# Load API URL from config (only setting needed, with sensible default)
PULSE_API_URL="https://pulse.onewo.com"
if [[ -f "$CONFIG_FILE" ]]; then
  # shellcheck source=/dev/null
  source "$CONFIG_FILE"
fi

if [[ ! -f "$BUFFER_FILE" ]] || [[ ! -s "$BUFFER_FILE" ]]; then
  echo "Nothing to sync."
  exit 0
fi

# ── Aggregate buffer into per-day per-tool records ──────────────────
RECORDS=$(jq -s '
  # Filter out malformed lines
  [ .[] | select(.tool != null and .ts != null) ] |

  # Group by day + tool
  group_by(.tool + "_" + (.ts[:10])) |

  map({
    tool:          .[0].tool,
    day:           .[0].ts[:10],
    sessions:      ([ .[] | select(.new_session == true or .type == "session_end") ] | length),
    requests:      ([ .[] | select(.type == "request" or .type == "session_end") ] | length),
    input_tokens:  ([ .[].it  // 0 ] | add // 0),
    output_tokens: ([ .[].ot  // 0 ] | add // 0)
  }) |

  # Drop empty records
  [ .[] | select(.sessions > 0 or .requests > 0 or .input_tokens > 0) ]
' "$BUFFER_FILE" 2>/dev/null)

if [[ -z "$RECORDS" ]] || [[ "$RECORDS" == "[]" ]]; then
  echo "No valid events in buffer."
  exit 0
fi

RECORD_COUNT=$(echo "$RECORDS" | jq 'length')
echo "Aggregated $RECORD_COUNT record(s) from buffer."

# Build payload with machine_id (hostname)
MACHINE_ID=$(hostname 2>/dev/null || echo "unknown")
PAYLOAD=$(jq -n --argjson records "$RECORDS" --arg mid "$MACHINE_ID" '{ records: $records, machine_id: $mid }')

if $DRY_RUN; then
  echo "--- Dry run — would send: ---"
  echo "$PAYLOAD" | jq .
  exit 0
fi

# ── Submit to API ──────────────────────────────────────────────────
HTTP_CODE=$(curl -s -o /tmp/pulse-sync-response.json -w '%{http_code}' \
  -X POST "${PULSE_API_URL}/api/telemetry" \
  -H "Authorization: Bearer $GH_TOKEN" \
  -H "Content-Type: application/json" \
  -d "$PAYLOAD" \
  --connect-timeout 10 \
  --max-time 30)

if [[ "$HTTP_CODE" == "200" ]]; then
  RESP=$(cat /tmp/pulse-sync-response.json 2>/dev/null)
  LOGIN=$(echo "$RESP" | jq -r '.login // "?"')
  UPSERTED=$(echo "$RESP" | jq -r '.upserted // 0')
  echo "Synced $UPSERTED record(s) as $LOGIN."
  # Clear buffer on success
  : > "$BUFFER_FILE"
else
  echo "Error: API returned HTTP $HTTP_CODE" >&2
  cat /tmp/pulse-sync-response.json 2>/dev/null >&2
  exit 1
fi
