// Menu screens for the "Silent Dust" UI (docs/ui-design.md §7): title, how to play, settings,
// pause, quit confirm. A stack: open() pushes, back() pops, only the top screen takes keys. Every
// screen opens with its first item selected; ↑↓ (or W/S) move, ←→ (A/D) change a setting,
// Enter/Space confirm, Esc goes back (pause: resume).
// Words sit sunk in the fog; the selected one clears and a warm light glows behind it.
// Behind the card: dust drifting through a soft warm light (motes.js), kept across redraws.
// All the fog and light are baked canvas sprites (hazeArt.js): no CSS filters.

import { addMotes } from './motes.js';
import { menuFog, ember, titleBack } from './hazeArt.js';
import { skillIcon, patternIcon } from './icons.js';
import { COMBO_ORDER, SKILLS, SPECIALS, INSTRUMENT_INFO, BAND_BONUS, CHARGE } from '../config.js';
import { patternOf, PATTERN_NAME, describe, tagsOf, skillStats, KEYWORDS } from './cardInfo.js';

const KEYS =
  '<dl class="scr-keys">' +
  '<dt><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd></dt><dd>Move</dd>' +
  '<dt><kbd class="wide">Shift</kbd></dt><dd>Dash</dd>' +
  '<dt><kbd>↑</kbd><kbd>→</kbd><kbd>↓</kbd><kbd>←</kbd></dt><dd>Beat attack · 3 beats in a row = combo</dd>' +
  (CHARGE.enabled ? '<dt><kbd class="wide">Space</kbd></dt><dd>Hold to charge a heavy attack · let go on the flash = PERFECT</dd>' : '') +
  '<dt><kbd>Q</kbd><kbd>E</kbd></dt><dd>Switch instrument</dd>' +
  '<dt><kbd>Esc</kbd></dt><dd>Pause</dd>' +
  '</dl>';
const NAV = '<p class="scr-nav"><kbd>↑</kbd><kbd>↓</kbd> select · <kbd class="wide">Enter</kbd> confirm</p>';
const ARROW = { C: '↑', G: '→', Am: '↓', F: '←' };
const UI_COLOR = { guitar: '#d9a35b', drum: '#c0645a', flute: '#8fb4c4' }; // muted, as on the cards

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/**
 * actions:  { start(), resume(), restart(), quit(), sound(kind: 'move'|'ok'|'back'), changed(settings) }
 * label():  { title, sub } of the current zone
 * info():   { hearts, maxHearts, combos: [{ id, name, keys, level }], instrument, owned } for the pause
 *           card and the Combo Book
 * settings: { music, sfx, shake, motion } (settings.js); edited in place, then actions.changed()
 */
export function createScreens(root, actions, label = () => ({ title: '', sub: '' }), info = null, settings = null) {
  const el = document.createElement('div');
  el.id = 'screen';
  el.hidden = true;
  el.innerHTML = '<div class="scr-veil"></div><div class="scr-host"></div>';
  const host = el.lastElementChild;
  root.appendChild(el);
  el.style.setProperty('--menu-fog', menuFog());
  el.style.setProperty('--menu-glow', ember(true, 2));
  el.style.setProperty('--title-back', titleBack());
  el.style.setProperty('--lit', ember(true, 0));
  el.style.setProperty('--ash', ember(false, 0));
  addMotes(host, { n: 40, warm: true, rise: 14, size: [3, 9], pad: 120 });

  const sound = (k) => actions.sound?.(k);
  const pct = (v) => `<span class="scr-bar">${'<i class="on"></i>'.repeat(Math.round(v * 10))}${'<i></i>'.repeat(10 - Math.round(v * 10))}</span>`;
  const range = (key, text) => ({
    text: () => `<span class="scr-lbl">${text}</span>${pct(settings[key])}`,
    adjust: (d) => { settings[key] = Math.round(Math.min(10, Math.max(0, settings[key] * 10 + d))) / 10; },
    run: (self) => self.adjust(settings[key] >= 1 ? -10 : 1),
  });
  const toggle = (key, text) => ({
    text: () => `<span class="scr-lbl">${text}</span><span class="scr-val">${settings[key] ? 'On' : 'Off'}</span>`,
    adjust: () => { settings[key] = !settings[key]; },
    run: (self) => self.adjust(),
  });
  const btn = (text, run) => ({ text: () => esc(text), run });

  const SCREENS = {
    title: {
      cls: 'title',
      body: () =>
        '<h1 class="scr-logo">Last Sound</h1><p class="scr-tag">The city went silent. Play it back.</p>',
      get items() {
        const saved = actions.hasSave?.();
        return [
          ...(saved ? [btn('Continue', () => { closeAll(); actions.continue(); })] : []),
          btn(saved ? 'New game' : 'Start', () => { closeAll(); actions.start(); }),
          btn('How to play', () => open('howto')),
          ...(settings ? [btn('Settings', () => open('settings'))] : []),
        ];
      },
      foot: () => NAV,
      onEsc: null,
    },
    howto: {
      cls: 'howto',
      body: () => '<div class="scr-sub">Last Sound</div><h2 class="scr-head">How to play</h2>' + KEYS,
      items: [btn('Back', () => back())],
      onEsc: () => back(),
    },
    settings: {
      cls: 'settings',
      body: () => '<div class="scr-sub">Last Sound</div><h2 class="scr-head">Settings</h2>',
      items: settings ? [
        range('music', 'Music'),
        range('sfx', 'Sound effects'),
        toggle('shake', 'Camera shake'),
        toggle('motion', 'UI motion'),
        toggle('glow', 'Glow'),
        btn('Back', () => back()),
      ] : [],
      foot: () => '<p class="scr-nav"><kbd>←</kbd><kbd>→</kbd> change · <kbd>Esc</kbd> back</p>',
      onEsc: () => back(),
    },
    pause: {
      cls: 'pause',
      body: () => {
        const z = label();
        return `<div class="scr-sub">${esc(z.sub)}${z.sub && z.title ? ' · ' : ''}${esc(z.title)}</div>` +
          '<h2 class="scr-head">Paused</h2>' + pauseInfo();
      },
      items: [
        btn('Resume', () => { closeAll(); actions.resume(); }),
        btn('Combo Book', () => open('songbook')),
        btn('Restart stage', () => { closeAll(); actions.restart(); }),
        ...(settings ? [btn('Settings', () => open('settings'))] : []),
        btn('Quit to title', () => open('quit')),
      ],
      foot: () => KEYS,
      onEsc: () => { closeAll(); actions.resume(); },
    },
    songbook: {
      cls: 'pause songbook',
      body: () => '<div class="scr-sub">Last Sound</div><h2 class="scr-head">Combo Book</h2>' + songCards(),
      items: [btn('Back', () => back())],
      onEsc: () => back(),
    },
    lose: {
      cls: 'pause lose',
      body: () => '<div class="scr-sub">Out of hearts</div><h2 class="scr-head">The last sound fades</h2>' +
        '<p class="scr-tag">The city falls silent again.</p>',
      items: [
        btn('Try again', () => { closeAll(); actions.restart(); }),
        btn('Quit to title', () => { stack.length = 0; actions.quit(); open('title'); }),
      ],
      onEsc: null,
    },
    quit: {
      cls: 'pause quit',
      body: () => '<div class="scr-sub">Quit to title</div><h2 class="scr-head">Leave?</h2>' +
        '<p class="scr-tag">Progress in this stage is lost.</p>',
      items: [
        btn('Stay', () => back()),
        btn('Leave', () => { stack.length = 0; actions.quit(); open('title'); }),
      ],
      onEsc: () => back(),
    },
  };

  /** Hearts left, as a reminder while paused. */
  function pauseInfo() {
    const d = info?.();
    if (!d) return '';
    const hearts = Array.from({ length: d.maxHearts }, (_, i) => `<i class="${i + 1 <= d.hearts ? 'on' : i < d.hearts ? 'half' : ''}"></i>`).join('');
    return `<div class="scr-info"><div class="scr-hearts" aria-label="Hearts ${d.hearts} of ${d.maxHearts}">${hearts}</div></div>`;
  }

  // ---- Combo Book (plan keepdetail-4-8/02): every skill in the game; one not learned yet is a black
  // card with a "?" (name and keys hidden). The one under the mouse / focus (or ← →) is explained on
  // the right, Hades style.
  let book = []; // ids in the book, in order
  let bookSel = 0;

  function bookIds(d) {
    const level = (id) => d.combos.find((c) => c.id === id)?.level ?? 0;
    return [...COMBO_ORDER, ...Object.keys(SPECIALS)].map((id) => ({ id, level: level(id) }));
  }

  /** The right-hand page: what the selected skill does, per instrument for a central combo. */
  function bookPage(id) {
    const d = info?.();
    if (!d || !SKILLS[id]) return '';
    const level = d.combos.find((c) => c.id === id)?.level ?? 0;
    const s = SKILLS[id];
    if (!level) { // not learned: only where to find it
      const where = SPECIALS[id]
        ? `A page of music for the ${esc(INSTRUMENT_INFO[SPECIALS[id].instrument].name)}: free a musician from a cage.`
        : 'Learn it from a level-up card when your Sound bar fills.';
      return '<div class="cb-head"><i class="noart unknown">?</i><div><b>???</b><small>Not found yet</small></div></div>' +
        `<p class="cb-where">${where}</p>`;
    }
    const insts = SPECIALS[id] ? [SPECIALS[id].instrument] : d.owned;
    const inst = insts.includes(d.instrument) ? d.instrument : insts[0];
    const stats = skillStats(id, Math.max(1, level), inst).map((r) => `<li>${r.label} <em>${r.text}</em></li>`).join('');
    const versions = insts.map((i) => {
      const pat = patternOf(id, i);
      const tags = tagsOf(id, i);
      return `<div class="cb-ver${i === inst ? ' held' : ''}" style="--c:${UI_COLOR[i]}"><h4>${esc(INSTRUMENT_INFO[i].name)}` +
        `<span class="cb-pat">${patternIcon(pat)}${PATTERN_NAME[pat]}</span></h4><p>${esc(describe(id, i))}</p>` +
        (tags.length ? `<span class="cb-tags">${tags.map((t) => `<i>${esc(t)}</i>`).join('')}</span>` : '') + '</div>';
    }).join('');
    const only = SPECIALS[id] ? ` · ${esc(INSTRUMENT_INFO[SPECIALS[id].instrument].name)} only` : '';
    return `<div class="cb-head">${skillIcon(id)}<div><b>${esc(s.name)}</b>` +
      `<small>Lv${level}${only}</small></div></div>` +
      `<div class="cb-keys">${s.keys.map((k) => `<kbd>${ARROW[k]}</kbd>`).join('')}</div>` +
      versions + `<ul class="cb-stats">${stats}</ul>`;
  }

  function songCards() {
    const d = info?.();
    if (!d) return '';
    const list = bookIds(d);
    book = list.map((b) => b.id);
    bookSel = Math.max(0, Math.min(bookSel, book.length - 1));
    const cards = list.map(({ id, level }, i) => (level
      ? `<li tabindex="0" data-book="${i}" class="${i === bookSel ? 'on' : ''}">` +
        `${skillIcon(id) || '<i class="noart">♪</i>'}<b>${esc(SKILLS[id].name)}</b>` +
        `<span class="k">${SKILLS[id].keys.map((k) => ARROW[k] ?? k).join(' ')}</span>` +
        `${level > 1 ? `<small>Lv${level}</small>` : ''}</li>`
      : `<li tabindex="0" data-book="${i}" class="unknown${i === bookSel ? ' on' : ''}" aria-label="Not found yet">` +
        '<i class="noart unknown">?</i></li>')).join('');
    const found = list.filter((b) => SPECIALS[b.id] && b.level > 0).length;
    const words = Object.entries(KEYWORDS).map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('');
    return `<div class="cb"><div class="cb-list"><ul class="scr-combos">${cards}</ul>` +
      `<p class="cb-found">Pages of music found: ${found} / ${Object.keys(SPECIALS).length}</p></div>` +
      `<div class="cb-page">${bookPage(book[bookSel])}</div></div>` +
      (CHARGE.enabled ? '<p class="cb-heavy"><kbd class="wide">Space</kbd> hold: heavy attack · Guitar: a wave that cuts through the line · ' +
      'Drum: a slam that throws foes back · Flute: a long beam that slows · let go on the flash for PERFECT</p>' : '') +
      `<dl class="cb-words">${words}</dl>`;
  }

  function bookSelect(i) {
    if (!book.length) return;
    bookSel = (i + book.length) % book.length;
    host.querySelectorAll('.cb li[data-book]').forEach((li, j) => li.classList.toggle('on', j === bookSel));
    const page = host.querySelector('.cb-page');
    if (page) page.innerHTML = bookPage(book[bookSel]);
  }

  const stack = []; // [{ name, sel }]
  const top = () => stack[stack.length - 1];
  let shown = '';

  function render() {
    const t = top();
    el.hidden = !t;
    if (!t) { shown = ''; return; }
    const s = SCREENS[t.name];
    // the fog only rolls in when the menu first opens, not on every sub-screen
    if (!shown) replayVeil();
    shown = t.name;
    el.className = s.cls + (stack[0].name === 'title' ? ' from-title' : '');
    host.innerHTML =
      `<div class="scr-card">${s.body()}<nav class="scr-menu">` +
      s.items.map((it, i) =>
        `<button type="button" data-i="${i}" class="${i === t.sel ? 'sel' : ''}${it.adjust ? ' opt' : ''}">${it.text()}</button>`).join('') +
      `</nav>${s.foot?.() ?? ''}</div>`;
  }

  function replayVeil() {
    const v = el.firstElementChild;
    v.classList.remove('in');
    void v.offsetWidth;
    v.classList.add('in');
  }

  function redrawItem(i) {
    const t = top();
    const b = el.querySelector(`.scr-menu button[data-i="${i}"]`);
    if (b) b.innerHTML = SCREENS[t.name].items[i].text();
  }

  function select(i, quiet = false) {
    const t = top();
    const n = SCREENS[t.name].items.length;
    const next = (i + n) % n;
    if (next !== t.sel && !quiet) sound('move');
    t.sel = next;
    el.querySelectorAll('.scr-menu button').forEach((b, k) => b.classList.toggle('sel', k === t.sel));
  }

  function confirm(i) {
    const t = top();
    const it = SCREENS[t.name].items[i];
    if (it.adjust) {
      it.run(it);
      redrawItem(i);
      actions.changed?.(settings);
      sound('move');
      return;
    }
    sound(it.text() === 'Back' || it.text() === 'Stay' ? 'back' : 'ok');
    it.run(it);
  }

  function adjust(d) {
    const t = top();
    const it = SCREENS[t.name].items[t.sel];
    if (!it?.adjust) return false;
    it.adjust(d);
    redrawItem(t.sel);
    actions.changed?.(settings);
    sound('move');
    return true;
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
  el.addEventListener('mouseover', (e) => {
    const li = e.target.closest('li[data-book]');
    if (li && Number(li.dataset.book) !== bookSel) bookSelect(Number(li.dataset.book));
  });
  el.addEventListener('focusin', (e) => {
    const li = e.target.closest('li[data-book]');
    if (li) bookSelect(Number(li.dataset.book));
  });
  el.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-i]');
    if (b && top()) confirm(Number(b.dataset.i));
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
        case 'ArrowLeft': case 'KeyA':
          if (t.name === 'songbook') { bookSelect(bookSel - 1); break; }
          if (!adjust(-1)) return false; break;
        case 'ArrowRight': case 'KeyD':
          if (t.name === 'songbook') { bookSelect(bookSel + 1); break; }
          if (!adjust(1)) return false; break;
        case 'Enter': case 'Space': case 'NumpadEnter': confirm(t.sel); break;
        case 'Escape': if (s.onEsc) { sound('back'); s.onEsc(); } break;
        default: return false;
      }
      e.preventDefault();
      return true;
    },
  };
}
