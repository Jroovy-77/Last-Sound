// Export this repo's AI coding sessions (Claude Code, Codex) into ai-logs/*.txt.
// Usage (from the project root):
//   node scripts/export-claude-sessions.mjs --dry      # show what would change
//   node scripts/export-claude-sessions.mjs            # write stale/missing logs
//   node scripts/export-claude-sessions.mjs --all      # rewrite every log
// Only sessions whose working folder is inside this repo (or a worktree of it) are read.
// API keys and tokens are replaced with [REDACTED].
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const args = new Set(process.argv.slice(2));
const DRY = args.has('--dry');
const ALL = args.has('--all');
const ACCOUNT_LABEL = { kit: 'Starter Kit token (Bedrock)', personal: 'Personal account' };
// session id prefix -> existing log file that has no "Session ID:" header
const OVERRIDES = { '30c3a803': 'claude-kit-1216-01.txt' };

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const logsDir = path.join(root, 'ai-logs');
const backupDir = path.join(root, 'scripts', 'ai-logs-original-exports');
fs.mkdirSync(logsDir, { recursive: true });

const SECRETS = [
  /ABSK[A-Za-z0-9+/=_-]{8,}/g,
  /((?:X-Amz-Signature|X-Amz-Security-Token)=)[A-Za-z0-9%+\/=_-]{16,}/g,
  /(AWS_BEARER_TOKEN_BEDROCK\s*[=:]\s*)\S+/g,
  /(?:AKIA|ASIA)[0-9A-Z]{16}/g,
  /(?<![A-Za-z0-9])sk-[A-Za-z0-9_-]{20,}/g,
  /(?<![A-Za-z0-9])sk_[A-Za-z0-9]{24,}/g,
  /(?<![A-Za-z0-9])(?:tsk|tcli)_[A-Za-z0-9_-]{10,}/g,
  /gh[pousr]_[A-Za-z0-9]{20,}/g,
  /github_pat_[A-Za-z0-9_]{20,}/g,
  /AIza[0-9A-Za-z_-]{30,}/g,
  /(?<![A-Za-z0-9])AQ\.[A-Za-z0-9_-]{30,}/g,
  /eyJ[A-Za-z0-9_-]{15,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g,
];
const redact = (s) => SECRETS.reduce((t, re) => t.replace(re, (m, p1) => (typeof p1 === 'string' ? p1 + '[REDACTED]' : '[REDACTED]')), s);
const clip = (s, n) => (s.length > n ? s.slice(0, n) + `… [ตัด ${s.length - n} ตัวอักษร]` : s);
// redact before clipping so that a cut never leaves half a key behind
const safeClip = (s) => clip(redact(String(s ?? '')), 1500);

const norm = (p) => path.resolve(p).replace(/[\\/]+$/, '').toLowerCase();
const ROOT = norm(root);
const inRepo = (cwd) => !!cwd && (norm(cwd) === ROOT || norm(cwd).startsWith(ROOT + path.sep));

const readLines = (file) => fs.readFileSync(file, 'utf8').split('\n').flatMap((l) => {
  if (!l.trim()) return [];
  try { return [JSON.parse(l)]; } catch { return []; }
});
const walk = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
  (e.isDirectory() ? walk(path.join(dir, e.name)) : e.name.endsWith('.jsonl') ? [path.join(dir, e.name)] : [])) : []);
const times = (list) => list.map((o) => Date.parse(o.timestamp)).filter(Number.isFinite);

function blockText(c) {
  if (typeof c === 'string') return redact(c);
  if (!Array.isArray(c)) return '';
  return c.map((b) => {
    if (b.type === 'text') return redact(b.text);
    if (b.type === 'tool_use') return `[tool_use ${b.name}] ${safeClip(JSON.stringify(b.input))}`;
    if (b.type === 'tool_result') {
      const t = typeof b.content === 'string' ? b.content : blockText(b.content);
      return `[tool_result] ${safeClip(t)}`;
    }
    return ''; // thinking / images omitted
  }).filter(Boolean).join('\n');
}

const entry = (role, ts, text) => `\n=== ${role}${ts ? ' ' + ts : ''} ===\n${text}\n`;

function claudeBody(lines) {
  return lines.filter((o) => o.type === 'user' || o.type === 'assistant').map((o) => {
    const text = blockText(o.message?.content).trim();
    return text ? entry(o.type === 'user' ? 'USER' : 'ASSISTANT', o.timestamp, text) : '';
  }).join('');
}

// Which account answered: Bedrock (Starter Kit) replies have "msg_bdrk_" ids.
function accounts(lines) {
  const n = { kit: 0, personal: 0 };
  for (const o of lines) {
    const m = o.message;
    if (o.type !== 'assistant' || !m || m.model === '<synthetic>' || o.isApiErrorMessage) continue;
    if (/^msg_bdrk_/.test(m.id || '') || /anthropic\.|^arn:aws/.test(m.model || '')) n.kit++;
    else n.personal++;
  }
  return n;
}

function claudeSessions() {
  const projectsDir = path.join(os.homedir(), '.claude', 'projects');
  if (!fs.existsSync(projectsDir)) return [];
  const enc = root.replace(/[^A-Za-z0-9]/g, '-').toLowerCase();
  const dirs = fs.readdirSync(projectsDir).filter((d) => {
    const l = d.toLowerCase();
    return l === enc || l.startsWith(enc + '-') || /last-sound(--claude-worktrees-.*)?$/.test(l);
  });
  const sessions = new Map(); // id -> { main: [], subs: [] }
  const get = (id) => sessions.get(id) || sessions.set(id, { main: [], subs: [] }).get(id);
  for (const d of dirs) {
    const dir = path.join(projectsDir, d);
    for (const file of walk(dir)) {
      const lines = readLines(file);
      const cwd = lines.find((o) => o.cwd)?.cwd;
      if (!inRepo(cwd) && !/claude-worktrees/i.test(d)) continue;
      const rel = path.relative(dir, file).split(path.sep);
      const base = path.basename(file, '.jsonl');
      if (rel.includes('subagents')) get(rel[0]).subs.push({ name: base, lines });
      else if (base.startsWith('agent-')) get(lines.find((o) => o.sessionId)?.sessionId || base).subs.push({ name: base, lines });
      else get(base).main.push(...lines);
    }
  }
  return [...sessions].map(([id, s]) => {
    const all = [...s.main, ...s.subs.flatMap((a) => a.lines)];
    const titles = s.main.filter((o) => ['custom-title', 'ai-title', 'summary'].includes(o.type));
    const pick = (type) => titles.filter((o) => o.type === type).pop();
    const title = pick('custom-title')?.customTitle || pick('ai-title')?.aiTitle || pick('summary')?.summary || pick('custom-title')?.title || id;
    const n = accounts(all);
    const body = claudeBody(s.main) + s.subs.map((a) => {
      const b = claudeBody(a.lines);
      return b ? `\n\n########## SUBAGENT ${a.name} ##########\n${b}` : '';
    }).join('');
    const account = n.kit >= n.personal ? 'kit' : 'personal';
    const label = n.kit && n.personal ? `${ACCOUNT_LABEL.kit} ${n.kit} replies + ${ACCOUNT_LABEL.personal} ${n.personal} replies` : ACCOUNT_LABEL[account];
    const ts = times(all);
    return { tool: 'claude', id, title, account, label, body, replies: n.kit + n.personal, first: ts.reduce((a, b) => Math.min(a, b), Infinity), last: ts.reduce((a, b) => Math.max(a, b), 0) };
  });
}

function codexSessions() {
  return walk(path.join(os.homedir(), '.codex', 'sessions')).flatMap((file) => {
    const lines = readLines(file);
    const meta = lines.find((o) => o.type === 'session_meta')?.payload;
    if (!meta || !inRepo(meta.cwd)) return [];
    let replies = 0; let title = '';
    const body = lines.filter((o) => o.type === 'response_item').map((o) => {
      const p = o.payload || {};
      if (p.type === 'message' && (p.role === 'user' || p.role === 'assistant')) {
        const text = redact((p.content || []).map((c) => c.text || '').join('\n')).trim();
        if (!text || /^<(environment_context|user_instructions|permissions)/.test(text)) return '';
        if (p.role === 'assistant') replies++; else title = title || text.split('\n')[0].slice(0, 60);
        return entry(p.role.toUpperCase(), o.timestamp, text);
      }
      if (p.type === 'function_call' || p.type === 'custom_tool_call') return entry('ASSISTANT', o.timestamp, `[tool_use ${p.name}] ${safeClip(p.arguments ?? p.input)}`);
      if (p.type === 'function_call_output' || p.type === 'custom_tool_call_output') return entry('USER', o.timestamp, `[tool_result] ${safeClip(typeof p.output === 'string' ? p.output : JSON.stringify(p.output))}`);
      return '';
    }).join('');
    const ts = times(lines);
    return [{ tool: 'codex', id: meta.id || path.basename(file, '.jsonl'), title: title || path.basename(file), account: 'personal', label: ACCOUNT_LABEL.personal, body, replies, first: ts.reduce((a, b) => Math.min(a, b), Infinity), last: ts.reduce((a, b) => Math.max(a, b), 0) }];
  });
}

const existing = fs.readdirSync(logsDir).filter((f) => /^(claude|codex)-.*\.txt$/.test(f));
const idToFile = {};
for (const f of existing) {
  const m = fs.readFileSync(path.join(logsDir, f), 'utf8').slice(0, 600).match(/Session ID:\s*([0-9a-f-]{36})/);
  if (m) idToFile[m[1]] = f;
}
let next = Math.max(0, ...existing.map((f) => +(f.match(/-(\d+)\.txt$/)?.[1] ?? 0))) + 1;
const mmdd = (t) => { const d = new Date(t); return String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0'); };
// newest message already in a log file (falls back to the file time for /export-style files)
const loggedUntil = (file) => {
  const found = [...fs.readFileSync(file, 'utf8').matchAll(/^=== (?:USER|ASSISTANT) (\S+Z) ===/gm)].map((m) => Date.parse(m[1]));
  return found.length ? found.reduce((a, b) => Math.max(a, b), 0) : fs.statSync(file).mtimeMs - 60000;
};

const sessions = [...claudeSessions(), ...codexSessions()].sort((a, b) => a.first - b.first);
if (!sessions.length) console.log('ไม่พบ session ของ repo นี้บนเครื่องนี้:', root);
let written = 0; let skipped = 0;
for (const s of sessions) {
  const short = s.id.slice(0, 8);
  if (!s.body || !s.replies) { skipped++; console.log(`SKIP (ไม่มีคำตอบจาก AI)  ${short}  ${redact(s.title)}`); continue; }
  let name = idToFile[s.id] || (s.tool === 'claude' && OVERRIDES[short]);
  const isNew = !name;
  if (isNew) name = `${s.tool}-${s.account}-${mmdd(s.first)}-${String(next++).padStart(2, '0')}.txt`;
  const target = path.join(logsDir, name);
  const exists = fs.existsSync(target);
  const stale = isNew || ALL || !exists || s.last > loggedUntil(target);
  console.log(`${stale ? (DRY ? 'WOULD WRITE' : 'WRITE') : 'ok (up to date)'}  ${name}  <- ${short}  [${s.label}]  ${redact(s.title)}`);
  if (!stale || DRY) continue;
  if (exists) { // keep the first version of a log outside ai-logs/; never overwrite that copy
    fs.mkdirSync(backupDir, { recursive: true });
    const bak = path.join(backupDir, name);
    if (!fs.existsSync(bak)) fs.copyFileSync(target, bak);
  }
  const tool = s.tool === 'claude' ? 'Claude Code' : 'Codex';
  const head = `${tool} session export (rebuilt from local transcript)\nSession: ${s.title}\nSession ID: ${s.id}\nAccount: ${s.label}\n${'='.repeat(60)}\n`;
  fs.writeFileSync(target, redact(head) + s.body, 'utf8');
  written++;
}

const leaks = fs.readdirSync(logsDir).filter((f) => /ABSK[A-Za-z0-9+/=_-]{8,}/.test(fs.readFileSync(path.join(logsDir, f), 'utf8')));
console.log(`\nพบ ${sessions.length} session, เขียน ${written} ไฟล์, ข้าม ${skipped}`);
console.log(leaks.length ? `คำเตือน: ยังมี token ใน ${leaks.join(', ')}` : 'ตรวจ ABSK ใน ai-logs/: ไม่พบ');
