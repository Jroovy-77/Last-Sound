// Turns Bedrock off for Claude Code by removing the Bedrock keys from ~/.claude/settings.json "env".
// A backup copy (it still contains the Kit key) is kept next to the file, so you can restore it later.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const file = path.join(os.homedir(), '.claude', 'settings.json');
if (!fs.existsSync(file)) { console.log('ไม่พบ', file); process.exit(0); }
const raw = fs.readFileSync(file, 'utf8');
const cfg = JSON.parse(raw.replace(/^﻿/, ''));
const env = cfg.env && typeof cfg.env === 'object' ? cfg.env : {};
const removed = Object.keys(env).filter((k) =>
  /BEDROCK/i.test(k) || k === 'ANTHROPIC_DEFAULT_OPUS_MODEL' || k === 'ANTHROPIC_DEFAULT_SONNET_MODEL' ||
  k === 'ANTHROPIC_DEFAULT_HAIKU_MODEL' || /anthropic\.claude|^arn:aws/i.test(String(env[k])));
if (!removed.length) { console.log('ไม่มีค่า Bedrock ใน settings.json แล้ว (ไม่ได้แก้อะไร)'); process.exit(0); }

const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const backup = `${file}.bedrock-backup-${stamp}`;
fs.copyFileSync(file, backup);
for (const k of removed) delete cfg.env[k];
if (!Object.keys(cfg.env).length) delete cfg.env;
fs.writeFileSync(file, JSON.stringify(cfg, null, 2) + '\n', 'utf8');
console.log('ลบออกจาก env แล้ว:', removed.join(', '));
console.log('สำรองไฟล์เดิมไว้ที่:', backup);
const m = String(cfg.model || '');
if (/anthropic\.|^arn:aws/i.test(m)) console.log('คำเตือน: "model" ยังชี้ไปรุ่นของ Bedrock — ใช้ /model เปลี่ยนใน Claude Code');
