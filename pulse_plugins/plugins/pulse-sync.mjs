#!/usr/bin/env node
/**
 * pulse-sync.mjs — Cross-platform buffer sync (Node.js, no dependencies).
 *
 * Reads ~/.pulse/buffer.jsonl, aggregates by day+tool, submits to Pulse API.
 * Auth via `gh auth token`.
 *
 * Usage:
 *   node pulse-sync.mjs              # sync and clear buffer
 *   node pulse-sync.mjs --dry-run    # preview without submitting
 */

import { readFileSync, writeFileSync, existsSync } from 'fs';
import { join } from 'path';
import { homedir, hostname } from 'os';
import { execSync } from 'child_process';

const PULSE_DIR = join(homedir(), '.pulse');
const CONFIG_FILE = join(PULSE_DIR, 'config');
const BUFFER_FILE = join(PULSE_DIR, 'buffer.jsonl');
const dryRun = process.argv.includes('--dry-run');

// Get GitHub token
let token;
try { token = execSync('gh auth token', { stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim(); }
catch { console.error('Error: gh auth token failed. Run "gh auth login" first.'); process.exit(1); }

// Load API URL
let apiUrl = 'https://pulse.onewo.com';
try {
  const cfg = readFileSync(CONFIG_FILE, 'utf-8');
  const m = cfg.match(/PULSE_API_URL=(.+)/);
  if (m) apiUrl = m[1].trim();
} catch {}

// Read buffer
if (!existsSync(BUFFER_FILE)) { console.log('Nothing to sync.'); process.exit(0); }
const content = readFileSync(BUFFER_FILE, 'utf-8').trim();
if (!content) { console.log('Nothing to sync.'); process.exit(0); }

const events = [];
for (const line of content.split('\n')) {
  if (!line.trim()) continue;
  try { events.push(JSON.parse(line)); } catch {}
}
if (!events.length) { console.log('No valid events in buffer.'); process.exit(0); }

// Aggregate by day + tool
const groups = {};
for (const e of events) {
  const tool = e.tool, ts = e.ts;
  if (!tool || !ts) continue;
  const day = ts.slice(0, 10);
  const key = `${day}:${tool}`;
  if (!groups[key]) groups[key] = { sessions: 0, requests: 0, input_tokens: 0, output_tokens: 0 };
  const g = groups[key];
  if (e.new_session || e.type === 'session_end') g.sessions++;
  if (e.type === 'request' || e.type === 'session_end') g.requests++;
  g.input_tokens += e.it || 0;
  g.output_tokens += e.ot || 0;
}

const records = [];
for (const [key, g] of Object.entries(groups)) {
  if (!g.sessions && !g.requests && !g.input_tokens) continue;
  const [day, tool] = key.split(':', 2);
  records.push({ tool, day, ...g });
}

if (!records.length) { console.log('No valid events in buffer.'); process.exit(0); }
console.log(`Aggregated ${records.length} record(s) from buffer.`);

const payload = JSON.stringify({ records, machine_id: hostname() });

if (dryRun) { console.log('--- Dry run ---\n' + JSON.stringify(JSON.parse(payload), null, 2)); process.exit(0); }

// Submit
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
    console.log(`Synced ${resp.upserted || 0} record(s) as ${resp.login || '?'}.`);
    writeFileSync(BUFFER_FILE, '');
  } else {
    console.error(`Error: HTTP ${httpCode}: ${body}`);
    process.exit(1);
  }
} catch (e) {
  console.error(`Error: ${e.message}`);
  process.exit(1);
}
