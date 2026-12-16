// Menu screens for the "Silent Dust" UI (docs/ui-design.md §7): title, how to play, pause.
// A stack: open() pushes, back() pops, only the top screen takes keys. Every screen opens with
// a button selected; ↑↓ (or W/S) move, Enter/Space confirm, Esc goes back (pause: resume).
// Words sit sunk in the fog; the selected one clears and gets a faint warm brush stroke.
// Behind the card: dust drifting through a soft warm light (motes.js), kept across redraws.

import { addMotes } from './motes.js';

const KEYS =
  '<dl class="scr-keys">' +
  '<dt><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd></dt><dd>Move</dd>' +
  '<dt><kbd class="wide">Shift</kbd></dt><dd>Dash</dd>' +
  '<dt><kbd>↑</kbd><kbd>→</kbd><kbd>↓</kbd><kbd>←</kbd></dt><dd>Beat attack · 3 beats in a row = combo</dd>' +
  '<dt><kbd>Q</kbd><kbd>E</kbd></dt><dd>Switch instrument</dd>' +
  '<dt><kbd>Esc</kbd></dt><dd>Pause</dd>' +
  '</dl>';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/**
 * actions: { start(), resume(), restart(), quit() }  label(): { title, sub } of the current zone
 */
export function createScreens(root, actions, label = () => ({ title: '', sub: '' })) {
  const el = document.createElement('div');
  el.id = 'screen';
  el.hidden = true;
  el.innerHTML = '<div class="scr-host"></div>';
  const host = el.firstElementChild;
  root.appendChild(el);
  addMotes(host, { n: 40, warm: true, rise: 14, size: [3, 9], pad: 120 });

  const SCREENS = {
    title: {
      cls: 'title',
      body: () =>
        '<h1 class="scr-logo">Last Sound</h1><p class="scr-tag">The city went silent. Play it back.</p>',
      items: [
        ['Start', () => { closeAll(); actions.start(); }],
        ['How to play', () => open('howto')],
      ],
      onEsc: null,
    },
    howto: {
      cls: 'howto',
      body: () => '<div class="scr-sub">Last Sound</div><h2 class="scr-head">How to play</h2>' + KEYS,
      items: [['Back', () => back()]],
      onEsc: () => back(),
    },
    pause: {
      cls: 'pause',
      body: () => {
        const z = label();
        return `<div class="scr-sub">${esc(z.sub)}${z.sub && z.title ? ' · ' : ''}${esc(z.title)}</div>` +
          '<h2 class="scr-head">Paused</h2>';
      },
      items: [
        ['Resume', () => { closeAll(); actions.resume(); }],
        ['Restart stage', () => { closeAll(); actions.restart(); }],
        ['Quit to title', () => { stack.length = 0; actions.quit(); open('title'); }],
      ],
      foot: KEYS,
      onEsc: () => { closeAll(); actions.resume(); },
    },
  };

  const stack = []; // [{ name, sel }]
  const top = () => stack[stack.length - 1];

  function render() {
    const t = top();
    el.hidden = !t;
    if (!t) return;
    const s = SCREENS[t.name];
    el.className = s.cls;
    host.innerHTML =
      `<div class="scr-card">${s.body()}<nav class="scr-menu">` +
      s.items.map(([text], i) =>
        `<button type="button" data-i="${i}" class="${i === t.sel ? 'sel' : ''}">${esc(text)}</button>`).join('') +
      `</nav>${s.foot ?? ''}</div>`;
  }

  function select(i) {
    const t = top();
    const n = SCREENS[t.name].items.length;
    t.sel = (i + n) % n;
    el.querySelectorAll('.scr-menu button').forEach((b, k) => b.classList.toggle('sel', k === t.sel));
  }

  function open(name) {
    stack.push({ name, sel: 0 });
    render();
  }
  function back() {
    stack.pop();
    render();
  }
  function closeAll() {
    stack.length = 0;
    render();
  }

  el.addEventListener('pointermove', (e) => {
    const b = e.target.closest('button[data-i]');
    if (b && top() && Number(b.dataset.i) !== top().sel) select(Number(b.dataset.i));
  });
  el.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-i]');
    if (b && top()) SCREENS[top().name].items[Number(b.dataset.i)][1]();
  });

  return {
    open,
    closeAll,
    get isOpen() { return stack.length > 0; },
    get top() { return top()?.name ?? null; },

    /** Keys while a screen is open. Returns true when the key was used. */
    handleKey(e) {
      const t = top();
      if (!t) return false;
      const s = SCREENS[t.name];
      switch (e.code) {
        case 'ArrowUp': case 'KeyW': select(t.sel - 1); break;
        case 'ArrowDown': case 'KeyS': select(t.sel + 1); break;
        case 'Enter': case 'Space': case 'NumpadEnter': s.items[t.sel][1](); break;
        case 'Escape': s.onEsc?.(); break;
        default: return false;
      }
      e.preventDefault();
      return true;
    },
  };
}
