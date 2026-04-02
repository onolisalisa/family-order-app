#!/usr/bin/env python3
"""
pulse-scan.py — Scan local AI coding tool sessions and extract usage metrics.

Supports: Claude Code (~/.claude/) + Codex (~/.codex/)

Dedup strategy:
  - Watermark file (~/.pulse/.scan-watermark) tracks last scanned date per tool
  - Default: only scans NEW data since last watermark (up to yesterday)
  - Today's data is left to hooks (real-time capture), not scanned
  - Submit uses "replace" mode → idempotent, safe to re-run

Usage:
  pulse-scan                        # Show new (unscanned) data
  pulse-scan --full                 # Ignore watermark, scan all history
  pulse-scan --submit               # Scan + submit to Pulse API (replace mode)
  pulse-scan --json                 # Output JSON
  pulse-scan --tool codex           # Only scan Codex
  pulse-scan --days 90              # Only last 90 days
  pulse-scan --project pulse        # Filter by project name
"""

import glob
import json
import os
import shutil
import sqlite3
import subprocess
import sys
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from pathlib import Path

CLAUDE_DIR = Path.home() / ".claude"
CODEX_DIR = Path.home() / ".codex"
COPILOT_DIR = Path.home() / ".copilot"
PULSE_DIR = Path.home() / ".pulse"
WATERMARK_FILE = PULSE_DIR / ".scan-watermark"
CONFIG_FILE = PULSE_DIR / "config"


def parse_args():
    args = {
        "submit": False, "full": False, "json_out": False,
        "days": None, "project": None, "tool": None,
    }
    i = 1
    while i < len(sys.argv):
        a = sys.argv[i]
        if a == "--submit":    args["submit"] = True
        elif a == "--full":    args["full"] = True
        elif a == "--json":    args["json_out"] = True
        elif a == "--days" and i + 1 < len(sys.argv):
            i += 1; args["days"] = int(sys.argv[i])
        elif a == "--project" and i + 1 < len(sys.argv):
            i += 1; args["project"] = sys.argv[i]
        elif a == "--tool" and i + 1 < len(sys.argv):
            i += 1; args["tool"] = sys.argv[i]
        elif a in ("--help", "-h"):
            print(__doc__); sys.exit(0)
        i += 1
    return args


# ── Watermark ──────────────────────────────────────────────────────

def load_watermarks():
    if WATERMARK_FILE.exists():
        try:
            return json.loads(WATERMARK_FILE.read_text())
        except (json.JSONDecodeError, OSError):
            pass
    return {}


def save_watermarks(wm):
    PULSE_DIR.mkdir(exist_ok=True)
    WATERMARK_FILE.write_text(json.dumps(wm, indent=2))


def yesterday():
    return (datetime.now(timezone.utc) - timedelta(days=1)).strftime("%Y-%m-%d")


# ── Claude Code scanner ───────────────────────────────────────────

def scan_claude_code(since_date=None, until_date=None, project_filter=None):
    """Scan Claude Code sessions. Returns list of per-turn records."""
    projects_dir = CLAUDE_DIR / "projects"
    if not projects_dir.exists():
        return [], 0

    all_requests = []
    count = 0

    for project_dir in projects_dir.iterdir():
        if not project_dir.is_dir():
            continue
        if project_filter and project_filter.lower() not in project_dir.name.lower():
            continue
        for f in project_dir.iterdir():
            if f.suffix == ".jsonl" and f.is_file() and not f.name.startswith("agent-"):
                reqs = _parse_claude_jsonl(f, since_date, until_date)
                all_requests.extend(reqs)
                count += 1
                # Subagents
                sub_dir = project_dir / f.stem / "subagents"
                if sub_dir.exists():
                    for sf in sub_dir.iterdir():
                        if sf.suffix == ".jsonl" and sf.is_file():
                            sreqs = _parse_claude_jsonl(sf, since_date, until_date)
                            for r in sreqs:
                                r["session_id"] = f.stem
                            all_requests.extend(sreqs)

    return all_requests, count


def _parse_claude_jsonl(filepath, since_date, until_date):
    session_id = filepath.stem
    requests = []
    with open(filepath, "r", encoding="utf-8", errors="replace") as fh:
        for line in fh:
            line = line.strip()
            if not line:
                continue
            try:
                entry = json.loads(line)
            except json.JSONDecodeError:
                continue
            if entry.get("type") != "assistant":
                continue
            msg = entry.get("message", {})
            usage = msg.get("usage")
            if not usage:
                continue
            timestamp = entry.get("timestamp")
            if not timestamp:
                continue
            try:
                if isinstance(timestamp, str):
                    ts = datetime.fromisoformat(timestamp.replace("Z", "+00:00"))
                elif isinstance(timestamp, (int, float)):
                    ts = datetime.fromtimestamp(timestamp / 1000, tz=timezone.utc)
                else:
                    continue
            except (ValueError, OSError):
                continue
            day = ts.strftime("%Y-%m-%d")
            if since_date and day <= since_date:
                continue
            if until_date and day > until_date:
                continue
            it = usage.get("input_tokens", 0) + usage.get("cache_creation_input_tokens", 0) + usage.get("cache_read_input_tokens", 0)
            ot = usage.get("output_tokens", 0)
            requests.append({
                "day": day, "session_id": session_id,
                "input_tokens": it, "output_tokens": ot,
                "model": msg.get("model", "unknown"),
            })
    return requests


# ── Codex scanner ──────────────────────────────────────────────────

def scan_codex(since_date=None, until_date=None):
    """Scan Codex session JSONL files for per-session token data."""
    sessions_dir = CODEX_DIR / "sessions"
    if not sessions_dir.exists():
        return [], 0

    all_requests = []
    for jsonl_path in sessions_dir.rglob("*.jsonl"):
        parts = jsonl_path.relative_to(sessions_dir).parts
        if len(parts) < 3:
            continue
        try:
            day = f"{parts[0]}-{parts[1]}-{parts[2]}"
            datetime.strptime(day, "%Y-%m-%d")
        except ValueError:
            continue
        if since_date and day <= since_date:
            continue
        if until_date and day > until_date:
            continue

        fname = jsonl_path.stem
        session_id = fname.split("-", 6)[-1] if "-" in fname else fname
        model = "unknown"
        last_total = None

        with open(jsonl_path, "r", encoding="utf-8", errors="replace") as fh:
            for line in fh:
                line = line.strip()
                if not line:
                    continue
                try:
                    entry = json.loads(line)
                except json.JSONDecodeError:
                    continue
                payload = entry.get("payload", {})
                if entry.get("type") == "turn_context" and "model" in payload:
                    model = payload["model"]
                if entry.get("type") == "event_msg" and payload.get("type") == "token_count":
                    info = payload.get("info")
                    if info and "total_token_usage" in info:
                        last_total = info["total_token_usage"]

        if last_total:
            all_requests.append({
                "day": day, "session_id": session_id,
                "input_tokens": last_total.get("input_tokens", 0) + last_total.get("cached_input_tokens", 0),
                "output_tokens": last_total.get("output_tokens", 0) + last_total.get("reasoning_output_tokens", 0),
                "model": model,
            })

    return all_requests, len(all_requests)


# ── Copilot CLI scanner ────────────────────────────────────────────

def scan_copilot_cli(since_date=None, until_date=None):
    """Scan Copilot CLI session data from ~/.copilot/session-state/."""
    sessions_dir = COPILOT_DIR / "session-state"
    if not sessions_dir.exists():
        return [], 0

    all_requests = []
    count = 0

    for session_dir in sessions_dir.iterdir():
        if not session_dir.is_dir():
            continue
        events_file = session_dir / "events.jsonl"
        if not events_file.is_file() or events_file.stat().st_size == 0:
            continue

        session_id = session_dir.name
        start_time = None
        model_metrics = None

        with open(events_file, "r", encoding="utf-8", errors="replace") as fh:
            for line in fh:
                line = line.strip()
                if not line:
                    continue
                try:
                    entry = json.loads(line)
                except json.JSONDecodeError:
                    continue

                etype = entry.get("type", "")
                data = entry.get("data", {})

                if etype == "session.start":
                    ts_str = data.get("startTime") or entry.get("timestamp")
                    if ts_str:
                        try:
                            start_time = datetime.fromisoformat(ts_str.replace("Z", "+00:00"))
                        except ValueError:
                            pass
                elif etype == "session.shutdown":
                    model_metrics = data.get("modelMetrics")

        if not start_time or not model_metrics:
            continue

        day = start_time.strftime("%Y-%m-%d")
        if since_date and day <= since_date:
            continue
        if until_date and day > until_date:
            continue

        for model, metrics in model_metrics.items():
            usage = metrics.get("usage", {})
            it = (usage.get("inputTokens", 0)
                  + usage.get("cacheReadTokens", 0)
                  + usage.get("cacheWriteTokens", 0))
            ot = usage.get("outputTokens", 0)
            if it == 0 and ot == 0:
                continue
            all_requests.append({
                "day": day, "session_id": session_id,
                "input_tokens": it, "output_tokens": ot, "model": model,
            })
            count += 1

    return all_requests, count


# ── Aggregation ────────────────────────────────────────────────────

def aggregate(all_requests):
    daily = defaultdict(lambda: {
        "sessions": set(), "requests": 0,
        "input_tokens": 0, "output_tokens": 0,
        "models": defaultdict(lambda: {"requests": 0, "tokens": 0}),
    })
    for r in all_requests:
        day = r["day"]
        daily[day]["sessions"].add(r["session_id"])
        daily[day]["requests"] += 1
        daily[day]["input_tokens"] += r["input_tokens"]
        daily[day]["output_tokens"] += r["output_tokens"]
        daily[day]["models"][r["model"]]["requests"] += 1
        daily[day]["models"][r["model"]]["tokens"] += r["input_tokens"] + r["output_tokens"]
    result = []
    for day in sorted(daily.keys()):
        d = daily[day]
        result.append({
            "day": day, "sessions": len(d["sessions"]), "requests": d["requests"],
            "input_tokens": d["input_tokens"], "output_tokens": d["output_tokens"],
            "total_tokens": d["input_tokens"] + d["output_tokens"],
            "models": {m: dict(v) for m, v in d["models"].items()},
        })
    return result


# ── Submit to API ──────────────────────────────────────────────────

def submit_to_api(tool, daily):
    """Submit aggregated data to Pulse API using replace mode (idempotent)."""
    # Get GitHub token
    try:
        token = subprocess.check_output(["gh", "auth", "token"], stderr=subprocess.DEVNULL).decode().strip()
    except (subprocess.CalledProcessError, FileNotFoundError):
        print("Error: gh auth token failed. Run 'gh auth login' first.", file=sys.stderr)
        return False

    # Get API URL from config
    api_url = "https://pulse.onewo.com"
    if CONFIG_FILE.exists():
        for line in CONFIG_FILE.read_text().splitlines():
            if line.startswith("PULSE_API_URL="):
                api_url = line.split("=", 1)[1].strip()

    records = []
    for d in daily:
        records.append({
            "tool": tool, "day": d["day"],
            "sessions": d["sessions"], "requests": d["requests"],
            "input_tokens": d["input_tokens"], "output_tokens": d["output_tokens"],
            "models": d["models"],
        })

    # Use hostname as machine_id to distinguish multiple machines per user
    import socket
    machine_id = socket.gethostname()

    payload = json.dumps({"mode": "replace", "machine_id": machine_id, "records": records})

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
            print(f"  -> Submitted {len(records)} records as {resp.get('login', '?')}")
            return True
        else:
            print(f"  -> Error: HTTP {http_code}: {body}", file=sys.stderr)
            return False
    except Exception as e:
        print(f"  -> Error: {e}", file=sys.stderr)
        return False


# ── Print report ───────────────────────────────────────────────────

def print_report(tool, daily, count):
    if not daily:
        return
    total_s = sum(d["sessions"] for d in daily)
    total_r = sum(d["requests"] for d in daily)
    total_i = sum(d["input_tokens"] for d in daily)
    total_o = sum(d["output_tokens"] for d in daily)
    total_t = total_i + total_o

    print(f"\n{'='*76}")
    print(f"  {tool}  |  {count} files  |  {daily[0]['day']} ~ {daily[-1]['day']}")
    print(f"{'='*76}")
    print(f"{'日期':<14} {'会话':>6} {'请求':>8} {'输入Token':>14} {'输出Token':>12} {'总Token':>14}")
    print("-" * 76)
    for d in daily:
        print(f"{d['day']:<14} {d['sessions']:>6} {d['requests']:>8} "
              f"{d['input_tokens']:>14,} {d['output_tokens']:>12,} {d['total_tokens']:>14,}")
    print("-" * 76)
    print(f"{'合计':<14} {total_s:>6} {total_r:>8} {total_i:>14,} {total_o:>12,} {total_t:>14,}")

    all_models = defaultdict(lambda: {"requests": 0, "tokens": 0})
    for d in daily:
        for m, s in d["models"].items():
            all_models[m]["requests"] += s["requests"]
            all_models[m]["tokens"] += s["tokens"]
    if all_models:
        print("\n模型:")
        for m, s in sorted(all_models.items(), key=lambda x: -x[1]["tokens"]):
            print(f"  {m}: {s['requests']} req, {s['tokens']:,} tokens")


# ── Main ───────────────────────────────────────────────────────────

def main():
    args = parse_args()
    wm = load_watermarks()
    yday = yesterday()

    # Determine scan window per tool
    tools_to_scan = []
    tool_filter = args["tool"]

    if not tool_filter or tool_filter == "claude-code":
        since = None if args["full"] else wm.get("claude-code")
        until = yday  # exclude today
        if args.get("days"):
            cutoff = (datetime.now(timezone.utc) - timedelta(days=args["days"])).strftime("%Y-%m-%d")
            since = cutoff if not since or cutoff > since else since
        tools_to_scan.append(("claude-code", since, until))

    if not tool_filter or tool_filter == "codex":
        since = None if args["full"] else wm.get("codex")
        until = yday
        if args.get("days"):
            cutoff = (datetime.now(timezone.utc) - timedelta(days=args["days"])).strftime("%Y-%m-%d")
            since = cutoff if not since or cutoff > since else since
        tools_to_scan.append(("codex", since, until))

    if not tool_filter or tool_filter == "copilot-cli":
        since = None if args["full"] else wm.get("copilot-cli")
        until = yday
        if args.get("days"):
            cutoff = (datetime.now(timezone.utc) - timedelta(days=args["days"])).strftime("%Y-%m-%d")
            since = cutoff if not since or cutoff > since else since
        tools_to_scan.append(("copilot-cli", since, until))

    results = {}

    for tool, since, until in tools_to_scan:
        if since:
            print(f"[{tool}] Scanning {since} ~ {until} (watermark: {since})")
        else:
            print(f"[{tool}] Scanning all history up to {until}")

        if tool == "claude-code":
            reqs, count = scan_claude_code(since, until, args["project"])
        elif tool == "codex":
            reqs, count = scan_codex(since, until)
        elif tool == "copilot-cli":
            reqs, count = scan_copilot_cli(since, until)
        else:
            continue

        if reqs:
            daily = aggregate(reqs)
            results[tool] = (daily, count)
        else:
            print(f"[{tool}] No new data.")

    if not results:
        print("\nNo new data to process.")
        return

    # Output
    if args["json_out"]:
        out = {t: d for t, (d, _) in results.items()}
        print(json.dumps(out, indent=2, ensure_ascii=False))
        return

    for tool, (daily, count) in results.items():
        print_report(tool, daily, count)

    if len(results) > 1:
        total = sum(sum(d["total_tokens"] for d in dl) for dl, _ in results.values())
        print(f"\n全部合计: {total:,} tokens")

    # Submit
    if args["submit"]:
        print("\n--- Submitting to Pulse API (replace mode) ---")
        all_ok = True
        for tool, (daily, _) in results.items():
            ok = submit_to_api(tool, daily)
            if not ok:
                all_ok = False

        if all_ok:
            # Update watermarks
            for tool, _, until in tools_to_scan:
                if tool in results:
                    wm[tool] = until
            save_watermarks(wm)
            print(f"\nWatermark updated to {yday}.")
        else:
            print("\nSome submissions failed. Watermark NOT updated.", file=sys.stderr)


if __name__ == "__main__":
    main()
