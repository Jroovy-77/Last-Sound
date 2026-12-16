import * as THREE from 'three';
import { TINT } from '../config.js';
import { hitsLine, hitsRing } from './attacks.js';
import { levelK, DUST, ASH, RUST } from '../fx/specialVfx.js';
import { FX_LAYER } from '../fx/outline.js';

// Behaviour of the 21 instrument specials (config.SPECIALS). Each one is (spec, ctx) -> dir the
// kid points, or null. spec is already level-scaled. Delayed and lasting parts run on combat's
// `after` / `addEffect`, so pause and zone changes stop them with everything else.

const TAU = Math.PI * 2;
const rnd = (a, b) => a + Math.random() * (b - a);
const xz = (p) => ({ x: p.x, z: p.z });
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/** Enemies that taunts, charms, roots and lures work on (not the boss heart / cage / mini-boss). */
const controllable = (e) => e.alive && !e.static && !e.boss;

/** Distance from p to the segment a-b. */
export function segDist(p, a, b) {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(p.x - a.x - dx * t, p.z - a.z - dz * t);
}

const geos = {
  drum: new THREE.CylinderGeometry(0.55, 0.5, 0.75, 16),
  skin: new THREE.CircleGeometry(0.52, 20).rotateX(-Math.PI / 2),
  body: new THREE.SphereGeometry(0.32, 14, 10),
  neck: new THREE.BoxGeometry(0.09, 0.7, 0.06),
  head: new THREE.BoxGeometry(0.15, 0.22, 0.05),
};

/** See-through prop (ghost guitar, war drum, floating pick): group on the FX layer, fresnel ghost material. */
function prop(scene, fx, parts) {
  const g = new THREE.Group();
  for (const [geo, color, opacity, set] of parts) {
    const m = new THREE.Mesh(geo, fx.ghostMaterial(color, opacity));
    m.layers.set(FX_LAYER);
    set?.(m);
    g.add(m);
  }
  scene.add(g);
  return {
    object: g,
    remove() {
      scene.remove(g);
      for (const m of g.children) m.material.dispose();
    },
  };
}

/** A lasting effect: `step(dt, age)` every step until `duration`, `end()` once (also on clear). */
function lasting(duration, step, end = () => {}) {
  let age = 0;
  let done = false;
  const dispose = () => { if (!done) { done = true; end(); } };
  return {
    update(dt) {
      age += dt;
      const keep = !done && step(dt, age) !== false && age < duration;
      if (!keep) dispose();
      return keep;
    },
    dispose,
  };
}

/** Fires fn every `every` s; the first call is immediate. */
function ticker(every) {
  let t = 0;
  return (dt, fn) => { if ((t -= dt) <= 0) { t += every; fn(); } };
}

export const SPECIAL_CASTS = {
  // ---------------- guitar ----------------
  chain(spec, c) {
    const done = new Set();
    let from = xz(c.player.position);
    let target = c.pick('nearest', spec.range);
    const dir = target ? c.dirTo(target) : c.facing();
    if (!target) c.fx.seg(from, { x: from.x + dir.x * 3, z: from.z + dir.z * 3 }, { color: c.tint, width: 0.04, life: 0.2, opacity: 0.5 * c.k, wave: 0.04, y: 0.8 });
    let damage = spec.damage;
    for (let i = 0; target && i < spec.jumps; i++) {
      const to = xz(target.position);
      const a = from;
      c.fx.seg(a, to, { color: c.tint, width: 0.035 + 0.035 * c.k, life: 0.28, opacity: 0.45 + 0.45 * c.k, wave: 0.07, core: 0.85, y: 0.8 });
      c.fx.ring(to, 0.5 + 0.3 * c.k, { color: c.tint, r0: 0.15, life: 0.25, opacity: 0.3 + 0.35 * c.k, y: 0.5 });
      c.after(0.2, () => { // the string fades into a few dust motes along its line
        for (let m = 1; m <= 3; m++) c.fx.motes({ x: a.x + ((to.x - a.x) * m) / 4, z: a.z + ((to.z - a.z) * m) / 4 }, { n: 2, k: c.k, color: c.tint, radius: 0.12, y: 0.8, rise: 0.4, size: 0.07 });
      });
      c.fx.spark(to, c.tint, c.k);
      done.add(target);
      c.hit(target, { ...spec, damage }, from);
      damage *= spec.falloff;
      from = to;
      target = c.enemies.list
        .filter((e) => e.alive && !done.has(e) && dist(e.position, to) <= spec.jumpRange)
        .sort((a, b) => dist(a.position, to) - dist(b.position, to))[0];
    }
    return dir;
  },

  sustain(spec, c) {
    const at = xz(c.player.position);
    const op = 0.5 + 0.4 * c.k;
    const ghost = prop(c.scene, c.fx, [
      [geos.body, c.tint, op, (m) => { m.position.y = 0.4; m.scale.set(1.1, 1, 0.4); }],
      [geos.body, c.tint, op, (m) => { m.position.y = 0.85; m.scale.set(0.8, 0.8, 0.35); }],
      [geos.neck, c.tint, op, (m) => { m.position.y = 1.4; }],
      [geos.head, c.tint, op, (m) => { m.position.y = 1.9; }],
    ]);
    ghost.object.position.set(at.x, 0, at.z);
    ghost.object.rotation.z = 0.18;
    c.fx.puff(at, { n: 8, k: c.k, radius: 0.8 });
    const notes = c.fx.orbit(c.tint, { n: 3, radius: 0.65 });
    const shoot = ticker(spec.tick);
    c.addEffect(lasting(spec.duration, (dt, age) => {
      const ending = spec.duration - age < 1;
      ghost.object.visible = !ending || Math.floor(age * 8) % 2 === 0; // blinks near the end
      notes.update(dt, at, ghost.object.visible ? 1 : 0.3);
      shoot(dt, () => {
        const t = c.enemies.list
          .filter((e) => e.alive && dist(e.position, at) <= spec.range + e.radius)
          .sort((a, b) => dist(a.position, at) - dist(b.position, at))[0];
        if (!t) return;
        c.fx.seg(at, xz(t.position), { color: c.tint, width: 0.04, life: 0.14, opacity: 0.4 + 0.4 * c.k, y: 0.8, core: 0.85 });
        c.hit(t, spec, at);
      });
    }, () => ghost.remove()));
    return null;
  },

  snare(spec, c) {
    const { at, dir } = c.spot(5);
    const base = Math.atan2(dir.x, dir.z);
    const pts = [0, 1, 2].map((i) => {
      const a = base + (i * TAU) / 3;
      return { x: at.x + Math.sin(a) * spec.radius, z: at.z + Math.cos(a) * spec.radius };
    });
    const sides = pts.map((p, i) => [p, pts[(i + 1) % 3]]);
    const lines = sides.map(([a, b]) => c.fx.seg(a, b, {
      color: c.tint, width: 0.03, life: spec.duration, opacity: 0.4 + 0.4 * c.k, y: 0.35, wave: 0.05, core: 0.85, taper: false,
    }));
    for (const p of pts) c.fx.puff(p, { n: 4, k: c.k, radius: 0.4 });
    const caught = new Set();
    c.addEffect(lasting(spec.duration, () => {
      for (const e of c.enemies.list) {
        if (!e.alive || e.static || caught.has(e)) continue;
        // inside the strings or touching one
        if (!sides.some(([a, b]) => segDist(e.position, a, b) <= e.radius + 0.15)) continue;
        caught.add(e);
        e.root = Math.max(e.root || 0, spec.rootTime * (e.boss ? 0.3 : 1));
        c.fx.spark(e.position, c.tint, c.k);
        c.hit(e, spec, at);
      }
    }, () => lines.forEach((l) => l.remove())));
    return dir;
  },

  power(spec, c) {
    const o = xz(c.player.position);
    const t = c.pick('nearest', spec.range);
    const dir = t ? c.dirTo(t) : c.facing();
    const end = { x: o.x + dir.x * spec.range, z: o.z + dir.z * spec.range };
    c.fx.seg(o, end, { color: c.tint, width: spec.width * 0.4, life: 0.4, opacity: 0.35 + 0.4 * c.k, y: 0.55, core: 0.4 });
    c.fx.seg(o, end, { color: 0xf3e6cc, width: spec.width * 0.1, life: 0.3, opacity: 0.5 + 0.45 * c.k, y: 0.57, core: 1 });
    for (let i = 1; i <= 4; i++) {
      const p = { x: o.x + (dir.x * spec.range * i) / 4.5, z: o.z + (dir.z * spec.range * i) / 4.5 };
      c.after(i * 0.03, () => c.fx.ring(p, spec.width, { color: c.tint, life: 0.3, opacity: 0.3 + 0.35 * c.k, y: 0.55, thick: 0.12 }));
    }
    if (spec.level >= 3) c.fx.strings(o, dir, spec.range);
    c.fx.puff(end, { n: 14, k: c.k, color: c.tint, radius: 1.4, alpha: 0.25, y: 0.5 });
    c.fx.shards(end, c.tint, { n: 12, k: c.k, speed: 7, up: 2 });
    c.fx.motes(end, { n: 14, k: c.k, color: c.tint });
    for (const e of hitsLine(c.enemies.list, o, dir, spec.range, spec.width)) c.hit(e, spec, o);
    return dir;
  },

  feedback(spec, c) {
    let stacks = 0;
    let still = 0;
    const tick = ticker(spec.tick);
    c.addEffect(lasting(spec.duration, (dt) => {
      if (c.player.state.moving) { stacks = 0; still = 0; } else still += dt;
      stacks = Math.min(spec.maxStacks, Math.floor(still / spec.stackTime) + 1);
      tick(dt, () => {
        const at = xz(c.player.position);
        const n = c.player.state.moving ? 1 : stacks;
        const radius = spec.radius + (n - 1) * spec.stackRadius;
        for (let i = 0; i < n; i++) {
          c.fx.ring(at, radius - i * 0.45, { color: c.tint, r0: radius - i * 0.45 - 0.2, life: spec.tick, opacity: 0.3 + 0.3 * c.k, thick: 0.14 });
        }
        for (const e of hitsRing(c.enemies.list, at, radius)) c.hit(e, { ...spec, damage: spec.damage * (1 + 0.35 * (n - 1)) }, at);
      });
    }));
    return null;
  },

  serenade(spec, c) {
    const o = xz(c.player.position);
    const charmed = c.enemies.list.filter((e) => controllable(e) && dist(e.position, o) <= spec.radius);
    c.fx.ring(o, spec.radius, { color: c.tint, life: 0.5, opacity: 0.3 + 0.35 * c.k, wobble: 0.12, thick: 0.25 });
    c.fx.motes(o, { n: 16, k: c.k, color: c.tint, radius: 1.5, rise: 1.6 });
    const notes = new Map(charmed.map((e) => [e, c.fx.orbit(c.tint, { n: 2, radius: 0.4, y: e.radius * 2 + 0.5 })]));
    const bite = ticker(0.6);
    c.addEffect(lasting(spec.duration, (dt) => {
      const fights = [];
      for (const e of charmed) {
        if (!e.alive) continue;
        notes.get(e).update(dt, e.position, 0.8);
        let other = null;
        for (const f of c.enemies.list) {
          if (f === e || !f.alive || f.static) continue;
          if (!other || dist(f.position, e.position) < dist(other.position, e.position)) other = f;
        }
        e.lure = { x: other?.position.x ?? e.position.x, z: other?.position.z ?? e.position.z, t: 0.2, harmless: true };
        if (other && dist(other.position, e.position) <= e.radius + other.radius + 0.3) fights.push([e, other]);
      }
      bite(dt, () => {
        for (const [e, other] of fights) if (other.alive) c.hit(other, spec, xz(e.position));
      });
    }));
    return null;
  },

  encore(spec, c) {
    c.setEncore(spec.duration);
    const pick = prop(c.scene, c.fx, [[new THREE.ConeGeometry(0.16, 0.3, 3), c.tint, 0.7 + 0.3 * c.k, (m) => { m.rotation.x = Math.PI; }]]);
    c.addEffect(lasting(spec.duration, (dt, age) => {
      if (!c.encorePending()) return false;
      const p = c.player.position;
      pick.object.position.set(p.x - 0.55, 1.6 + Math.sin(age * 4) * 0.07, p.z);
      pick.object.rotation.y = c.fx.calm ? 0 : age * 3;
    }, () => {
      c.fx.spark(pick.object.position, c.tint, c.k); // shatters on use
      c.fx.shards(pick.object.position, c.tint, { n: 10, k: c.k, speed: 3.5, up: 2, y: pick.object.position.y });
      c.fx.debris(pick.object.position, { n: 5, k: c.k, radius: 0.1 });
      pick.remove();
    }));
    return null;
  },

  // ---------------- drum ----------------
  pound(spec, c) {
    const at = xz(c.player.position);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * TAU + rnd(-0.3, 0.3);
      const r = spec.radius * rnd(0.7, 1);
      c.fx.bolt(at, { x: at.x + Math.cos(a) * r, z: at.z + Math.sin(a) * r }, { color: 0x1c1712, width: 0.05, life: spec.level >= 3 ? 3 : 1.3, opacity: 0.6 + 0.3 * c.k, jitter: 0.25, parts: 4, ink: true, mark: true });
    }
    c.fx.ring(at, spec.radius, { color: c.tint, life: 0.3, opacity: 0.35 + 0.4 * c.k, thick: 0.25 });
    c.fx.ring(at, spec.radius * 0.8, { color: DUST, r0: 0.5, life: 0.5, opacity: 0.35, thick: 0.35 });
    c.fx.puff(at, { n: 30, k: c.k, radius: spec.radius * 0.7 });
    c.fx.debris(at, { n: 10, k: c.k, radius: 1 });
    for (const e of hitsRing(c.enemies.list, at, spec.radius)) {
      c.hit(e, spec, at);
      if (e.alive) c.fx.motes(e.position, { n: 4, k: c.k, color: DUST, y: e.radius * 2 + 0.4, radius: 0.3, rise: 0.2 });
    }
    c.events.emit('quake', { at, radius: spec.radius, instrument: 'drum', step: 0 });
    return null;
  },

  march(spec, c) {
    c.player.boost(spec.speed, spec.duration);
    let last = xz(c.player.position);
    let walked = 0;
    let steps = 0;
    c.addEffect(lasting(spec.duration, () => {
      const at = xz(c.player.position);
      walked += dist(at, last);
      last = at;
      if (walked < spec.stepLength) return;
      walked = 0;
      steps++;
      c.fx.disc(at, 0.2, { color: c.tint, life: 0.9, opacity: 0.3 + 0.35 * c.k });
      if (steps % 4) return;
      c.fx.ring(at, spec.radius, { color: c.tint, life: 0.25, opacity: 0.3 + 0.35 * c.k });
      c.fx.puff(at, { n: 8, k: c.k, radius: 1 });
      for (const e of hitsRing(c.enemies.list, at, spec.radius)) c.hit(e, spec, at);
    }));
    return null;
  },

  tremor(spec, c) {
    const o = xz(c.player.position);
    const t = c.pick('densest', spec.range);
    const dir = t ? c.dirTo(t) : c.facing();
    const done = new Set();
    const parts = 6;
    for (let i = 0; i < parts; i++) {
      const a = { x: o.x + (dir.x * spec.range * i) / parts, z: o.z + (dir.z * spec.range * i) / parts };
      const b = { x: o.x + (dir.x * spec.range * (i + 1)) / parts, z: o.z + (dir.z * spec.range * (i + 1)) / parts };
      c.after(i * 0.05, () => {
        c.fx.bolt(a, b, { color: 0x1c1712, width: 0.07, life: spec.level >= 3 ? 3 : 1.4, opacity: 0.6 + 0.3 * c.k, jitter: 0.3, parts: 3, ink: true, mark: true });
        c.fx.debris(b, { n: 5, k: c.k, radius: spec.width / 2 });
        c.fx.puff(b, { n: 5, k: c.k, radius: spec.width / 2, color: c.tint, alpha: 0.2 });
        for (const e of c.enemies.list) {
          if (!e.alive || done.has(e) || segDist(e.position, a, b) > spec.width / 2 + e.radius) continue;
          done.add(e);
          if (!e.static && !e.boss) e.hop = 0.4; // launched off its feet
          c.hit(e, spec, a);
        }
      });
    }
    return dir;
  },

  heartbeat(spec, c) {
    c.player.addShield({ duration: spec.duration, blocks: 1 }, RUST); // no healing
    for (const t of [0.1, 1.3]) {
      c.after(t, () => {
        const at = xz(c.player.position);
        c.fx.ring(at, spec.radius, { color: c.tint, life: 0.5, opacity: 0.3 + 0.35 * c.k, thick: 0.22 });
        c.after(0.14, () => c.fx.ring(at, spec.radius * 0.6, { color: RUST, life: 0.4, opacity: 0.3 + 0.3 * c.k, thick: 0.18 }));
        for (const e of hitsRing(c.enemies.list, at, spec.radius)) c.hit(e, spec, at);
      });
    }
    return null;
  },

  totem(spec, c) {
    const f = c.facing();
    const at = { x: c.player.position.x + f.x * 1.2, z: c.player.position.z + f.z * 1.2 };
    const drum = prop(c.scene, c.fx, [
      [geos.drum, c.tint, 0.45, (m) => { m.position.y = 0.4; }],
      [geos.skin, 0xe8dcc4, 0.6, (m) => { m.position.y = 0.79; }],
    ]);
    drum.object.position.set(at.x, 0, at.z);
    drum.object.scale.setScalar(0.1);
    c.fx.puff(at, { n: 26, k: c.k, radius: 1.3 });
    c.fx.puff(at, { n: 14, k: c.k, radius: 0.35, alpha: 0.3, y: 0.4 }); // dust pillar it rises out of
    c.fx.debris(at, { n: 8, k: c.k });
    const beat = ticker(spec.tick);
    c.addEffect(lasting(spec.duration, (dt, age) => {
      drum.object.scale.setScalar(Math.min(1, 0.1 + age * 5)); // rises out of the ground
      for (const e of c.enemies.list) {
        if (controllable(e) && dist(e.position, at) <= spec.tauntRadius) e.lure = { x: at.x, z: at.z, t: 0.2 };
      }
      beat(dt, () => {
        c.fx.ring({ x: at.x, z: at.z }, 0.9, { color: 0xf3e6cc, r0: 0.3, life: 0.25, opacity: 0.5 + 0.3 * c.k, y: 0.84, thick: 0.1 }); // skin pulse
        c.fx.ring({ x: at.x, z: at.z }, spec.radius, { color: c.tint, r0: 0.5, life: 0.35, opacity: 0.3 + 0.35 * c.k, y: 0.5, wobble: 0.1 });
        c.fx.ring(at, spec.radius, { color: DUST, life: 0.35, opacity: 0.35 });
        for (const e of hitsRing(c.enemies.list, at, spec.radius)) c.hit(e, spec, at);
      });
    }, () => {
      c.fx.puff(at, { n: 12, k: c.k, radius: 0.8, color: ASH });
      drum.remove();
    }));
    return null;
  },

  thunder(spec, c) {
    const sticks = c.fx.orbit(c.tint, { n: 2, radius: 0.35, y: 1.9 });
    const strike = ticker(spec.tick);
    c.addEffect(lasting(spec.duration, (dt) => {
      sticks.update(dt, c.player.position);
      strike(dt, () => {
        const t = c.pick('nearest', spec.range);
        if (!t) return;
        const at = xz(t.position);
        const top = { x: at.x + rnd(-0.8, 0.8), y: 4.5, z: at.z - 1.6 }; // strikes down from the sky
        c.fx.bolt(top, { x: at.x, y: 0.1, z: at.z }, { color: 0xe9c9a8, width: 0.05, life: 0.22, opacity: 0.55 + 0.4 * c.k, jitter: 0.5, parts: 6, core: 1 });
        c.fx.disc(at, 0.8, { color: 0x14100c, life: 1.2, opacity: 0.45 });
        c.fx.ring(at, 1.2, { color: RUST, r0: 0.2, life: 0.25, opacity: 0.4 + 0.4 * c.k, thick: 0.14 });
        c.fx.spark(at, c.tint, c.k);
        c.hit(t, spec, at);
      });
    }));
    return null;
  },

  crescendo(spec, c) {
    if (c.charging()) return null; // Lv5's second cast while still charging
    const release = (p) => {
      const at = xz(c.player.position);
      const radius = spec.radius * (1 + 1.2 * p);
      c.fx.ring(at, radius, { color: c.tint, life: 0.45, opacity: (0.3 + 0.4 * c.k) * (0.7 + 0.3 * p), thick: 0.2 + 0.2 * p });
      c.fx.ring(at, radius * 0.7, { color: DUST, life: 0.4, opacity: 0.4, thick: 0.3 });
      c.fx.puff(at, { n: 20 + p * 24, k: c.k, radius: radius * 0.6 });
      c.fx.debris(at, { n: 6 + p * 12, k: c.k, radius: 1.2 });
      for (const e of hitsRing(c.enemies.list, at, radius)) c.hit(e, { ...spec, damage: spec.damage * (1 + 1.5 * p) }, at);
      c.events.emit('quake', { at, radius, instrument: 'drum', step: 0 });
      if (p > 0.8) c.kick();
    };
    let p = 0;
    let fired = false;
    const suck = ticker(0.18);
    const fire = () => { if (!fired) { fired = true; release(p); } };
    c.setCharging(true);
    c.addEffect({
      update(dt) {
        p = Math.min(1, p + dt / spec.charge);
        const at = xz(c.player.position);
        suck(dt, () => {
          c.fx.ring(at, 0.4, { color: c.tint, r0: spec.radius * (1 + 1.2 * p), life: 0.18, opacity: (0.2 + 0.3 * c.k) * (0.5 + 1.0 * p), thick: 0.12 + 0.12 * p });
          c.fx.puff(at, { n: 8, k: c.k, radius: 1.5 + p * 1.5, inward: true });
        });
        // moving (or full charge) releases it
        if (p < 1 && !(c.player.state.moving && p > 0.15)) return true;
        fire();
        c.setCharging(false);
        return false;
      },
      dispose() { c.setCharging(false); },
    });
    return null;
  },

  // ---------------- flute ----------------
  gale(spec, c) {
    const t = c.pick('densest', spec.range);
    const dir = c.player.state.moving || !t ? c.facing() : c.dirTo(t);
    const o = xz(c.player.position);
    const done = new Set();
    let last = o;
    c.player.gale(dir, spec.range, 0.24);
    c.fx.puff(o, { n: 10, k: c.k, radius: 1 });
    c.addEffect(lasting(0.3, () => {
      const at = xz(c.player.position);
      const side = { x: dir.z, z: -dir.x };
      for (const s of [-0.3, 0, 0.3]) { // ribbon trail
        c.fx.seg(
          { x: last.x + side.x * s, z: last.z + side.z * s }, { x: at.x + side.x * s, z: at.z + side.z * s },
          { color: s ? c.tint : 0xe6eef0, width: s ? 0.045 : 0.035, life: 0.4, opacity: 0.35 + 0.4 * c.k, y: 0.6 + s * 0.6, core: s ? 0.5 : 1 },
        );
      }
      for (const e of c.enemies.list) {
        if (!e.alive || done.has(e) || segDist(e.position, last, at) > spec.width / 2 + e.radius) continue;
        done.add(e);
        c.hit(e, spec, last);
      }
      last = at;
    }));
    return dir;
  },

  frost(spec, c) {
    const at = xz(c.player.position);
    c.fx.ring(at, spec.radius, { color: 0xa6cfe2, life: 0.6, opacity: 0.45 + 0.4 * c.k, thick: 0.2, wobble: 0.1 }); // vivid icy blue rim, not white
    c.fx.disc(at, spec.radius, { color: c.tint, life: 1.2, opacity: 0.2 + 0.18 * c.k });
    c.fx.puff(at, { n: 24, k: c.k, color: c.tint, radius: spec.radius * 0.6, alpha: 0.2 });
    for (const e of hitsRing(c.enemies.list, at, spec.radius)) {
      c.hit(e, spec, at);
      const flecks = c.fx.orbit(0xdcebf2, { n: 3, radius: e.radius + 0.15, y: e.radius + 0.3, size: 0.12 });
      c.addEffect(lasting(spec.slowTime, (dt) => {
        if (!e.alive) return false;
        flecks.update(dt, e.position, 0.9 * c.k + 0.2);
      }));
    }
    return null;
  },

  whirl(spec, c) {
    const { at, dir } = c.spot(spec.range, 'densest');
    const tick = ticker(spec.tick);
    const column = c.fx.vortex(c.tint, { radius: spec.radius * 0.8, height: 2.6, k: c.k });
    c.addEffect(lasting(spec.duration, (dt) => {
      column.update(dt, at, 0.6 + 0.4 * c.k);
      tick(dt, () => {
        c.fx.puff(at, { n: 10, k: c.k, radius: spec.radius * 0.8, inward: true });
        c.fx.ring(at, 0.4, { color: c.tint, r0: spec.radius, life: spec.tick, opacity: 0.25 + 0.3 * c.k, thick: 0.12 });
        for (const e of hitsRing(c.enemies.list, at, spec.radius)) c.hit(e, spec, at);
      });
    }));
    return dir;
  },

  trill(spec, c) {
    const o = xz(c.player.position);
    const t = c.pick('farthest', spec.range);
    const dir = t ? c.dirTo(t) : c.facing();
    const end = { x: o.x + dir.x * spec.range, z: o.z + dir.z * spec.range };
    c.fx.seg(o, end, { color: c.tint, width: 0.1, life: 0.35, opacity: 0.4 + 0.4 * c.k, core: 0.5 });
    c.fx.seg(o, end, { color: 0xeef4f5, width: 0.03, life: 0.3, opacity: 0.6 + 0.4 * c.k, y: 0.72, core: 1 });
    for (let d = 1.5; d < spec.range; d += 1.6) {
      const p = { x: o.x + dir.x * d, z: o.z + dir.z * d };
      c.after(d * 0.008, () => c.fx.ring(p, 0.55, { color: c.tint, r0: 0.05, life: 0.22, opacity: 0.3 + 0.35 * c.k, y: 0.7, thick: 0.08 }));
    }
    for (const e of hitsLine(c.enemies.list, o, dir, spec.range, spec.width)) {
      if (e.dome) c.fx.ring(e.position, e.dome, { color: c.tint, r0: e.dome * 0.6, life: 0.5, opacity: 0.5, y: 0.4, thick: 0.2, wobble: 0.1 });
      c.fx.spark(e.position, c.tint, c.k);
      c.hit(e, spec, o);
    }
    return dir;
  },

  fog(spec, c) {
    const follow = () => xz(c.player.position);
    const patches = [1, 0.75, 0.5].map((s, i) => c.fx.disc(follow(), spec.radius * s, {
      color: c.tint, life: spec.duration, opacity: 0.16 + 0.1 * c.k, y: 0.4 + i * 0.45, follow,
    }));
    c.player.setGhost(true);
    const wander = ticker(0.9);
    const lost = new Map();
    c.addEffect(lasting(spec.duration, (dt) => {
      const o = follow();
      wander(dt, () => {
        c.fx.puff(o, { n: 8, k: c.k, color: c.tint, radius: spec.radius * 0.7, alpha: 0.18, y: 0.6 });
        for (const e of c.enemies.list) {
          if (!controllable(e) || dist(e.position, o) > spec.radius * 2.2) continue;
          lost.set(e, { x: e.position.x + rnd(-3, 3), z: e.position.z + rnd(-3, 3) });
          c.fx.motes(e.position, { n: 2, k: c.k, color: DUST, y: e.radius * 2 + 0.6, radius: 0.15 });
        }
      });
      for (const [e, to] of lost) if (e.alive) e.lure = { x: to.x, z: to.z, t: 0.2 };
    }, () => {
      patches.forEach((p) => p.remove());
      c.player.setGhost(false);
    }));
    return null;
  },

  pied(spec, c) {
    const { at, dir } = c.spot(spec.range, 'densest');
    const o = xz(c.player.position);
    const side = { x: dir.z, z: -dir.x };
    let prev = o;
    for (let i = 1; i <= 10; i++) { // curved note line from the kid to the spot
      const t = i / 10;
      const bend = Math.sin(t * Math.PI) * 1.4;
      const p = { x: o.x + (at.x - o.x) * t + side.x * bend, z: o.z + (at.z - o.z) * t + side.z * bend };
      c.fx.seg(prev, p, { color: c.tint, width: 0.03, life: 0.9, opacity: 0.35 + 0.4 * c.k, y: 0.75, core: 0.8 });
      c.fx.motes(p, { n: 2, k: c.k, color: c.tint, radius: 0.1, y: 0.8, rise: 0.4 });
      prev = p;
    }
    const led = c.enemies.list.filter((e) => controllable(e) && dist(e.position, at) <= spec.radius);
    const notes = c.fx.orbit(c.tint, { n: 4, radius: 0.8 });
    c.addEffect(lasting(spec.duration, (dt) => {
      notes.update(dt, at, c.k);
      for (const e of led) if (e.alive) e.lure = { x: at.x, z: at.z, t: 0.2 };
    }));
    return dir;
  },

  clear(spec, c) {
    const at = xz(c.player.position);
    // the veil is blown away with the rest of the fog
    c.fx.ring(at, spec.radius * 1.6, { color: 0xe6eef0, life: 0.7, opacity: 0.35 + 0.35 * c.k, thick: 0.3, wobble: 0.15 });
    c.fx.ring(at, spec.radius, { color: c.tint, life: 0.5, opacity: 0.3 + 0.35 * c.k, thick: 0.25 });
    c.fx.puff(at, { n: 24, k: c.k, radius: spec.radius });
    c.fx.clearAir(spec.duration);
    c.setRangeBuff(spec.rangeBuff, spec.duration);
    c.events.emit('clearAir', { at, radius: spec.radius * 5 });
    return null;
  },
};

export const specialTint = (instrument) => TINT[instrument];
export { levelK };
