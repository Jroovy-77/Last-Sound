// Stage checkpoint in localStorage: written when a new stage is entered, read by "Continue".
const KEY = 'lastsound.save';

export function readSave() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || 'null');
    return s && typeof s.zone === 'string' ? s : null;
  } catch { return null; }
}

export function writeSave(data) {
  try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* private mode: no save */ }
}

export function clearSave() {
  try { localStorage.removeItem(KEY); } catch { /* private mode */ }
}
