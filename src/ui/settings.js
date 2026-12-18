// Player settings, kept in localStorage so they survive a reload. Defaults below.
//   music, sfx  0..1 volume      shake  camera shake on hits / casts      motion  UI pops and pulses
//   glow  soft bloom round lights and skills (fx/bloom.js)

const KEY = 'lastsound.settings';
const DEFAULTS = { music: 0.8, sfx: 0.9, shake: true, motion: true, glow: true };

export function loadSettings() {
  let saved = {};
  try {
    saved = JSON.parse(localStorage.getItem(KEY) || '{}') || {};
  } catch {
    saved = {};
  }
  const s = { ...DEFAULTS };
  for (const k of Object.keys(DEFAULTS)) if (typeof saved[k] === typeof DEFAULTS[k]) s[k] = saved[k];
  return s;
}

export function saveSettings(s) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // private mode / storage full: settings just last for this session
  }
}
