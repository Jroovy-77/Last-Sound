import * as THREE from 'three';
import { CINEMATIC, CAMERA } from '../config.js';

// Short in-game camera shots (docs/superpowers/plans/keepdetail-4-8/00-cinematic.md): the camera
// leaves the kid, visits each shot (pan, hold with a name card), then comes back. The sim waits
// while it runs; Space skips. cinePose is a pure timeline (tests/cinematic.test.js).

const smooth = (u) => u * u * u * (u * (u * 6 - 15) + 10); // smootherstep: gentle start and stop (no jolt)
const lerp = (a, b, u) => a + (b - a) * u;

/**
 * Camera pose at time t.
 * shots: [{ at: {x, z}, zoom?, hold?, pan?, back?, push? }], home: {x, z} where the camera starts and ends.
 * pan: s to reach this shot, back (last shot only): s to return home; both default to cfg.
 * @returns {{ phase: 'lead'|'pan'|'hold'|'back'|'done', shot: number, target: {x:number,z:number}, zoom: number }}
 */
export function cinePose(t, shots, home, cfg = CINEMATIC) {
  const base = CAMERA.pitchDeg; // play pitch, deg
  const point = (i) => (i < 0 ? { x: home.x, z: home.z, y: 0, zoom: 1, tilt: base } : { x: shots[i].at.x, z: shots[i].at.z, y: shots[i].lift ?? 0, zoom: shots[i].zoom ?? cfg.zoom, tilt: shots[i].tilt ?? base });
  // long moves rise a little mid-way (a fly-over: the eye keeps its bearings, nothing whips past)
  const arc = (from, to) => Math.min(cfg.arcMax ?? 0, Math.max(0, (Math.hypot(to.x - from.x, to.z - from.z) - (cfg.arcFrom ?? 15)) / 60));
  const pose = (phase, shot, from, to, u, lift = 0) => ({
    phase,
    shot,
    target: { x: lerp(from.x, to.x, u), y: lerp(from.y, to.y, u), z: lerp(from.z, to.z, u) },
    zoom: lerp(from.zoom, to.zoom, u) * (1 + lift * Math.sin(Math.PI * u)),
    tilt: lerp(from.tilt, to.tilt, u),
  });
  let start = 0;
  if (t < cfg.lead) return pose('lead', -1, point(-1), point(-1), 0);
  start += cfg.lead;
  for (let i = 0; i < shots.length; i++) {
    const pan = shots[i].pan ?? cfg.pan;
    const from = i ? { ...point(i - 1), zoom: point(i - 1).zoom * (shots[i - 1].push ?? 1) } : point(-1); // after its push
    if (t < start + pan) return pose('pan', i, from, point(i), smooth((t - start) / pan), arc(from, point(i)));
    start += pan;
    const hold = shots[i].hold ?? cfg.hold;
    if (t < start + hold) { // push (optional): the camera creeps in to zoom × push over the hold
      const p = point(i);
      return pose('hold', i, p, { ...p, zoom: p.zoom * (shots[i].push ?? 1) }, smooth((t - start) / hold));
    }
    start += hold;
  }
  const last = shots.length - 1;
  const end = { ...point(last), zoom: point(last).zoom * (shots[last]?.push ?? 1) };
  const back = shots[last]?.back ?? cfg.back;
  if (t < start + back) return pose('back', last, end, point(-1), smooth((t - start) / back), arc(end, point(-1)));
  return pose('done', -1, point(-1), point(-1), 0);
}

/** Total length of a run (s). */
export function cineLength(shots, cfg = CINEMATIC) {
  const back = shots[shots.length - 1]?.back ?? cfg.back;
  return cfg.lead + shots.reduce((s, sh) => s + (sh.pan ?? cfg.pan) + (sh.hold ?? cfg.hold), 0) + back;
}

/** Pan time for a move of `dist` m: far moves take longer so the eye can follow. */
export function panTime(dist, cfg = CINEMATIC) {
  return Math.min(cfg.panMax, Math.max(cfg.pan, dist / cfg.panSpeed));
}

/**
 * Runner + name card + letterbox. play(shots, home) -> Promise resolved when done or skipped.
 * Each shot may carry a card: { title, sub, line? } shown while the camera holds on it (line: the
 * epithet, world/story.js), and `say`: the narrator's subtitle, from the moment the camera sets off
 * for that shot until it leaves. narrate(text, s) shows a subtitle outside a run (boss intro).
 */
export function createCinematic(root, cfg = CINEMATIC) {
  const bars = document.createElement('div');
  bars.id = 'cine-bars';
  const card = document.createElement('div');
  card.id = 'cine-card';
  card.innerHTML = '<span class="sub"></span><span class="title"></span><span class="rule"></span><span class="line"></span>';
  const say = document.createElement('div');
  say.id = 'cine-say';
  root.append(bars, card, say);
  let sayText = '';
  let sayLeft = 0; // narrate(): seconds left

  function setSay(text) {
    if (text === sayText) return;
    sayText = text;
    say.classList.remove('show');
    if (!text) return;
    say.textContent = text;
    void say.offsetWidth;
    say.classList.add('show');
  }

  let run = null; // { shots, home, t, total, done, cardShot }
  const camTarget = new THREE.Vector3(); // iso.follow lerps toward it

  function showCard(shot) {
    const c = shot?.card;
    if (!c) { card.classList.remove('show'); return; }
    card.querySelector('.title').textContent = c.title;
    card.querySelector('.sub').textContent = c.sub ?? '';
    card.querySelector('.line').textContent = c.line ?? '';
    card.style.animationDuration = `${shot.hold ?? cfg.hold}s`; // the card lasts as long as the hold
    card.classList.remove('show');
    void card.offsetWidth; // restart the CSS animation
    card.classList.add('show');
  }

  function finish() {
    if (!run) return;
    run.onEnd?.(); // e.g. stop the narrator when Space skips
    const done = run.done;
    run = null;
    bars.classList.remove('on');
    root.classList.remove('cine');
    card.classList.remove('show');
    setSay('');
    done();
  }

  return {
    get active() { return !!run; },

    /** opts: onShot(i) when the camera sets off for shot i (narrator voice), onEnd() when done or skipped. */
    play(shots, home, { onShot, onEnd } = {}) {
      if (run) finish();
      if (!shots.length) return Promise.resolve();
      return new Promise((done) => {
        run = { shots, home: { x: home.x, z: home.z }, t: 0, total: cineLength(shots, cfg), done, cardShot: -1, shot: -1, shotT: 0, onShot, onEnd };
        bars.classList.add('on');
        root.classList.add('cine'); // style.css: HUD steps back while the shot runs
      });
    },

    /** Advance (sim time). Space skips the rest. */
    update(dt, input) {
      if (!run) return;
      if (input?.wasPressed('Space')) { finish(); return; }
      run.t += dt;
      if (run.t >= run.total) { finish(); return; }
      const p = cinePose(run.t, run.shots, run.home, cfg);
      if (p.shot > run.shot && p.phase !== 'back') { run.shot = p.shot; run.shotT = 0; run.onShot?.(p.shot); }
      run.shotT += dt;
      const sh = run.shots[p.shot];
      const sayOn = p.phase !== 'back' && p.phase !== 'done' && sh?.say && run.shotT < (sh.sayFor ?? Infinity); // sayFor: s the line is up (its voice)
      setSay(sayOn ? sh.say : '');
      const onCard = p.phase === 'hold' ? p.shot : -1;
      if (onCard !== run.cardShot) {
        run.cardShot = onCard;
        if (onCard >= 0) showCard(run.shots[onCard]);
        else card.classList.remove('show');
      }
    },

    /** Camera override while running, else null. */
    get camera() {
      if (!run) return null;
      const p = cinePose(run.t, run.shots, run.home, cfg);
      camTarget.x = p.target.x;
      camTarget.z = p.target.z;
      camTarget.y = p.target.y;
      return { target: camTarget, zoom: p.zoom, lerp: cfg.lerp, tilt: p.tilt };
    },

    /** A narrator subtitle for `seconds` of sim time, outside a run (e.g. the boss intro). */
    narrate(text, seconds) {
      sayLeft = seconds;
      setSay(text);
    },
    /** Advance narrate() (call each step while it may be up). */
    tickSay(dt) {
      if (sayLeft <= 0) return;
      if ((sayLeft -= dt) <= 0) setSay('');
    },

    /** Stop at once (zone change, restart). */
    cancel() { finish(); sayLeft = 0; setSay(''); },
  };
}
