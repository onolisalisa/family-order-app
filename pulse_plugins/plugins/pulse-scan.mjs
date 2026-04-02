#!/usr/bin/env node
/**
 * pulse-scan.mjs — Scan local AI coding tool sessions and extract usage metrics.
 *
 * Supports: Claude Code (~/.claude/) + Codex (~/.codex/) + Copilot CLI (~/.copilot/)
 * Cross-platform: Mac, Linux, Windows (Node.js, no dependencies)
 *
 * Usage:
 *   node pulse-scan.mjs                    # Show new (unscanned) data
 *   node pulse-scan.mjs --full             # Ignore watermark, scan all
 *   node pulse-scan.mjs --submit           # Scan + submit to Pulse API
 *   node pulse-scan.mjs --json             # Output JSON
 *   node pulse-scan.mjs --tool codex       # Only scan Codex
 *   node pulse-scan.mjs --days 90          # Only last 90 days
 */

import { readFileSync, writeFileSync, existsSync, readdirSync, statSync } from 'fs';
import { join, basename } from 'path';
import { homedir, hostname } from 'os';
import { execSync } from 'child_process';
import { DatabaseSync } from 'node:sqlite';

const HOME = homedir();
const CLAUDE_DIR = join(HOME, '.claude');
const CODEX_DIR = join(HOME, '.codex');
const COPILOT_DIR = join(HOME, '.copilot');
const PULSE_DIR = join(HOME, '.pulse');
const WATERMARK_FILE = join(PULSE_DIR, '.scan-watermark');
const CONFIG_FILE = join(PULSE_DIR, 'config');

// ── Args ──────────────────────────────────────────────────────────
const args = process.argv.slice(2);
const flags = {
  submit: args.includes('--submit'),
  full: args.includes('--full'),
  json: args.includes('--json'),
  tool: args.includes('--tool') ? args[args.indexOf('--tool') + 1] : null,
  days: args.includes('--days') ? parseInt(args[args.indexOf('--days') + 1]) : null,
};
if (args.includes('--help') || args.includes('-h')) {
  console.log(`Usage: node pulse-scan.mjs [--full] [--submit] [--json] [--tool codex] [--days 90]`);
  process.exit(0);
}

// ── Helpers ───────────────────────────────────────────────────────
function yesterday() {
  const d = new Date(); d.setDate(d.getDate() - 1);
  return d.toISOString().split('T')[0];
}

function loadWatermarks() {
  try { return JSON.parse(readFileSync(WATERMARK_FILE, 'utf-8')); } catch { return {}; }
}

function saveWatermarks(wm) {
  writeFileSync(WATERMARK_FILE, JSON.stringify(wm, null, 2));
}

function fmt(n) {
  if (n >= 1e9) return (n / 1e9).toFixed(1) + 'B';
  if (n >= 1e6) return (n / 1e6).toFixed(1) + 'M';
  if (n >= 1e3) return (n / 1e3).toFixed(1) + 'K';
  return String(n);
}

function walkFiles(dir, ext) {
  const results = [];
  if (!existsSync(dir)) return results;
  function walk(d) {
    for (const f of readdirSync(d)) {
      const fp = join(d, f);
      try {
        const st = statSync(fp);
        if (st.isDirectory()) walk(fp);
        else if (f.endsWith(ext)) results.push(fp);
      } catch { /* skip permission errors */ }
    }
  }
  walk(dir);
  return results;
}

// ── Claude Code Scanner ──────────────────────────────────────────
function scanClaudeCode(sinceDate, untilDate) {
  const projectsDir = join(CLAUDE_DIR, 'projects');
  if (!existsSync(projectsDir)) return { requests: [], count: 0 };

  const requests = [];
  let count = 0;

  for (const projName of readdirSync(projectsDir)) {
    const projDir = join(projectsDir, projName);
    if (!statSync(projDir).isDirectory()) continue;

    for (const f of readdirSync(projDir)) {
      if (!f.endsWith('.jsonl') || f.startsWith('agent-')) continue;
      const fp = join(projDir, f);
      if (!statSync(fp).isFile()) continue;

      const sessionId = f.replace('.jsonl', '');
      const reqs = parseClaudeJsonl(fp, sessionId, sinceDate, untilDate);
      requests.push(...reqs);
      count++;

      // Subagents
      const subDir = join(projDir, sessionId, 'subagents');
      if (existsSync(subDir)) {
        for (const sf of readdirSync(subDir)) {
          if (!sf.endsWith('.jsonl')) continue;
          const sreqs = parseClaudeJsonl(join(subDir, sf), sessionId, sinceDate, untilDate);
          requests.push(...sreqs);
        }
      }
    }
  }
  return { requests, count };
}

function parseClaudeJsonl(filepath, sessionId, sinceDate, untilDate) {
  const requests = [];
  let lines;
  try { lines = readFileSync(filepath, 'utf-8').split('\n'); } catch { return requests; }

  for (const line of lines) {
    if (!line.trim()) continue;
    let entry;
    try { entry = JSON.parse(line); } catch { continue; }
    if (entry.type !== 'assistant') continue;

    const msg = entry.message || {};
    const usage = msg.usage;
    if (!usage) continue;

    const ts = entry.timestamp;
    if (!ts) continue;

    let day;
    if (typeof ts === 'string') day = ts.split('T')[0];
    else if (typeof ts === 'number') day = new Date(ts).toISOString().split('T')[0];
    else continue;

    if (sinceDate && day <= sinceDate) continue;
    if (untilDate && day > untilDate) continue;

    const it = (usage.input_tokens || 0) + (usage.cache_creation_input_tokens || 0) + (usage.cache_read_input_tokens || 0);
    const ot = usage.output_tokens || 0;

    requests.push({
      day, session_id: sessionId,
      input_tokens: it, output_tokens: ot,
      model: msg.model || 'unknown',
    });
  }
  return requests;
}

// ── Codex Scanner ────────────────────────────────────────────────
function scanCodex(sinceDate, untilDate) {
  const sessionsDir = join(CODEX_DIR, 'sessions');
  if (!existsSync(sessionsDir)) return { requests: [], count: 0 };

  const requests = [];
  const jsonlFiles = walkFiles(sessionsDir, '.jsonl');

  for (const fp of jsonlFiles) {
    // Extract date from path: sessions/YYYY/MM/DD/rollout-...
    const rel = fp.replace(sessionsDir + '/', '').replace(sessionsDir + '\\', '');
    const parts = rel.split(/[/\\]/);
    if (parts.length < 4) continue;

    const day = `${parts[0]}-${parts[1]}-${parts[2]}`;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) continue;
    if (sinceDate && day <= sinceDate) continue;
    if (untilDate && day > untilDate) continue;

    const sessionId = basename(fp, '.jsonl').split('-').slice(6).join('-') || basename(fp, '.jsonl');

    let model = 'unknown';
    let lastTotal = null;
    let lines;
    try { lines = readFileSync(fp, 'utf-8').split('\n'); } catch { continue; }

    for (const line of lines) {
      if (!line.trim()) continue;
      let entry;
      try { entry = JSON.parse(line); } catch { continue; }
      const payload = entry.payload || {};

      if (entry.type === 'turn_context' && payload.model) model = payload.model;
      if (entry.type === 'event_msg' && payload.type === 'token_count') {
        const info = payload.info;
        if (info && info.total_token_usage) lastTotal = info.total_token_usage;
      }
    }

    if (lastTotal) {
      requests.push({
        day, session_id: sessionId,
        input_tokens: (lastTotal.input_tokens || 0) + (lastTotal.cached_input_tokens || 0),
        output_tokens: (lastTotal.output_tokens || 0) + (lastTotal.reasoning_output_tokens || 0),
        model,
      });
    }
  }
  return { requests, count: requests.length };
}

// ── Copilot CLI Scanner ──────────────────────────────────────────
function scanCopilotCli(sinceDate, untilDate) {
  const sessionsDir = join(COPILOT_DIR, 'session-state');
  if (!existsSync(sessionsDir)) return { requests: [], count: 0 };

  const requests = [];
  let count = 0;

  for (const entry of readdirSync(sessionsDir)) {
    const sessionDir = join(sessionsDir, entry);
    try { if (!statSync(sessionDir).isDirectory()) continue; } catch { continue; }

    const eventsFile = join(sessionDir, 'events.jsonl');
    if (!existsSync(eventsFile)) continue;

    let lines;
    try { lines = readFileSync(eventsFile, 'utf-8').split('\n'); } catch { continue; }

    const sessionId = entry;
    let startTime = null;
    let modelMetrics = null;

    for (const line of lines) {
      if (!line.trim()) continue;
      let ev;
      try { ev = JSON.parse(line); } catch { continue; }

      const etype = ev.type || '';
      const data = ev.data || {};

      if (etype === 'session.start') {
        const tsStr = data.startTime || ev.timestamp;
        if (tsStr) {
          try { startTime = new Date(tsStr); } catch { /* skip */ }
        }
      } else if (etype === 'session.shutdown') {
        modelMetrics = data.modelMetrics;
      }
    }

    if (!startTime || !modelMetrics) continue;
    const day = startTime.toISOString().split('T')[0];
    if (sinceDate && day <= sinceDate) continue;
    if (untilDate && day > untilDate) continue;

    for (const [model, metrics] of Object.entries(modelMetrics)) {
      const usage = metrics.usage || {};
      const it = (usage.inputTokens || 0) + (usage.cacheReadTokens || 0) + (usage.cacheWriteTokens || 0);
      const ot = usage.outputTokens || 0;
      if (it === 0 && ot === 0) continue;
      requests.push({ day, session_id: sessionId, input_tokens: it, output_tokens: ot, model });
      count++;
    }
  }

  return { requests, count };
}

// ── Aggregate ────────────────────────────────────────────────────
function aggregate(requests) {
  const daily = {};
  for (const r of requests) {
    if (!daily[r.day]) daily[r.day] = { sessions: new Set(), requests: 0, input_tokens: 0, output_tokens: 0, models: {} };
    const d = daily[r.day];
    d.sessions.add(r.session_id);
    d.requests++;
    d.input_tokens += r.input_tokens;
    d.output_tokens += r.output_tokens;
    if (!d.models[r.model]) d.models[r.model] = { requests: 0, tokens: 0 };
    d.models[r.model].requests++;
    d.models[r.model].tokens += r.input_tokens + r.output_tokens;
  }
  return Object.keys(daily).sort().map(day => {
    const d = daily[day];
    return {
      day, sessions: d.sessions.size, requests: d.requests,
      input_tokens: d.input_tokens, output_tokens: d.output_tokens,
      total_tokens: d.input_tokens + d.output_tokens, models: d.models,
    };
  });
}

// ── Submit ────────────────────────────────────────────────────────
function submitToApi(tool, daily) {
  let token;
  try { token = execSync('gh auth token', { stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim(); }
  catch { console.error('Error: gh auth token failed.'); return false; }

  let apiUrl = 'https://pulse.onewo.com';
  try {
    const cfg = readFileSync(CONFIG_FILE, 'utf-8');
    const m = cfg.match(/PULSE_API_URL=(.+)/);
    if (m) apiUrl = m[1].trim();
  } catch {}

  const records = daily.map(d => ({
    tool, day: d.day, sessions: d.sessions, requests: d.requests,
    input_tokens: d.input_tokens, output_tokens: d.output_tokens, models: d.models,
  }));

  const payload = JSON.stringify({ mode: 'replace', machine_id: hostname(), records });

  try {
    const result = execSync(
      `curl -s -w "\\n%{http_code}" -X POST "${apiUrl}/api/telemetry" ` +
      `-H "Authorization: Bearer ${token}" -H "Content-Type: application/json" ` +
      `--data-binary @- --connect-timeout 10 --max-time 30`,
      { input: payload, stdio: ['pipe', 'pipe', 'pipe'], timeout: 35000 }
    ).toString().trim();

    const lines = result.split('\n');
    const httpCode = lines[lines.length - 1];
    const body = lines.slice(0, -1).join('\n');

    if (httpCode === '200') {
      const resp = JSON.parse(body);
      console.log(`  -> Submitted ${records.length} records as ${resp.login || '?'}`);
      return true;
    }
    console.error(`  -> Error: HTTP ${httpCode}: ${body}`);
    return false;
  } catch (e) {
    console.error(`  -> Error: ${e.message}`);
    return false;
  }
}

// ── Print Report ─────────────────────────────────────────────────
function printReport(tool, daily, count) {
  if (!daily.length) return;
  const tS = daily.reduce((s, d) => s + d.sessions, 0);
  const tR = daily.reduce((s, d) => s + d.requests, 0);
  const tI = daily.reduce((s, d) => s + d.input_tokens, 0);
  const tO = daily.reduce((s, d) => s + d.output_tokens, 0);
  const tT = tI + tO;

  console.log(`\n${'='.repeat(76)}`);
  console.log(`  ${tool}  |  ${count} files  |  ${daily[0].day} ~ ${daily[daily.length - 1].day}`);
  console.log('='.repeat(76));
  console.log(`${'Day'.padEnd(14)} ${'Sess'.padStart(6)} ${'Req'.padStart(8)} ${'Input'.padStart(14)} ${'Output'.padStart(12)} ${'Total'.padStart(14)}`);
  console.log('-'.repeat(76));
  for (const d of daily) {
    console.log(`${d.day.padEnd(14)} ${String(d.sessions).padStart(6)} ${String(d.requests).padStart(8)} ${fmt(d.input_tokens).padStart(14)} ${fmt(d.output_tokens).padStart(12)} ${fmt(d.total_tokens).padStart(14)}`);
  }
  console.log('-'.repeat(76));
  console.log(`${'Total'.padEnd(14)} ${String(tS).padStart(6)} ${String(tR).padStart(8)} ${fmt(tI).padStart(14)} ${fmt(tO).padStart(12)} ${fmt(tT).padStart(14)}`);

  // Models
  const allModels = {};
  for (const d of daily) {
    for (const [m, s] of Object.entries(d.models)) {
      if (!allModels[m]) allModels[m] = { requests: 0, tokens: 0 };
      allModels[m].requests += s.requests;
      allModels[m].tokens += s.tokens;
    }
  }
  console.log('\nModels:');
  Object.entries(allModels).sort((a, b) => b[1].tokens - a[1].tokens)
    .forEach(([m, s]) => console.log(`  ${m}: ${s.requests} req, ${fmt(s.tokens)} tokens`));
}

// ── Main ──────────────────────────────────────────────────────────
const wm = loadWatermarks();
const yday = yesterday();
const results = {};

const toolsToScan = [];
if (!flags.tool || flags.tool === 'claude-code') {
  const since = flags.full ? null : wm['claude-code'] || null;
  toolsToScan.push({ tool: 'claude-code', since, until: yday });
}
if (!flags.tool || flags.tool === 'codex') {
  const since = flags.full ? null : wm['codex'] || null;
  toolsToScan.push({ tool: 'codex', since, until: yday });
}
if (!flags.tool || flags.tool === 'copilot-cli') {
  const since = flags.full ? null : wm['copilot-cli'] || null;
  toolsToScan.push({ tool: 'copilot-cli', since, until: yday });
}

if (flags.days) {
  const cutoff = new Date(); cutoff.setDate(cutoff.getDate() - flags.days);
  const cutoffStr = cutoff.toISOString().split('T')[0];
  for (const t of toolsToScan) {
    if (!t.since || cutoffStr > t.since) t.since = cutoffStr;
  }
}

for (const { tool, since, until } of toolsToScan) {
  if (since) console.log(`[${tool}] Scanning ${since} ~ ${until}`);
  else console.log(`[${tool}] Scanning all history up to ${until}`);

  const { requests, count } = tool === 'claude-code'
    ? scanClaudeCode(since, until)
    : tool === 'codex'
    ? scanCodex(since, until)
    : scanCopilotCli(since, until);

  if (requests.length > 0) {
    results[tool] = { daily: aggregate(requests), count };
  } else {
    console.log(`[${tool}] No new data.`);
  }
}

if (Object.keys(results).length === 0) {
  console.log('\nNo new data to process.');
  process.exit(0);
}

// Output
if (flags.json) {
  const out = {};
  for (const [t, r] of Object.entries(results)) out[t] = r.daily;
  console.log(JSON.stringify(out, null, 2));
} else {
  for (const [tool, { daily, count }] of Object.entries(results)) {
    printReport(tool, daily, count);
  }
  if (Object.keys(results).length > 1) {
    const total = Object.values(results).reduce((s, r) => s + r.daily.reduce((ss, d) => ss + d.total_tokens, 0), 0);
    console.log(`\nAll tools: ${fmt(total)} tokens`);
  }
}

// Submit
if (flags.submit) {
  console.log('\n--- Submitting to Pulse API (replace mode) ---');
  let allOk = true;
  for (const [tool, { daily }] of Object.entries(results)) {
    if (!submitToApi(tool, daily)) allOk = false;
  }
  if (allOk) {
    for (const { tool } of toolsToScan) {
      if (results[tool]) wm[tool] = yday;
    }
    saveWatermarks(wm);
    console.log(`\nWatermark updated to ${yday}.`);
  } else {
    console.error('\nSome submissions failed. Watermark NOT updated.');
  }
}
