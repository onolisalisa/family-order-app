#!/usr/bin/env python3
"""
pulse-sync.py — Cross-platform buffer sync (replaces pulse-sync.sh on Windows).

Reads ~/.pulse/buffer.jsonl, aggregates by day+tool, submits to Pulse API.
Auth via `gh auth token`.

Usage:
    python pulse-sync.py              # sync and clear buffer
    python pulse-sync.py --dry-run    # preview without submitting
"""

import json
import os
import socket
import subprocess
import sys
from collections import defaultdict
from pathlib import Path

PULSE_DIR = Path.home() / ".pulse"
CONFIG_FILE = PULSE_DIR / "config"
BUFFER_FILE = PULSE_DIR / "buffer.jsonl"


def main():
    dry_run = "--dry-run" in sys.argv

    # Get GitHub token
    try:
        token = subprocess.check_output(["gh", "auth", "token"], stderr=subprocess.DEVNULL).decode().strip()
    except (subprocess.CalledProcessError, FileNotFoundError):
        print("Error: gh auth token failed. Run 'gh auth login' first.", file=sys.stderr)
        sys.exit(1)

    # Load API URL
    api_url = "https://pulse.onewo.com"
    if CONFIG_FILE.exists():
        for line in CONFIG_FILE.read_text().splitlines():
            if line.startswith("PULSE_API_URL="):
                api_url = line.split("=", 1)[1].strip()

    # Read buffer
    if not BUFFER_FILE.exists() or BUFFER_FILE.stat().st_size == 0:
        print("Nothing to sync.")
        return

    events = []
    for line in BUFFER_FILE.read_text().splitlines():
        line = line.strip()
        if not line:
            continue
        try:
            events.append(json.loads(line))
        except json.JSONDecodeError:
            continue

    if not events:
        print("No valid events in buffer.")
        return

    # Aggregate by day + tool
    groups = defaultdict(lambda: {"sessions": 0, "requests": 0, "input_tokens": 0, "output_tokens": 0})
    for e in events:
        tool = e.get("tool")
        ts = e.get("ts", "")
        if not tool or not ts:
            continue
        day = ts[:10]
        key = f"{day}:{tool}"
        g = groups[key]
        if e.get("new_session") or e.get("type") == "session_end":
            g["sessions"] += 1
        if e.get("type") in ("request", "session_end"):
            g["requests"] += 1
        g["input_tokens"] += e.get("it", 0)
        g["output_tokens"] += e.get("ot", 0)

    records = []
    for key, g in groups.items():
        if g["sessions"] == 0 and g["requests"] == 0 and g["input_tokens"] == 0:
            continue
        day, tool = key.split(":", 1)
        records.append({"tool": tool, "day": day, **g})

    if not records:
        print("No valid events in buffer.")
        return

    print(f"Aggregated {len(records)} record(s) from buffer.")

    machine_id = socket.gethostname()
    payload = json.dumps({"records": records, "machine_id": machine_id})

    if dry_run:
        print("--- Dry run ---")
        print(json.dumps(json.loads(payload), indent=2))
        return

    # Submit
    try:
        result = subprocess.run(
            ["curl", "-s", "-w", "\n%{http_code}", "-X", "POST",
             f"{api_url}/api/telemetry",
             "-H", f"Authorization: Bearer {token}",
             "-H", "Content-Type: application/json",
             "-d", payload,
             "--connect-timeout", "10", "--max-time", "30"],
            capture_output=True, text=True, timeout=35,
        )
        lines = result.stdout.strip().rsplit("\n", 1)
        http_code = lines[-1] if len(lines) > 1 else "0"
        body = lines[0] if len(lines) > 1 else ""

        if http_code == "200":
            resp = json.loads(body) if body else {}
            print(f"Synced {resp.get('upserted', 0)} record(s) as {resp.get('login', '?')}.")
            BUFFER_FILE.write_text("")  # Clear buffer
        else:
            print(f"Error: HTTP {http_code}: {body}", file=sys.stderr)
            sys.exit(1)
    except Exception as e:
        print(f"Error: {e}", file=sys.stderr)
        sys.exit(1)


if __name__ == "__main__":
    main()
