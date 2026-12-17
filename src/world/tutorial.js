// Starting quest + a few first-time hints.
// New game: the starting quest (world/tutorialQuest.js) runs inside a fence of light at the stage
// spawn: move → dash → beat 2 monsters → skill card → cast it on 3 more → instrument card → switch.
// The hint box shows each step (no dim, no slow-motion); the quest line under the minimap counts it.
// After the quest, and on a ?zone= dev start: the stage goal and the minimap, then the open exit.
// Those hints show once per player (localStorage). ?tutreset shows them all again.
import { COMBOS, SKILLS } from '../config.js';
import { createTutorialQuest } from './tutorialQuest.js';
import { clampToRing, createTutorialFence } from '../fx/tutorialFence.js';

const ARROW = { C: '↑', G: '→', Am: '↓', F: '←' };
const STORE = 'lastSound.tutSeen';
const SHOW_FOR = 6; // seconds, for hints that only explain (no action to wait for)
const PAD = 10; // px of light around the highlighted HUD part
const GAP = 14; // px between the ring and its hint (and the screen edge)
const FENCE_RADIUS = 7; // m, around the stage spawn
const SPAWN_RING = 4.5; // m from the fence centre: where the quest's monsters appear

function loadSeen() {
  try {
    if (new URLSearchParams(location.search).has('tutreset')) localStorage.removeItem(STORE);
    return new Set(JSON.parse(localStorage.getItem(STORE) || '[]'));
  } catch { return new Set(); }
}

/**
 * root: #ui · getQuest(): the stage's quest text or null · setQuestLine(text): the minimap's quest line ·
 * onQuestDone(): the starting quest just ended (the stage takes over)
 */
export function createTutorial({
  root, events, scene, enemies, levelUp, combat, getQuest, setQuestLine, onQuestDone,
  blocked = () => false, player = null, camera = null,
}) {
  const { skills } = combat;
  const el = document.createElement('div');
  el.id = 'tut-hint';
  el.setAttribute('aria-live', 'polite');
  el.innerHTML = '<div class="tut-keys"></div><div class="tut-text"></div><div class="tut-sub"></div>' +
    '<div class="tut-next"><kbd>Enter</kbd> continue</div>';
  // A lit ring around the HUD part (or the kid) the hint is about.
  const spot = document.createElement('div');
  spot.id = 'tut-spot';
  root.append(spot, el);
  const keysEl = el.querySelector('.tut-keys');
  const textEl = el.querySelector('.tut-text');
  const subEl = el.querySelector('.tut-sub');
  const minimapEl = () => root.querySelector('#hud-minimap');

  const seen = loadSeen();
  const save = () => { try { localStorage.setItem(STORE, JSON.stringify([...seen])); } catch { /* private mode */ } };

  const queue = []; // hints waiting: { id, keys, text, sub, time?, top?, map?, target? }
  let cur = null;
  let timeLeft = 0;
  let started = false;
  let fence = null;
  let center = null;
  let questStep = null; // step the hint box last drew

  function render(h) {
    keysEl.innerHTML = (h.keys || []).map((k) => `<kbd class="${k.length > 1 ? 'wide' : ''}">${k}</kbd>`).join('');
    textEl.textContent = h.text;
    subEl.textContent = h.sub || '';
    el.classList.toggle('top', !!h.top);
    el.querySelector('.tut-next').hidden = !!h.top || !!h.quest; // cards: Enter takes the card; quest: do it to go on
    minimapEl()?.classList.toggle('tut-focus', !!h.map);
    spot.classList.toggle('show', !h.top && !!h.target);
    spot.classList.add('nodim'); // no slow-motion any more: the world runs, so it stays bright (ring only)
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
    if (quest.active) { queue.push(h); return; } // the quest's own hint stays up; these wait for it
    if (urgent) {
      if (cur) queue.unshift(cur);
      queue.unshift(h);
      showNext();
    } else {
      queue.push(h);
      if (!cur) showNext();
    }
  }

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

  // ---- starting quest ----
  const comboKeys = () => {
    const id = skills.unlockedIds().find((k) => COMBOS[k]);
    return id ? SKILLS[id].keys.map((k) => ARROW[k]) : [];
  };
  const comboName = () => SKILLS[skills.unlockedIds().find((k) => COMBOS[k])]?.name ?? 'your skill';

  /** The hint box for a quest step. */
  function questHint(step) {
    switch (step) {
      case 'move': return { keys: ['W', 'A', 'S', 'D'], target: 'kid', text: 'Move with W A S D' };
      case 'dash': return { keys: ['Shift'], target: 'kid', text: 'Press Shift to dash', sub: 'Nothing can hit you mid-dash: use it to slip past attacks' };
      case 'fight': return { keys: ['↑', '→', '↓', '←'], target: '#hud-beats', text: 'Press the arrow keys to play beats at monsters' };
      case 'skillCard': return { top: true, keys: ['←', '→', 'Enter'], text: 'Level up! Choose a skill', sub: 'Pick with ← →, take it with Enter' };
      case 'combo': return { keys: comboKeys(), target: '#hud-combos', text: `Play these beats in a row to cast ${comboName()}` };
      case 'instCard': return { top: true, keys: ['←', '→', 'Enter'], text: 'Level up! Choose a new instrument', sub: 'Pick with ← →, take it with Enter' };
      case 'switch': return { keys: ['Q', 'E'], target: '#hud-instruments', text: 'Press Q or E to switch instrument', sub: 'Each instrument plays its own version of every skill' };
      default: return null;
    }
  }

  function spawnInRing(n) {
    const a0 = Math.random() * Math.PI * 2;
    const out = [];
    for (let i = 0; i < n; i++) {
      const a = a0 + (i / n) * Math.PI * 2;
      out.push(enemies.spawn('stalker', center.x + Math.sin(a) * SPAWN_RING, center.z + Math.cos(a) * SPAWN_RING));
    }
    return out;
  }

  const quest = createTutorialQuest({
    events,
    hooks: {
      spawn: spawnInRing,
      offerSkills: () => levelUp.grant(levelUp.cards('unlock').slice(0, 3), 'Level up · choose a skill'),
      offerInstruments: () => levelUp.grant(levelUp.cards('inst'), 'Level up · choose an instrument'),
      comboKeys,
      onChange() {
        setQuestLine(quest.text);
        if (quest.step === questStep) return;
        questStep = quest.step;
        cur = { id: `quest-${questStep}`, quest: true, ...questHint(questStep) };
        render(cur);
      },
      onFinish() {
        fence?.release();
        levelUp.hold(false);
        endQuestHint();
        onQuestDone?.();
      },
    },
  });

  function endQuestHint() {
    questStep = null;
    if (cur?.quest) cur = null;
    showNext();
  }

  // Enter: next hint (skips what it was waiting for). Capture: before the pause / title screens act.
  // W A S D: the quest's first step counts them.
  function onKey(e) {
    if (quest.active && !e.repeat && !blocked()) quest.press(e.code);
    if (!cur || cur.top || cur.quest || blocked()) return;
    if (e.code !== 'Enter' && e.code !== 'NumpadEnter') return;
    e.preventDefault();
    e.stopImmediatePropagation();
    showNext();
  }
  window.addEventListener('keydown', onKey, true);

  return {
    /** New game from the title screen: forget every seen hint so they show again. */
    reset() {
      seen.clear();
      try { localStorage.removeItem(STORE); } catch { /* private mode */ }
      queue.length = 0;
      cur = null;
      showNext(); // queue is empty: hides the hint and the dim
      started = false;
    },
    /** The stage goal and the minimap (after the starting quest, or on a dev start). */
    begin() {
      if (started) return;
      started = true;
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
    /** New game: fence up around this point, then the quest's first step. */
    startQuest(at) {
      this.stopQuest();
      center = { x: at.x, z: at.z };
      fence = createTutorialFence(scene, center, FENCE_RADIUS);
      levelUp.hold(true);
      quest.start();
    },
    /** Quit / restart / another zone: drop the quest, the fence and its hint (no reward). */
    stopQuest() {
      fence?.dispose();
      fence = null;
      if (!quest.active) return;
      quest.stop();
      levelUp.hold(false);
      endQuestHint();
    },
    /** Fixed step, after the kid moved: hold it inside the fence, feed the quest. */
    stepQuest(dt) {
      if (!quest.active) return;
      clampToRing(player.position, center, FENCE_RADIUS);
      quest.update(dt, { dashing: player.state.dashTime > 0 });
    },
    get questActive() { return quest.active; },
    update(dt) {
      fence?.update(dt); // a released fence fades out, then disposes itself
      if (cur?.time && (timeLeft -= dt) <= 0) showNext();
      if (cur?.target) place();
    },
    dispose() {
      window.removeEventListener('keydown', onKey, true);
      this.stopQuest();
      spot.remove();
      minimapEl()?.classList.remove('tut-focus');
      el.remove();
    },
  };
}
