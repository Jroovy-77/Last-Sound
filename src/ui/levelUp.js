import { COMBOS, SKILLS, SPECIALS, INSTRUMENTS, INSTRUMENT_INFO, SKILL_LEVELS, SOUND } from '../config.js';
import { cardFog, backGlow, smudge } from './hazeArt.js';
import { skillIcon, patternIcon } from './icons.js';
import { patternOf, PATTERN_NAME, describe, tagsOf, skillStats, cardStats } from './cardInfo.js';
import { cap, chordCap, navCap } from './glyphs.js';

// Sound bar (left edge, vertical, fills bottom-up) + upgrade cards (docs/ui-design.md 6.9):
// each card is a patch of fog; the selected one is lit from behind.
// Sound from 'songPickup' fills the bar; full → the game pauses (isOpen) and 3 cards appear.
// One card is always selected (starts at the first): left / right move, confirm takes it (the mouse is off, core/input.js).
// Cards: unlock a combo skill · level a skill up (Lv2 dmg, Lv3 cooldown, Lv4 size, Lv5 double cast) ·
// a new instrument · louder (+damage to everything).
// A skill card reads like a Hades boon (plan keepdetail-4-8/02): the combo's arrows, its pattern,
// one sentence, real numbers (before → after on a level-up) and keyword tags (ui/cardInfo.js).

const LEVEL_TEXT = {
  2: `Damage +${Math.round((SKILL_LEVELS.damageMult - 1) * 100)}%`,
  3: `Cooldown -${Math.round((1 - SKILL_LEVELS.cooldownMult) * 100)}%`,
  4: `Range & size +${Math.round((SKILL_LEVELS.sizeMult - 1) * 100)}%`,
  5: 'Casts twice',
};
// muted for the fog (ui-design.md §2): CSS colour + "r,g,b" for the back glow
const UI_COLOR = { guitar: '#d9a35b', drum: '#c0645a', flute: '#8fb4c4' };
const UI_RGB = { guitar: '217,163,91', drum: '192,100,90', flute: '143,180,196' };

const PAD_GUARD = 600; // ms a controller's confirm is ignored after the cards open

export function createLevelUp(root, events, combat, input) {
  const state = { sound: 0, level: 0, damage: 1 };
  let cards = null; // open cards, or null
  let queued = 0; // level-ups waiting (a big pickup can fill the bar twice)
  let wait = 0; // s until a level-up's cards open (the level-up light plays on the kid first, main.js)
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
      out.push({ kind: 'unlock', id, title: `New skill: ${c.name}`, apply: () => skills.unlock(id) });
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
        desc: `${cap('prev')} ${cap('next')} to switch`, apply: () => instruments.owned.push(inst),
      });
    }
    out.push({
      kind: 'dmg', id: 'louder', title: 'Louder', desc: `All damage +${Math.round(SOUND.damageCard * 100)}%`,
      apply: () => { state.damage += SOUND.damageCard; },
    });
    return out;
  }

  /** Body of a card for a combo / special: built when shown, so the levels are the current ones. */
  function skillBody(id) {
    const s = SKILLS[id];
    const inst = combat.instruments.current;
    const level = combat.skills.level(id);
    const kind = level > 0 ? `Level up · Lv${level} → Lv${level + 1}`
      : SPECIALS[id] ? `New ${INSTRUMENT_INFO[SPECIALS[id].instrument].name} special` : 'New combo';
    const pat = patternOf(id, inst);
    const stats = level > 0
      ? cardStats(id, level, inst).map((r) => `<li>${r.label} <s>${r.from}</s> → <em>${r.to}</em></li>`)
      : skillStats(id, 1, inst).filter((r) => r.key !== 'casts' && r.key !== 'size').map((r) => `<li>${r.label} <em>${r.text}</em></li>`);
    const tags = tagsOf(id, inst);
    return `<small class="lu-kind">${kind}</small><b>${s.name}${level > 0 ? ` Lv${level + 1}` : ''}</b>` +
      `<span class="lu-keys">${s.keys.map(chordCap).join('')}</span>` +
      `<span class="lu-pat">${patternIcon(pat)}${PATTERN_NAME[pat]}</span>` +
      `<span class="lu-desc">${describe(id, inst)}</span>` +
      `<ul class="lu-stats">${stats.join('')}</ul>` +
      (tags.length ? `<span class="lu-tags">${tags.map((t) => `<i>${t}</i>`).join('')}</span>` : '');
  }

  function cardBody(c) {
    if (SKILLS[c.id]) return skillBody(c.id);
    if (c.id === 'louder') {
      return `<small class="lu-kind">Power</small><b>${c.title}</b><span class="lu-desc">${c.desc}</span>` +
        `<ul class="lu-stats"><li>Damage <s>x${state.damage.toFixed(2)}</s> → <em>x${(state.damage + SOUND.damageCard).toFixed(2)}</em></li></ul>`;
    }
    return `<b>${c.title}</b><span>${c.desc}</span>`;
  }

  let sel = 0;
  let shownAt = 0;
  function select(i) {
    sel = (i + cards.length) % cards.length;
    panel.querySelectorAll('.lu-card').forEach((b, j) => b.classList.toggle('sel', j === sel));
  }

  function open() {
    const all = pool().sort(() => Math.random() - 0.5);
    // no skill yet: the first level always offers one, so Hits can start
    if (!combat.skills.unlockedIds().some((k) => COMBOS[k])) all.sort((a, b) => (b.kind === 'unlock') - (a.kind === 'unlock'));
    show(all.slice(0, 3).sort(() => Math.random() - 0.5), 'Sound full · choose one');
    events.emit('levelUp', { level: state.level, fxPlayed: true });
  }

  function show(list, heading) {
    cards = list;
    events.emit('cardsOpen'); // any card panel (level-up or a page of music): first-time hint
    panel.innerHTML = `<h2>${heading}</h2><div class="lu-cards">` +
      cards.map((c, i) => `<button class="lu-card ${c.kind}" data-i="${i}"${c.color ? ` style="--c:${c.color};--glow:${c.glow}"` : ''}>` +
        `${skillIcon(c.id)}${cardBody(c)}</button>`).join('') + '</div>' +
      `<p class="lu-hint">${navCap('left')}${navCap('right')} choose · ${navCap('ok')} take</p>`;
    panel.hidden = false;
    shownAt = performance.now();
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
    const { id, kind } = cards[i];
    cards[i].apply();
    cards = null;
    panel.hidden = true;
    events.emit('cardPick', { index: i, id, kind });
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
  input.onPress((p) => {
    if (!cards || p.repeat) return false;
    if (document.querySelector('#screen:not([hidden]), #cutscene:not([hidden])')) return false; // menu / cutscene on top owns the keys
    if (p.nav === 'left') select(sel - 1);
    else if (p.nav === 'right') select(sel + 1);
    else if (p.nav === 'ok' && p.code !== 'Space') {
      // a controller attacks with the button that takes a card: a press meant for a monster must not pick one
      if (p.device === 'key' || performance.now() - shownAt > PAD_GUARD) pick(sel);
    } else return false;
    return true;
  });

  events.on('songPickup', ({ value = 1 }) => {
    if (held) return;
    state.sound += value;
    while (state.sound >= SOUND.need(state.level)) {
      state.sound -= SOUND.need(state.level);
      state.level++;
      if (cards || wait > 0) queued++;
      else { wait = SOUND.levelFxLead; events.emit('levelUpFx', { level: state.level }); }
    }
    renderBar();
  });
  renderBar();

  return {
    get isOpen() { return !!cards; },
    /** Sim time: open the cards once the level-up light has played. */
    update(dt) {
      if (wait <= 0 || (wait -= dt) > 0) return;
      wait = 0;
      if (cards) queued++;
      else open();
    },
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
