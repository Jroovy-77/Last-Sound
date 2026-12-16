// Re-export Claude Code sessions (.jsonl in ~/.claude/projects) into ai-logs/*.txt.
// Usage (from the project root):
//   node scripts/export-claude-sessions.mjs --dry      # show what would change
//   node scripts/export-claude-sessions.mjs            # write stale/missing logs
//   node scripts/export-claude-sessions.mjs --all      # rewrite every log
// Tokens (ABSK..., AWS_BEARER_TOKEN_BEDROCK=..., sk-..., tsk_..., ghp_...) are replaced with [REDACTED].
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const args = new Set(process.argv.slice(2));
const DRY = args.has('--dry');
const ALL = args.has('--all');
const ACCOUNT = 'Starter Kit token (Bedrock)';
// session id prefix -> existing log file that has no "Session ID:" header
const OVERRIDES = { '30c3a803': 'claude-kit-1216-01.txt' };

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const logsDir = path.join(root, 'ai-logs');
const projectsDir = path.join(os.homedir(), '.claude', 'projects');
const projDir = fs.readdirSync(projectsDir).map((d) => path.join(projectsDir, d))
  .find((d) => /Last-Sound$/.test(d) && fs.statSync(d).isDirectory());
if (!projDir) { console.error('ไม่พบโฟลเดอร์ session ใน', projectsDir); process.exit(1); }
fs.mkdirSync(logsDir, { recursive: true });

const SECRETS = [
  /ABSK[A-Za-z0-9+/=_-]{8,}/g,
  /(AWS_BEARER_TOKEN_BEDROCK\s*[=:]\s*)\S+/g,
  /AKIA[0-9A-Z]{16}/g,
  /sk-[A-Za-z0-9_-]{20,}/g,
  /tsk_[A-Za-z0-9]{10,}/g,
  /gh[pousr]_[A-Za-z0-9]{20,}/g,
];
const redact = (s) => SECRETS.reduce((t, re) => t.replace(re, (m, p1) => (typeof p1 === 'string' ? p1 + '[REDACTED]' : '[REDACTED]')), s);
const clip = (s, n) => (s.length > n ? s.slice(0, n) + `… [ตัด ${s.length - n} ตัวอักษร]` : s);

function blockText(c) {
  if (typeof c === 'string') return c;
  if (!Array.isArray(c)) return '';
  return c.map((b) => {
    if (b.type === 'text') return b.text;
    if (b.type === 'tool_use') return `[tool_use ${b.name}] ${clip(JSON.stringify(b.input), 1500)}`;
    if (b.type === 'tool_result') {
      const t = typeof b.content === 'string' ? b.content : blockText(b.content);
      return `[tool_result] ${clip(t, 1500)}`;
    }
    return ''; // thinking / images omitted
  }).filter(Boolean).join('\n');
}

function convert(file) {
  const out = []; let last = 0; let title = '';
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    if (!line.trim()) continue;
    let o; try { o = JSON.parse(line); } catch { continue; }
    if (o.type === 'summary' || o.type === 'ai-title' || o.type === 'custom-title') title = o.summary || o.title || o.aiTitle || o.customTitle || title;
    if (o.type !== 'user' && o.type !== 'assistant') continue;
    const text = blockText(o.message?.content).trim();
    if (!text) continue;
    const ts = o.timestamp ? Date.parse(o.timestamp) : 0; last = Math.max(last, ts);
    out.push(`\n=== ${o.type === 'user' ? 'USER' : 'ASSISTANT'}${o.timestamp ? ' ' + o.timestamp : ''} ===\n${text}\n`);
  }
  return { body: out.join(''), last, title };
}

const existing = fs.readdirSync(logsDir).filter((f) => /^claude-.*\.txt$/.test(f));
const idToFile = {};
for (const f of existing) {
  const m = fs.readFileSync(path.join(logsDir, f), 'utf8').slice(0, 600).match(/Session ID:\s*([0-9a-f-]{36})/);
  if (m) idToFile[m[1]] = f;
}
let next = Math.max(0, ...existing.map((f) => +(f.match(/-(\d+)\.txt$/)?.[1] ?? 0))) + 1;

for (const jf of fs.readdirSync(projDir).filter((f) => f.endsWith('.jsonl')).sort()) {
  const id = jf.replace('.jsonl', '');
  const { body, last, title } = convert(path.join(projDir, jf));
  if (!body) continue;
  let name = idToFile[id] || OVERRIDES[id.slice(0, 8)];
  const isNew = !name;
  if (isNew) name = `claude-kit-1217-${String(next++).padStart(2, '0')}.txt`;
  const target = path.join(logsDir, name);
  const exportedAt = fs.existsSync(target) ? fs.statSync(target).mtimeMs : 0;
  const stale = isNew || ALL || last > exportedAt - 60000;
  console.log(`${stale ? (DRY ? 'WOULD WRITE' : 'WRITE') : 'ok (up to date)'}  ${name}  <- ${id.slice(0, 8)}  last msg ${last ? new Date(last).toISOString() : '-'}`);
  if (!stale || DRY) continue;
  const head = `Claude Code session export (rebuilt from local transcript)\nSession: ${title || id}\nSession ID: ${id}\nAccount: ${ACCOUNT}\n${'='.repeat(60)}\n`;
  if (exportedAt) { // keep the original /export file outside ai-logs/ before replacing it
    const bak = path.join(root, 'scripts', 'ai-logs-original-exports');
    fs.mkdirSync(bak, { recursive: true });
    fs.copyFileSync(target, path.join(bak, name));
  }
  fs.writeFileSync(target, redact(head + body), 'utf8');
}
console.log('\nเสร็จ — ตรวจ token: grep -rn "ABSK" ai-logs/   แล้วค่อย git add ai-logs/ && git commit');
