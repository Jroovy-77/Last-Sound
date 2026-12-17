// In-game hints, shown the first time each thing happens (not a separate room):
// after the intro cutscene: beat keys → dash → the stage's quest → what the minimap marks mean;
// later, on first sight: the open exit, the first upgrade cards, the first skill.
// Each hint is shown once per player (localStorage). ?tutreset shows them all again.
import { SKILLS } from '../config.js';

const ARROW = { C: '↑', G: '→', Am: '↓', F: '←' };
const STORE = 'lastSound.tutSeen';
const SHOW_FOR = 6; // seconds, for hints that only explain (no action to wait for)
const SLOW = 0.3; // world speed while a hint is up (cards pause the game anyway)
const EASE = 4; // per second: how fast the world eases into and out of the slow
const PAD = 10; // px of light around the highlighted HUD part
const GAP = 14; // px between the ring and its hint (and the screen edge)

function loadSeen() {
  try {
    if (new URLSearchParams(location.search).has('tutreset')) localStorage.removeItem(STORE);
    return new Set(JSON.parse(localStorage.getItem(STORE) || '[]'));
  } catch { return new Set(); }
}

/**
 * root: #ui · getQuest(): the stage's quest text or null · skills: combat.skills
 */
export function createTutorial({ root, events, skills, getQuest, blocked = () => false, player = null, camera = null }) {
  const el = document.createElement('div');
  el.id = 'tut-hint';
  el.setAttribute('aria-live', 'polite');
  el.innerHTML = '<div class="tut-keys"></div><div class="tut-text"></div><div class="tut-sub"></div>' +
    '<div class="tut-next"><kbd>Enter</kbd> continue</div>';
  // Dims the screen, with a lit ring around the HUD part the hint is about (huge box-shadow hole).
  const spot = document.createElement('div');
  spot.id = 'tut-spot';
  root.append(spot, el);
  const keysEl = el.querySelector('.tut-keys');
  const textEl = el.querySelector('.tut-text');
  const subEl = el.querySelector('.tut-sub');
  const minimapEl = () => root.querySelector('#hud-minimap');

  const seen = loadSeen();
  const save = () => { try { localStorage.setItem(STORE, JSON.stringify([...seen])); } catch { /* private mode */ } };

  const queue = []; // hints waiting: { id, keys, text, sub, time?, top?, map?, skill? }
  let cur = null;
  let timeLeft = 0;
  let started = false;
  let skillsHad = skills.unlockedIds().length;
  let scale = 1; // eased world speed

  function render(h) {
    keysEl.innerHTML = (h.keys || []).map((k) => `<kbd class="${k.length > 1 ? 'wide' : ''}">${k}</kbd>`).join('');
    textEl.textContent = h.text;
    subEl.textContent = h.sub || '';
    el.classList.toggle('top', !!h.top);
    el.querySelector('.tut-next').hidden = !!h.top; // cards: Enter takes the card
    minimapEl()?.classList.toggle('tut-focus', !!h.map);
    spot.classList.toggle('show', !h.top);
    spot.classList.toggle('ring', !!h.target);
    spot.classList.toggle('kid', h.target === 'kid');
    place();
    el.classList.remove('show');
    void el.offsetWidth; // restart the rise-in
    el.classList.add('show');
  }

  function showNext() {
    cur = queue.shift() || null;
    if (!cur) {
      el.classList.remove('show');
      spot.classList.remove('show');
      minimapEl()?.classList.remove('tut-focus');
      return;
    }
    timeLeft = cur.time ?? 0;
    render(cur);
  }

  /** Queue a hint once ever. urgent: shows it now, the current one waits behind it. */
  function push(h, urgent = false) {
    if (seen.has(h.id) || cur?.id === h.id || queue.some((q) => q.id === h.id)) return;
    seen.add(h.id);
    save();
    if (urgent) {
      if (cur) queue.unshift(cur);
      queue.unshift(h);
      showNext();
    } else {
      queue.push(h);
      if (!cur) showNext();
    }
  }

  const done = (id) => { if (cur?.id === id) showNext(); };

  /** Keep the lit ring on its HUD part (layouts move with the window size). */
  function place() {
    const r = cur?.target === 'kid' ? kidRect() : cur?.target && root.querySelector(cur.target)?.getBoundingClientRect();
    if (!r) {
      spot.style.cssText = '';
      el.classList.remove('anchored');
      el.style.left = el.style.top = '';
      return;
    }
    Object.assign(spot.style, {
      left: `${r.left - PAD}px`, top: `${r.top - PAD}px`, width: `${r.width + PAD * 2}px`, height: `${r.height + PAD * 2}px`,
    });
    // The hint sits right beside the ring: under it when the ring is in the top half, else above.
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    const cx = r.left + r.width / 2;
    const below = r.top + r.height / 2 < innerHeight / 2;
    const x = Math.min(Math.max(cx - w / 2, GAP), innerWidth - w - GAP);
    const y = below ? r.top + r.height + PAD + GAP : r.top - PAD - GAP - h;
    el.classList.add('anchored');
    el.style.left = `${x}px`;
    el.style.top = `${Math.min(Math.max(y, GAP), innerHeight - h - GAP)}px`;
  }

  /** Screen box around the kid (world → screen through the game camera). */
  function kidRect() {
    if (!player || !camera) return null;
    const p = player.position.clone();
    p.y += 0.8;
    p.project(camera);
    const x = (p.x + 1) / 2 * innerWidth;
    const y = (1 - p.y) / 2 * innerHeight;
    const s = Math.min(innerWidth, innerHeight) * 0.16;
    return { left: x - s / 2, top: y - s / 2, width: s, height: s };
  }

  // Enter: next hint (skips what it was waiting for). Capture: before the pause / title screens act.
  function onKey(e) {
    if (!cur || cur.top || blocked()) return;
    if (e.code !== 'Enter' && e.code !== 'NumpadEnter') return;
    e.preventDefault();
    e.stopImmediatePropagation();
    showNext();
  }
  window.addEventListener('keydown', onKey, true);

  const offs = [
    events.on('hit', () => done('beat')),
    events.on('cardsOpen', () => push({
      id: 'cards', top: true, keys: ['←', '→', 'Enter'],
      text: 'Choose a card', sub: 'Pick with ← →, take it with Enter',
    }, true)),
    events.on('cardPick', () => done('cards')),
    events.on('cast', ({ id }) => { if (cur?.skill === id) showNext(); }),
  ];

  return {
    /** After the intro cutscene: the opening hints. */
    begin() {
      if (started) return;
      started = true;
      push({ id: 'beat', keys: ['↑', '→', '↓', '←'], target: '#hud-beats', text: 'Press the arrow keys to play beats at monsters', sub: 'Move with W A S D', time: 15 });
      push({ id: 'dash', target: 'kid', keys: ['Shift'], text: 'Press Shift to dash', sub: 'Nothing can hit you mid-dash: use it to slip past attacks', time: 15 });
      const q = getQuest?.();
      if (q) push({ id: 'quest', target: '#hud-minimap', text: `Stage goal: ${q}`, sub: 'Complete it to open the way to the next stage', time: SHOW_FOR });
      push({
        id: 'map', map: true, target: '#hud-minimap', time: SHOW_FOR + 2,
        text: 'Your minimap', sub: 'White marks: music chests, break one for a skill · Blinking red: the mini-boss',
      });
    },
    /** The stage's exit just opened. */
    exitOpened() {
      push({ id: 'door', map: true, target: '#hud-minimap', time: SHOW_FOR, text: 'The way out is open!', sub: 'The orange diamond on the minimap leads to the next stage' }, true);
    },
    update(dt) {
      // first skill: whichever way it came (level-up card or a page of music)
      const n = skills.unlockedIds().length;
      if (n > skillsHad && skillsHad === 0) {
        const id = skills.unlockedIds()[0];
        const s = SKILLS[id];
        push({ id: 'skill', skill: id, target: '#hud-combos', keys: s.keys.map((k) => ARROW[k]), text: `New skill: ${s.name}`, sub: 'Play these beats in a row to cast it' });
      }
      skillsHad = n;
      if (cur?.id === 'dash' && player?.state.dashTime > 0) showNext();
      if (cur?.time && (timeLeft -= dt) <= 0) showNext();
      if (cur?.target) place();
      const want = cur && !cur.top ? SLOW : 1;
      scale += (want - scale) * (1 - Math.exp(-EASE * dt)); // smooth, frame-rate independent
    },
    /** World speed: slow while a hint is up. */
    get timeScale() { return scale; },
    dispose() {
      offs.forEach((off) => off());
      window.removeEventListener('keydown', onKey, true);
      spot.remove();
      minimapEl()?.classList.remove('tut-focus');
      el.remove();
    },
  };
}
