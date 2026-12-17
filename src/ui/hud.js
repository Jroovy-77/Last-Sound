import { INSTRUMENTS, INSTRUMENT_INFO, SKILLS as COMBOS, SPECIALS, COMBO_ORDER, COMBO_WINDOW, SKILL_LEVELS, PLAYER } from '../config.js';
import { addMotes } from './motes.js';
import { ember, puff, smudge, fogBank, hazeRgb } from './hazeArt.js';
import { skillIcon } from './icons.js';
import { pickSlots, COMBO_SLOTS } from './comboSlots.js';

// DOM HUD, styled as a frameless "sheet music" layer over the gray world (see style.css, HUD block).
//   top-left  minimap (minimap.js)          top-right  hearts
//   bottom-left instruments (Q / E)         bottom-centre last 3 beats on a staff + combo window
//   bottom-right combo list (max 4 rows: keys, name, level pips, cooldown)
//   centre: zone banner, cast / fizzle toast, hurt flash on the screen edge.
// Steady values (hearts, owned instruments, cooldowns, beats) are read in update() and written to
// the DOM only when they change. One-shot feedback (pops, flashes, shakes) reacts to game events.
// Top-centre stays free for the stage timer and Song bar (Phases 6-7).

const ROT = { C: 0, G: 90, Am: 180, F: 270 }; // arrow key per chord: ↑ → ↓ ←
const hex = (n) => `#${n.toString(16).padStart(6, '0')}`;

const KEY_GLYPH = { C: '↑', G: '→', Am: '↓', F: '←' };
const arrow = (chord) =>
  `<svg class="arrow" viewBox="0 0 24 24" style="transform:rotate(${ROT[chord]}deg)" aria-hidden="true">` +
  '<path d="M12 4l7 8h-4.5v8h-5v-8H5z"/></svg>';

// Hearts are embers (docs/ui-design.md §6.1): a puffy warm glow; lost = cold ash. Baked sprites
// (hazeArt.js), 3 shapes so the row does not look stamped, each turned a little.
const heart = (_, i = 0) =>
  `<span class="heart" style="--lit:${ember(true, i % 3)};--ash:${ember(false, i % 3)};--r:${(i * 47) % 50 - 25}deg"></span>`;

const ICONS = {
  guitar:
    '<path d="M21.5 4.5l6 6M24.5 7.5L16 16"/>' +
    '<path d="M16.6 15.4c-2.3-2.3-6.4-1.9-7.6.9-.9 2-.1 3.2-2 5-2.3 2.2-2.1 5.1-.1 7.1s4.9 2.2 7.1-.1c1.8-1.9 3-1.1 5-2 2.8-1.2 3.2-5.3.9-7.6z"/>' +
    '<circle cx="13" cy="21" r="1.9"/><path d="M9.5 24.5l3 3"/>',
  drum:
    '<ellipse cx="16" cy="15" rx="10" ry="3.8"/><path d="M6 15v8.5c0 2.2 4.5 3.9 10 3.9s10-1.7 10-3.9V15"/>' +
    '<path d="M6 19l20 5.5M26 19L6 24.5"/><path d="M11 11L6.5 4.5M21 11l4.5-6.5"/>',
  flute:
    '<path d="M5.5 26.5L26.5 5.5" class="thick"/><path d="M23 9l1.6 1.6"/>' +
    '<circle cx="19" cy="13" r="1" class="dot"/><circle cx="16" cy="16" r="1" class="dot"/>' +
    '<circle cx="13" cy="19" r="1" class="dot"/><circle cx="10" cy="22" r="1" class="dot"/>',
};
const icon = (inst) => `<svg class="inst-icon" viewBox="0 0 32 32" aria-hidden="true">${ICONS[inst]}</svg>`;
const LOCK =
  '<svg class="lock" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10.5" width="14" height="10" rx="2"/>' +
  '<path d="M8.5 10.5V8a3.5 3.5 0 017 0v2.5"/></svg>';

/** Restart a one-shot CSS animation class. */
function replay(el, cls) {
  if (!el) return;
  el.classList.remove(cls);
  void el.offsetWidth; // reflow so the animation starts again
  el.classList.add(cls);
}

// every skill that can appear in the list; comboSlots.js picks the 4 that show
const ROWS = [...COMBO_ORDER, ...Object.keys(SPECIALS)];
const SWAP_MS = 550; // a used skill flashes, fades out, then the next one takes its row (style.css .leaving)

export function createHud(root, events) {
  root.insertAdjacentHTML(
    'beforeend',
    `<div id="hud-hurt"></div>
     <div id="hud-banner" aria-live="polite"><div class="sub"></div><div class="title"></div><div class="rule"></div></div>
     <div id="hud-toast" aria-live="polite"></div>
     <div id="hud-hint" aria-live="polite"><span class="h-key"></span><span class="h-text"><small>Finish with</small><b></b></span></div>
     <div id="hud-hearts" role="img"></div>
     <div id="hud-instruments">
       <kbd>Q</kbd>
       ${INSTRUMENTS.map((i) => `<div class="inst" data-inst="${i}" style="--c:${hex(INSTRUMENT_INFO[i].color)}">
          <div class="disc">${icon(i)}</div><span class="label">${INSTRUMENT_INFO[i].name}</span>
        </div>`).join('')}
       <kbd>E</kbd>
     </div>
     <div id="hud-beats">
       <div class="staff">${[0, 1, 2].map(() => '<div class="beat"><span class="glyph"></span></div>').join('')}</div>
       <div class="window"><i></i></div>
     </div>
     <div id="hud-combos">
       <div id="hud-dash" aria-hidden="true"><div class="cd"><i></i></div>
         <img class="dash-icon" src="./icons/ability_dash.png" alt="">
         <span class="cdt"></span></div>
       ${ROWS.map((id) => `<div class="combo locked${SPECIALS[id] ? ' special' : ''}" data-id="${id}" hidden>
          <div class="cd"><i></i></div>
          <span class="keys">${COMBOS[id].keys.map((k) => `<b>${arrow(k)}</b>`).join('')}</span>
          ${skillIcon(id)}<span class="name">${COMBOS[id].name}</span>
          <span class="meta"><span class="cdt"></span>
            <span class="pips">${Array.from({ length: SKILL_LEVELS.max }, () => '<i></i>').join('')}</span>${LOCK}</span>
        </div>`).join('')}
     </div>`,
  );

  const $ = (s) => root.querySelector(s);
  const heartsEl = $('#hud-hearts');
  const hurtEl = $('#hud-hurt');
  const bannerEl = $('#hud-banner');
  const toastEl = $('#hud-toast');
  const beatsEl = $('#hud-beats');
  const windowEl = beatsEl.querySelector('.window');
  const windowBar = windowEl.firstElementChild;
  const instEls = Object.fromEntries([...root.querySelectorAll('.inst')].map((el) => [el.dataset.inst, el]));
  const beatEls = [...beatsEl.querySelectorAll('.beat')];
  // hazy sprites (baked once) used as plain background images: no CSS filters
  root.style.setProperty('--smudge', smudge());
  root.style.setProperty('--fogbank', fogBank());
  root.style.setProperty('--glow', ember(true, 1));
  root.style.setProperty('--puff-empty', puff());
  const beatPuff = (b) => (b ? puff(hazeRgb(INSTRUMENT_INFO[b.instrument].color), true) : '');
  // dust drifting in warm light around each piece (motes.js: one shared canvas, no CSS effects)
  addMotes(heartsEl, { n: 9, warm: true, rise: 9, size: [3, 6] });
  addMotes($('#hud-instruments'), { n: 6, rise: 8 });
  addMotes(beatsEl, { n: 14, warm: true, rise: 12, size: [3, 8] });
  addMotes($('#hud-combos'), { n: 8, rise: 8, size: [3, 6] });
  const combos = Object.fromEntries(
    [...root.querySelectorAll('.combo')].map((el) => [
      el.dataset.id,
      {
        el,
        cd: el.querySelector('.cd i'),
        cdt: el.querySelector('.cdt'),
        pips: [...el.querySelectorAll('.pips i')],
        keys: [...el.querySelectorAll('.keys b')],
        state: '',
        lv: -1,
        prog: -1,
        cdText: '',
      },
    ]),
  );

  let slots = []; // skill id per row
  const swaps = new Array(COMBO_SLOTS).fill(null); // { to, at } while a row fades out
  let listKey = ''; // instrument shown: a switch swaps rows at once

  /** Move the rows toward the wanted 4; a skill on screen fades out before it is replaced. */
  function showSlots(want, instant) {
    const t = performance.now();
    for (let i = 0; i < COMBO_SLOTS; i++) {
      const cur = slots[i];
      const next = want[i];
      if (next === cur) {
        if (swaps[i]) { combos[cur]?.el.classList.remove('leaving'); swaps[i] = null; }
        continue;
      }
      if (cur && !instant) {
        if (!swaps[i]) { swaps[i] = { at: t + SWAP_MS }; combos[cur].el.classList.add('leaving'); }
        if (t < swaps[i].at) continue;
      }
      swaps[i] = null;
      if (cur) { combos[cur].el.classList.remove('leaving', 'entering'); combos[cur].el.hidden = true; }
      slots[i] = next;
      if (next) {
        const { el } = combos[next];
        el.hidden = false;
        el.style.order = i;
        replay(el, 'entering');
      }
    }
  }

  let hearts = -1;
  let maxHearts = -1;
  let beatKey = '';
  let instKey = '';
  let toastTimer = 0;
  let bannerTimer = 0;
  const played = []; // last 3 beats as the HUD saw them (the tracker empties itself on a cast)
  let holdUntil = 0; // keep the 3 combo beats lit for a moment after a cast
  let tryId = null; // a skill just taken from a card: kept on the list and lit until it is cast once
  let hintKey = ''; // chord suggested as the 3rd beat when 2 beats already match a ready combo
  const hintEl = root.querySelector('#hud-hint');
  const hintKeyEl = hintEl.querySelector('.h-key');
  const hintName = hintEl.querySelector('b');
  // dash (Shift) cooldown: a small chip left of the combo list, only while it recharges
  const dashEl = root.querySelector('#hud-dash');
  const dashFog = dashEl.querySelector('.cd i');
  const dashText = dashEl.querySelector('.cdt');
  let dashKey = '';

  function renderHearts(h, max) {
    if (max !== maxHearts) {
      heartsEl.innerHTML = Array.from({ length: max }, heart).join('');
      maxHearts = max;
    }
    const els = heartsEl.querySelectorAll('.heart');
    // fill of heart i: 1 full, 0.5 half (PLAYER.hitDamage), 0 empty
    const fill = (v, i) => Math.min(1, Math.max(0, v - i));
    for (let i = 0; i < max; i++) {
      const now = fill(h, i);
      const was = hearts >= 0 ? fill(hearts, i) : now;
      els[i].classList.toggle('empty', now === 0);
      els[i].classList.toggle('half', now > 0 && now < 1);
      if (now < was) replay(els[i], 'break'); // this heart was just hit
      if (now > was) replay(els[i], 'regain');
    }
    heartsEl.classList.toggle('low', h <= 1);
    hurtEl.classList.toggle('low', h <= 1);
    heartsEl.setAttribute('aria-label', `Hearts ${h} of ${max}`);
    hearts = h;
  }

  function toast(text, kind, color, ms = 1100) {
    toastEl.textContent = text;
    toastEl.className = kind;
    toastEl.style.setProperty('--c', color || '');
    replay(toastEl, 'show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), ms);
  }

  if (events) {
    events.on('beat', ({ chord, instrument }) => {
      played.push({ chord, instrument });
      if (played.length > 3) played.shift();
      holdUntil = 0;
      beatKey = ''; // force a redraw so the newest slot pops even when the glyph repeats
      beatsEl.classList.remove('cast');
      replay(beatsEl, 'pulse');
    });
    events.on('cardPick', ({ id }) => {
      if (!COMBOS[id]) return;
      if (tryId) combos[tryId]?.el.classList.remove('try');
      tryId = id;
      combos[id]?.el.classList.add('try');
      toast(`Try it: ${COMBOS[id].keys.map((k) => KEY_GLYPH[k]).join(' ')} · ${COMBOS[id].name}`, 'try', '', 3000);
    });
    events.on('cast', ({ id, instrument, level, band }) => {
      if (id === tryId) { combos[id]?.el.classList.remove('try'); tryId = null; }
      const c = combos[id];
      replay(c?.el, 'fire');
      holdUntil = performance.now() + 520;
      beatKey = '#cast'; // redraw (clear) the slots once the hold ends
      beatEls.forEach((el, i) => {
        const b = played[i];
        el.firstElementChild.innerHTML = b ? arrow(b.chord) : '';
        el.style.setProperty('--c', b ? hex(INSTRUMENT_INFO[b.instrument].color) : '');
        el.style.setProperty('--puff', beatPuff(b));
        el.classList.toggle('on', !!b);
      });
      replay(beatEls[2], 'pop');
      replay(beatsEl, 'cast');
      const name = COMBOS[id].name + (level > 1 ? `  Lv${level}` : '');
      toast(band ? `${name} · Full band!` : name, band ? 'cast band' : 'cast', hex(INSTRUMENT_INFO[instrument].color));
    });
    events.on('fizzle', ({ id, reason }) => {
      replay(combos[id]?.el, 'deny');
      toast(reason === 'locked' ? `${COMBOS[id].name} · Locked` : `${COMBOS[id].name} · On cooldown`, 'fizzle');
    });
    events.on('switch', ({ instrument }) => replay(instEls[instrument], 'swap'));
    events.on('playerHit', () => {
      replay(heartsEl, 'shake');
      replay(hurtEl, 'flash');
    });
    events.on('shieldBlock', () => replay(heartsEl, 'shielded'));
  }

  return {
    /** Big zone title in the centre, fades out by itself. */
    showBanner(title, sub = '') {
      bannerEl.querySelector('.title').textContent = title;
      bannerEl.querySelector('.sub').textContent = sub;
      replay(bannerEl, 'show');
      clearTimeout(bannerTimer);
      bannerTimer = setTimeout(() => bannerEl.classList.remove('show'), 2600);
    },

    update({ hearts: h, maxHearts: max, combat, dash = 0 }) {
      if (h !== hearts || max !== maxHearts) renderHearts(h, max);

      const dk = dash > 0 ? dash.toFixed(1) : '';
      if (dk !== dashKey) {
        if (!dk) replay(dashEl, 'ready'); // warm flash as it fades out
        else if (!dashKey) dashEl.classList.remove('ready');
        dashEl.classList.toggle('on', !!dk);
        if (dk) {
          dashText.textContent = dk;
          const f = Math.min(1, dash / PLAYER.dashCooldown);
          dashFog.style.transform = `translateX(${((1 - f) * 100).toFixed(1)}%)`;
          dashFog.style.opacity = (0.55 + 0.45 * f).toFixed(2);
        }
        dashKey = dk;
      }

      const { instruments, skills, tracker } = combat;
      const ik = instruments.current + '|' + instruments.owned.join(',');
      if (ik !== instKey) {
        instKey = ik;
        for (const i of INSTRUMENTS) {
          // only owned / active here: the boss's 'stolen' / 'stealing' classes (ui/bossUi.js) stay
          instEls[i].classList.toggle('owned', instruments.owned.includes(i));
          instEls[i].classList.toggle('active', instruments.current === i);
        }
      }

      // Last 3 beats: glyph in the colour of the instrument that played it, newest one pops.
      const now = combat.now();
      const recent = tracker.recent(now);
      const bk = recent.map((b) => b.chord + b.instrument + b.t).join('|');
      const holding = performance.now() < holdUntil;
      if (!holding && beatsEl.classList.contains('cast')) beatsEl.classList.remove('cast');
      if (!holding && bk !== beatKey) {
        beatKey = bk;
        if (!recent.length) played.length = 0;
        beatEls.forEach((el, i) => {
          const b = recent[i];
          el.firstElementChild.innerHTML = b ? arrow(b.chord) : '';
          el.style.setProperty('--c', b ? hex(INSTRUMENT_INFO[b.instrument].color) : '');
        el.style.setProperty('--puff', beatPuff(b));
          el.classList.toggle('on', !!b);
          if (b && i === recent.length - 1) replay(el, 'pop');
        });
      }
      // Combo window: how long until the played beats expire.
      const left = recent.length && recent.length < 3 ? 1 - (now - recent[recent.length - 1].t) / COMBO_WINDOW : 0;
      windowEl.classList.toggle('live', left > 0);
      windowBar.style.transform = `scaleX(${Math.max(0, left).toFixed(3)})`;

      const progress = tracker.progress(now);
      let hint = '';
      for (const id of ROWS) {
        const c = combos[id];
        const lv = skills.level(id);
        const special = SPECIALS[id];
        const f = skills.cooldownFraction(id);
        const state = lv === 0 ? 'locked' : f > 0 ? 'cooling' : 'ready';
        if (state !== c.state) {
          if (state === 'ready' && c.state === 'cooling') replay(c.el, 'refresh');
          c.el.classList.remove('locked', 'cooling', 'ready');
          c.el.classList.add(state);
          c.state = state;
        }
        if (lv !== c.lv) {
          c.lv = lv;
          c.pips.forEach((p, i) => p.classList.toggle('on', i < lv));
          c.el.setAttribute('aria-label', `${COMBOS[id].name} level ${lv}`);
        }
        const fk = f.toFixed(3);
        if (fk !== c.fk) { // fog slides off to the right and thins out as the skill recharges
          c.fk = fk;
          c.cd.style.transform = `translateX(${((1 - f) * 100).toFixed(1)}%)`;
          c.cd.style.opacity = (0.55 + 0.45 * f).toFixed(2);
        }
        const t = state === 'cooling' ? skills.cooldownLeft(id).toFixed(1) : '';
        if (t !== c.cdText) c.cdt.textContent = c.cdText = t;
        const p = state === 'ready' ? progress[id] : 0;
        if (p !== c.prog) {
          c.prog = p;
          c.el.classList.toggle('primed', p > 0);
          c.keys.forEach((k, i) => {
            k.classList.toggle('done', i < p);
            k.classList.toggle('next', p > 0 && i === p);
          });
        }
        if (p === 2 && (!special || special.instrument === instruments.current)) hint = id;
      }
      // the list: learned central combos + owned specials of the held instrument (nothing unlearned)
      const status = (id) => {
        const special = SPECIALS[id];
        if (skills.level(id) === 0 || (special && special.instrument !== instruments.current)) return null;
        return id === tryId ? 'try' : combos[id].state;
      };
      showSlots(pickSlots(slots, ROWS, status), listKey !== instruments.current);
      listKey = instruments.current;
      // 2 of 3 beats in: a hazy pop-up rises over the staff with the arrow that finishes the combo
      if (holding) hint = ''; // progress() reads the last 2 beats, so a longer run that ends on 2 matching beats hints too
      if (hint !== hintKey) {
        hintKey = hint;
        if (hint) {
          hintKeyEl.innerHTML = arrow(COMBOS[hint].keys[2]);
          hintName.textContent = COMBOS[hint].name;
          replay(hintEl, 'show');
        } else hintEl.classList.remove('show');
      }
    },
  };
}
