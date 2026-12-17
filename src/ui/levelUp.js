import { COMBOS, SKILLS, INSTRUMENTS, INSTRUMENT_INFO, SKILL_LEVELS, SOUND } from '../config.js';
import { cardFog, backGlow, smudge } from './hazeArt.js';
import { skillIcon } from './icons.js';

// Sound bar (left edge, vertical, fills bottom-up) + upgrade cards (docs/ui-design.md 6.9):
// each card is a patch of fog; the selected one is lit from behind.
// Sound from 'songPickup' fills the bar; full → the game pauses (isOpen) and 3 cards appear.
// One card is always selected (starts at the first): ← → or A / D move, Enter takes it (or a click).
// Cards: unlock a combo skill · level a skill up (Lv2 dmg, Lv3 cooldown, Lv4 size, Lv5 double cast) ·
// a new instrument · louder (+damage to everything).

const ARROW = { C: '↑', G: '→', Am: '↓', F: '←' };
const LEVEL_TEXT = {
  2: `Damage +${Math.round((SKILL_LEVELS.damageMult - 1) * 100)}%`,
  3: `Cooldown -${Math.round((1 - SKILL_LEVELS.cooldownMult) * 100)}%`,
  4: `Range & size +${Math.round((SKILL_LEVELS.sizeMult - 1) * 100)}%`,
  5: 'Casts twice',
};
// muted for the fog (ui-design.md §2): CSS colour + "r,g,b" for the back glow
const UI_COLOR = { guitar: '#d9a35b', drum: '#c0645a', flute: '#8fb4c4' };
const UI_RGB = { guitar: '217,163,91', drum: '192,100,90', flute: '143,180,196' };

export function createLevelUp(root, events, combat) {
  const state = { sound: 0, level: 0, damage: 1 };
  let cards = null; // open cards, or null
  let queued = 0; // level-ups waiting (a big pickup can fill the bar twice)
  let held = false; // starting quest: Sound pickups don't count, its level-ups are granted
  const offers = []; // cage cards waiting behind an open panel

  const bar = document.createElement('div');
  bar.id = 'hud-sound';
  bar.innerHTML = '<b class="snd-lv">0</b><span class="snd-cap">LV</span>' +
    '<div class="snd-track"><i></i></div><span class="snd-word">SOUND</span>';
  bar.style.setProperty('--smudge-v', smudge());
  root.appendChild(bar);
  const fill = bar.querySelector('i');
  const lv = bar.querySelector('.snd-lv');

  const panel = document.createElement('div');
  panel.id = 'levelup';
  panel.hidden = true;
  panel.style.setProperty('--cardfog', cardFog());
  panel.style.setProperty('--glow', backGlow());
  root.appendChild(panel);

  function renderBar() {
    fill.style.transform = `scaleY(${Math.min(1, state.sound / SOUND.need(state.level)).toFixed(3)})`;
    lv.textContent = state.level;
  }

  function pool() {
    const { skills, instruments } = combat;
    const out = [];
    for (const id of skills.lockedIds().filter((k) => COMBOS[k])) { // specials come from cages only
      const c = COMBOS[id];
      out.push({ kind: 'unlock', id, title: `New skill: ${c.name}`, desc: `Play ${c.keys.map((k) => ARROW[k]).join(' ')}`, apply: () => skills.unlock(id) });
    }
    for (const id of skills.unlockedIds()) {
      const l = skills.level(id);
      if (l >= SKILL_LEVELS.max) continue;
      out.push({ kind: 'up', id, title: `${SKILLS[id].name} Lv${l + 1}`, desc: LEVEL_TEXT[l + 1], apply: () => skills.upgrade(id) });
    }
    for (const inst of INSTRUMENTS) {
      if (instruments.owned.includes(inst)) continue;
      out.push({
        kind: 'inst', id: inst, color: UI_COLOR[inst],glow: backGlow(UI_RGB[inst]), title: `New instrument: ${INSTRUMENT_INFO[inst].name}`,
        desc: 'Q / E to switch', apply: () => instruments.owned.push(inst),
      });
    }
    out.push({
      kind: 'dmg', id: 'louder', title: 'Louder', desc: `All damage +${Math.round(SOUND.damageCard * 100)}%`,
      apply: () => { state.damage += SOUND.damageCard; },
    });
    return out;
  }

  let sel = 0;
  function select(i) {
    sel = (i + cards.length) % cards.length;
    panel.querySelectorAll('.lu-card').forEach((b, j) => b.classList.toggle('sel', j === sel));
  }

  function open() {
    const all = pool().sort(() => Math.random() - 0.5);
    // no skill yet: the first level always offers one, so Hits can start
    if (!combat.skills.unlockedIds().some((k) => COMBOS[k])) all.sort((a, b) => (b.kind === 'unlock') - (a.kind === 'unlock'));
    show(all.slice(0, 3).sort(() => Math.random() - 0.5), 'Sound full · choose one');
    events.emit('levelUp', { level: state.level });
  }

  function show(list, heading) {
    cards = list;
    events.emit('cardsOpen'); // any card panel (level-up or a page of music): first-time hint
    panel.innerHTML = `<h2>${heading}</h2><div class="lu-cards">` +
      cards.map((c, i) => `<button class="lu-card ${c.kind}" data-i="${i}"${c.color ? ` style="--c:${c.color};--glow:${c.glow}"` : ''}>` +
        `${skillIcon(c.id)}<b>${c.title}</b><span>${c.desc}</span></button>`).join('') + '</div>' +
      '<p class="lu-hint"><kbd>←</kbd><kbd>→</kbd> / <kbd>A</kbd><kbd>D</kbd> choose · <kbd class="wide">Enter</kbd> take</p>';
    panel.hidden = false;
    select(0);
  }

  /** Show these cards now, or right after the ones already open. */
  function offer(list, heading) {
    if (cards) offers.push([list, heading]);
    else {
      show(list, heading);
      events.emit('levelUp', { level: state.level });
    }
  }

  function pick(i) {
    if (!cards?.[i]) return;
    cards[i].apply();
    cards = null;
    panel.hidden = true;
    events.emit('cardPick', { index: i });
    if (offers.length) show(...offers.shift());
    else if (queued > 0) { queued--; open(); }
  }

  panel.addEventListener('mouseover', (e) => {
    const b = e.target.closest('.lu-card');
    if (b && cards) select(Number(b.dataset.i));
  });
  panel.addEventListener('click', (e) => {
    const b = e.target.closest('.lu-card');
    if (b) pick(Number(b.dataset.i));
  });
  window.addEventListener('keydown', (e) => {
    if (!cards || e.repeat) return;
    if (document.querySelector('#screen:not([hidden]), #cutscene:not([hidden])')) return; // menu / cutscene on top owns the keys
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') select(sel - 1);
    else if (e.code === 'ArrowRight' || e.code === 'KeyD') select(sel + 1);
    else if (e.code === 'Enter' || e.code === 'NumpadEnter') pick(sel);
    else return;
    e.preventDefault();
    e.stopImmediatePropagation();
  });

  events.on('songPickup', ({ value = 1 }) => {
    if (held) return;
    state.sound += value;
    while (state.sound >= SOUND.need(state.level)) {
      state.sound -= SOUND.need(state.level);
      state.level++;
      if (cards) queued++;
      else open();
    }
    renderBar();
  });
  renderBar();

  return {
    get isOpen() { return !!cards; },
    /** "Louder" cards: damage multiplier for every attack. */
    get damage() { return state.damage; },
    get level() { return state.level; },
    pick,
    offer,
    /** Cards of one kind ('unlock' | 'up' | 'inst' | 'dmg'), shuffled. */
    cards: (kind) => pool().filter((c) => c.kind === kind).sort(() => Math.random() - 0.5),
    /** A level-up that needs no Sound, with these cards. false (no level) if there are none. */
    grant(list, heading) {
      if (!list.length) return false;
      state.level++;
      renderBar();
      offer(list, heading);
      return true;
    },
    /** on: Sound pickups are ignored. off: the bar starts empty. */
    hold(on) {
      held = on;
      if (!on) state.sound = 0;
      renderBar();
    },
    snapshot: () => ({ ...state }),
    /** Back to a checkpoint: Sound bar, level, damage; open or waiting cards are dropped. */
    restore(snap) {
      Object.assign(state, snap);
      cards = null;
      queued = 0;
      offers.length = 0;
      held = false;
      panel.hidden = true;
      renderBar();
    },
  };
}
