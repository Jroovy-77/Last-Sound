// Starting quest + a few first-time hints.
// New game: the starting quest (world/tutorialQuest.js) runs inside a fence of light at the stage
// spawn: the bar (the 4 chords ↑ ↓ ← →, each on its own group placed for its attack, one press each) →
// dash → skill card → the combo, one key at a time → instrument card → switch. Every new action is forced:
// the world holds still (core/slowmo.js at 0) until that key is pressed, other game keys are swallowed, and
// the world goes black and white (the first stop also pushes the camera in). Walking is never taught
// (keepDetail 3.1). The quest line counts it.
// After the quest, and on a ?zone= dev start: the stage goal and the minimap, then the open exit.
// Those hints show once per player (localStorage). ?tutreset shows them all again.
import * as THREE from 'three';
import { COMBOS, SKILLS, TUTORIAL_OPENING, CHORD_KEYS } from '../config.js';
import { createTutorialQuest } from './tutorialQuest.js';
import { clampToRing, createTutorialFence } from '../fx/tutorialFence.js';

const ARROW = { C: '↑', G: '→', Am: '↓', F: '←' };
const STORE = 'lastSound.tutSeen';
const SHOW_FOR = 6; // seconds, for hints that only explain (no action to wait for)
const PAD = 10; // px of light around the highlighted HUD part
const GAP = 14; // px between the ring and its hint (and the screen edge)
const FENCE_RADIUS = 7; // m, around the stage spawn
const SPAWN_RING = 4.5; // m from the fence centre: where the quest's monsters appear
const CODE = Object.fromEntries(Object.entries(CHORD_KEYS).map(([code, chord]) => [chord, code])); // chord → key code
const BAR = ['C', 'Am', 'F', 'G']; // ↑ ↓ ← → (up, down, left, right)
// The bar's groups: one per chord, placed for that chord's guitar attack (config NORMAL_ATTACKS) so the
// player sees what each arrow does. at(i, n) → [m ahead of the kid (up the screen), m to its side], already in
// reach: the world stops as soon as they are out of the ground, the group moved along if the kid walked off.
const ring = (i, n, r) => [Math.cos((i / n) * Math.PI * 2) * r, Math.sin((i / n) * Math.PI * 2) * r];
const FORMATIONS = {
  C: { n: 1, at: () => [2.5, 0],
    sub: '↑ strikes straight ahead: one monster' }, // line, 5 m, 1 target
  Am: { n: 6, at: (i, n) => ring(i, n, 1.7),
    sub: '↓ hits everything around you' }, // ring, 2 m
  F: { n: 1, at: () => [6, 0],
    sub: '← shoots the farthest monster, even far away' }, // projectile, 10 m, farthest
  G: { n: 3, at: (i) => [[2.4, 0], [2.9, -0.5], [2.9, 0.5]][i],
    sub: '→ sweeps a cone ahead: the whole group at once' }, // cone 90°, 4 m, densest
};
const BAR_FOES = BAR.reduce((n, c) => n + FORMATIONS[c].n, 0);
const HELD_BACK = new Set(['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft', 'ShiftLeft', 'ShiftRight', 'KeyQ', 'KeyE', 'Space']);
// steps that teach by stopping the world: each waits for the last step to play out first (runGuide)
const GUIDED = new Set(['bar', 'dash', 'combo', 'switch']);
const CARD_STEPS = new Set(['skillCard', 'instCard']); // ...and so do the cards (dealt with their hint)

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
  // the forced steps (keepDetail 3.1): sim time scale (core/slowmo.js, 0 = the world holds still)
  slowmo = null,
  // camera shots (main.js): gray = the world in black and white · cam = { target, zoom, lerp } or null
  setCinema = () => {},
  // true while skill VFX are still on screen (fx/vfx.js): a new step waits for them
  fxBusy = () => false,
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
  let gate = null; // { codes: Set, onPass }: the world holds still until one of codes is pressed
  let guide = null; // { step, i, wait, t, slow }: where the current step's forced presses are
  let shot = null; // { cam, enemy? }: the camera of the current shot (follows the kid, or the kid and its monster)
  let settle = null; // { t, fn }: run fn once the last step's kills and skill VFX played out (stepGap..stepMax)
  let held = null; // a guided step's hint, shown once the step has settled
  let lead = 0; // real s of play left before the quest's first step (the intro and the stage banner finish first)

  function render(h) {
    keysEl.classList.toggle('all', h.active === 'all');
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
      case 'bar': return { keys: ['↑', '↓', '←', '→'], target: 'kid', text: 'Each arrow attacks its own way', sub: 'Defeat them all' };
      case 'dash': return { keys: ['Shift'], target: 'kid', text: 'Press Shift to dash', sub: 'Nothing can hit you mid-dash: use it to slip past attacks' };
      case 'skillCard': return { top: true, keys: ['←', '→', 'Enter'], text: 'Level up! Choose a skill', sub: 'Pick with ← →, take it with Enter' };
      case 'combo': return { keys: comboKeys(), active: 'all', target: '#hud-combos', text: `Now cast ${comboName()} on your own`, sub: `${comboKeys().join(' ')} in a row · Defeat them all` };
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
      const e = enemies.spawn('stalker', center.x + Math.sin(a) * SPAWN_RING, center.z + Math.cos(a) * SPAWN_RING);
      e.hp = e.maxHp = TUTORIAL_OPENING.foeHp; // the quest's monsters fall to one hit: every press lands as a kill
      out.push(e);
    }
    return out;
  }

  const fwd = new THREE.Vector3();
  /** One chord's group for the bar, around the kid as FORMATIONS places it; slow, one hit each. "Ahead" is up
   *  the screen (the hint box sits under the kid), and the kid turns to face it. */
  function spawnFormation(f) {
    let fx = Math.sin(player.state.facing);
    let fz = Math.cos(player.state.facing);
    if (camera) {
      camera.getWorldDirection(fwd);
      const l = Math.hypot(fwd.x, fwd.z) || 1;
      fx = fwd.x / l;
      fz = fwd.z / l;
      player.state.facing = Math.atan2(fx, fz);
    }
    const out = [];
    for (let i = 0; i < f.n; i++) {
      const [ahead, side] = f.at(i, f.n);
      const e = enemies.spawn('stalker', player.position.x + fx * ahead + fz * side, player.position.z + fz * ahead - fx * side);
      e.hp = e.maxHp = TUTORIAL_OPENING.foeHp;
      e.speed = TUTORIAL_OPENING.formSpeed; // walks in slowly: time to see the shape before the press
      out.push(e);
    }
    return out;
  }

  const quest = createTutorialQuest({
    events,
    barCount: BAR_FOES,
    barSpawn: false, // the bar's groups come from runGuide, one chord at a time
    hooks: {
      spawn: spawnInRing,
      offerSkills: () => dealLater(levelUp.cards('unlock').slice(0, 3), 'Level up · choose a skill'),
      offerInstruments: () => dealLater(levelUp.cards('inst'), 'Level up · choose an instrument'),
      comboKeys,
      onChange() {
        setQuestLine(quest.text);
        if (quest.step === questStep) return;
        questStep = quest.step;
        const hint = { id: `quest-${questStep}`, quest: true, ...questHint(questStep) };
        if (!GUIDED.has(questStep) && !CARD_STEPS.has(questStep)) { held = null; cur = hint; render(cur); return; }
        held = hint; // shown when the step has settled (runGuide, or with its card in dealLater)
        if (cur?.quest) { cur = null; el.classList.remove('show'); spot.classList.remove('show'); }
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

  /** Hold the world still and show what to press; only codes go through (other game keys are swallowed). */
  // opts.zoom: camera for the wait (null = as in play) · opts.enemy: frame it with the kid · opts.release: s back
  function freeze(codes, hint, onPass, { zoom = TUTORIAL_OPENING.gateZoom, enemy = null, release = 0.15 } = {}) {
    gate = { codes: new Set(codes), onPass, release };
    slowmo?.hold(0);
    cinema(zoom, enemy);
    cur = { id: 'quest-gate', quest: true, ...hint };
    render(cur);
  }

  function passGate() {
    const g = gate;
    gate = null;
    slowmo?.release(g.release); // the press itself is handled by the game on the next step
    cut();
    g.onPass?.();
  }

  function unfreeze() {
    gate = null;
    slowmo?.release(0);
    cut();
  }

  /** Black and white, and (zoom) the camera pushed in on the kid, or between the kid and enemy. */
  function cinema(zoom, enemy = null) {
    shot = zoom ? { enemy, cam: { target: { x: player.position.x, y: 0, z: player.position.z }, zoom, lerp: 5 } } : null;
    setCinema({ gray: true, cam: shot?.cam ?? null });
  }

  function cut() {
    shot = null;
    setCinema({ gray: false, cam: null });
  }

  /** Per frame: keep the shot's camera on the kid (and its monster). */
  function trackShot() {
    if (!shot) return;
    const e = shot.enemy;
    shot.cam.target.x = e ? (player.position.x + e.position.x) / 2 : player.position.x;
    shot.cam.target.z = e ? (player.position.z + e.position.z) / 2 : player.position.z;
  }

  const distTo = (e) => Math.hypot(e.position.x - player.position.x, e.position.z - player.position.z);
  const comboChords = () => SKILLS[skills.unlockedIds().find((k) => COMBOS[k])]?.keys ?? [];

  /** Something still playing out: a monster's death, or skill VFX. */
  const busy = () => enemies.list.some((e) => e.dying > 0) || fxBusy();

  /** Run fn once the last step played out: at least stepGap real s, longer while busy (up to stepMax). */
  function afterSettle(fn, min = TUTORIAL_OPENING.stepGap, max = TUTORIAL_OPENING.stepMax) { settle = { t: 0, fn, min, max }; }

  /** The bar's next chord: its group comes up now; its stop waits barGap..barMax for the last kills to play out. */
  function nextGroup() {
    guide.foes = spawnFormation(FORMATIONS[BAR[guide.i]]);
    guide.anchor = { x: player.position.x, z: player.position.z };
    guide.askedT = null;
    quest.adopt(guide.foes);
    guide.hold = true;
    const step = guide.step;
    afterSettle(() => {
      if (guide?.step !== step) return;
      guide.hold = false;
      if (held) { cur = held; held = null; render(cur); }
    }, TUTORIAL_OPENING.barGap, TUTORIAL_OPENING.barMax);
  }

  function runSettle(dt) {
    if (!settle || blocked()) return;
    settle.t += dt;
    if (settle.t < settle.min || (busy() && settle.t < settle.max)) return;
    const fn = settle.fn;
    settle = null;
    fn();
  }

  /** A card step: say now whether there is a card (the quest skips the step if not), deal it once settled. */
  function dealLater(cards, heading) {
    if (!cards.length) return false;
    afterSettle(() => {
      if (!quest.active) return;
      if (held) { cur = held; held = null; render(cur); }
      levelUp.grant(cards, heading);
    });
    return true;
  }

  /** Each step's forced presses, in real time (the world may be held still). */
  function runGuide(dt) {
    const step = quest.step;
    if (!step || gate || blocked()) return;
    if (guide?.step !== step) {
      guide = { step, i: 0, wait: 0, t: 0, hold: GUIDED.has(step) };
      // a new step waits for the last one's hit, kill and VFX to play out (the bar: its first group comes up)
      if (step === 'bar') nextGroup();
      else if (guide.hold) afterSettle(() => {
        if (guide?.step !== step) return;
        guide.hold = false;
        if (held) { cur = held; held = null; render(cur); }
      });
    }
    if (guide.hold) return;
    guide.t += dt;
    if ((guide.wait -= dt) > 0) return;
    if (step === 'bar' && guide.i < BAR.length) {
      const chord = BAR[guide.i];
      const f = FORMATIONS[chord];
      const alive = guide.foes.filter((e) => e.alive);
      if (!alive.length) { // the group is down: the next one comes up now, its stop waits for the deaths to play out
        guide.i++;
        if (guide.i < BAR.length) nextGroup();
        return;
      }
      if (guide.askedT != null && guide.t - guide.askedT < 2) return;
      if (alive.some((e) => e.spawning > TUTORIAL_OPENING.crawlLeft)) return;
      const dx = player.position.x - guide.anchor.x; // the kid walked off: the group keeps its shape around it
      const dz = player.position.z - guide.anchor.z;
      if (Math.hypot(dx, dz) > 0.2) for (const e of alive) { e.position.x += dx; e.position.z += dz; }
      guide.anchor = { x: player.position.x, z: player.position.z };
      const first = guide.i === 0; // the game's first press: the camera pushes in on its monster
      freeze([CODE[chord]], {
        keys: BAR.map((c) => ARROW[c]), active: guide.i, target: 'kid',
        text: `Chord ${guide.i + 1} of 4: press ${ARROW[chord]}`, sub: f.sub,
      }, null, first ? { zoom: TUTORIAL_OPENING.zoom, enemy: alive[0], release: TUTORIAL_OPENING.releaseTime } : { zoom: null });
      guide.askedT = guide.t; // one press per group: wait for its kills (asked again if they somehow live on)
    } else if (step === 'dash' && guide.i === 0) {
      guide.i = 1;
      freeze(['ShiftLeft', 'ShiftRight'], {
        keys: ['Shift'], active: 0, target: 'kid', text: 'Press Shift to dash',
        sub: 'Nothing can hit you mid-dash: use it to slip past attacks',
      });
    } else if (step === 'combo' && guide.i < 3) {
      const chords = comboChords();
      if (chords.length < 3) return;
      const i = guide.i;
      freeze([CODE[chords[i]]], {
        keys: chords.map((c) => ARROW[c]), active: i, target: '#hud-combos',
        text: `${comboName()}: key ${i + 1} of 3, press ${ARROW[chords[i]]}`,
        sub: `Play ${chords.map((c) => ARROW[c]).join(' ')} in a row to cast your skill`,
      }, () => { guide.i++; guide.wait = 0.15; });
    } else if (step === 'combo' && guide.i === 3) {
      guide.i++;
      guide.t = 0;
      cur = { id: 'quest-combo-free', quest: true, ...questHint('combo') };
      render(cur);
    } else if (step === 'combo' && guide.i === 4 && quest.casts === 0 && guide.t > 1.5) {
      guide.i = 0; // the cast didn't come out (too slow, or interrupted): walk it again
    } else if (step === 'switch' && guide.i === 0) {
      guide.i = 1;
      freeze(['KeyQ', 'KeyE'], {
        keys: ['Q', 'E'], active: 'all', target: '#hud-instruments', text: 'Press Q or E to switch instrument',
        sub: 'Each instrument plays its own version of every skill',
      });
    }
  }

  // Enter: next hint (skips what it was waiting for). Capture: before the pause / title screens act.
  // A forced step: its key goes through to the game, other game keys are held back.
  function onKey(e) {
    if (gate && !blocked()) {
      if (gate.codes.has(e.code)) { if (!e.repeat) passGate(); return; }
      if (HELD_BACK.has(e.code)) { e.preventDefault(); e.stopImmediatePropagation(); }
      return;
    }
    if (!cur || cur.top || cur.quest || blocked()) return;
    if (e.code !== 'Enter' && e.code !== 'NumpadEnter') return;
    e.preventDefault();
    e.stopImmediatePropagation();
    showNext();
  }
  window.addEventListener('keydown', onKey, true);

  /** Quest hints: the key to press now is lit (keys already played dim). */
  function keyVisuals() {
    if (!quest.step || !cur?.quest) return;
    const active = cur.active ?? null;
    [...keysEl.children].forEach((k, i) => {
      k.classList.toggle('on', active === 'all' || i === active);
      k.classList.toggle('done', typeof cur.active === 'number' && i < cur.active);
    });
  }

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
      lead = TUTORIAL_OPENING.startDelay; // counts only while the game runs (after the intro cutscene)
    },
    /** Quit / restart / another zone: drop the quest, the fence and its hint (no reward). */
    stopQuest() {
      fence?.dispose();
      fence = null;
      unfreeze();
      guide = null;
      settle = null;
      held = null;
      const waiting = lead > 0;
      lead = 0;
      if (waiting) levelUp.hold(false);
      if (!quest.active) return;
      quest.stop();
      levelUp.hold(false);
      endQuestHint();
    },
    /** Fixed step, after the kid moved: hold it inside the fence, feed the quest. */
    stepQuest(dt) {
      if (!quest.active && !(lead > 0)) return;
      clampToRing(player.position, center, FENCE_RADIUS);
      if (!quest.active) return;
      quest.update(dt, { dashing: player.state.dashTime > 0 });
    },
    get questActive() { return quest.active || lead > 0; },
    /** The quest's step (null when it is not running). */
    update(dt) {
      fence?.update(dt); // a released fence fades out, then disposes itself
      if (lead > 0 && (lead -= dt) <= 0) quest.start();
      if (quest.active) { runSettle(dt); runGuide(dt); }
      trackShot();
      keyVisuals();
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
