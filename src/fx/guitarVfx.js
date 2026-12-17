import * as THREE from 'three';
import { INSTRUMENT_INFO } from '../config.js';
import { FX_LAYER } from './outline.js';

// Guitar specials VFX (docs/superpowers/specs/2026-12-17-guitar-specials-vfx-design.md).
// Built only from the normal-attack prototype kit (vfx.kit): brush shards with ink twins, flash then
// hold then cut, instrument orange + white core, burn scars on the floor. Props (ghost guitar, strings,
// pick) keep their shape and are redrawn orange with a white core and a dark ink shell.
// Specials read bigger than a normal attack: more shards, an impact on every target, a scar each time.

const ORANGE = INSTRUMENT_INFO.guitar.color;
const WHITE = 0xffffff;
const INK = 0x0b0910;
const rnd = (a, b) => a + Math.random() * (b - a);
const TAU = Math.PI * 2;

const geos = {
  body: new THREE.SphereGeometry(0.32, 14, 10),
  neck: new THREE.BoxGeometry(0.09, 0.7, 0.06),
  pick: new THREE.ConeGeometry(0.34, 0.62, 3), // ~2x: read as an active buff
  string: new THREE.BoxGeometry(1, 0.075, 0.075), // thick enough to read on the asphalt
};

/** One prop part as three nested meshes: ink shell (back faces), orange body, white core. */
function layered(geo, k, set) {
  const g = new THREE.Group();
  const parts = [
    [INK, 0.55, 1.22, THREE.BackSide, THREE.NormalBlending],
    [ORANGE, 0.55 + 0.35 * k, 1, THREE.FrontSide, THREE.AdditiveBlending],
    [WHITE, 0.45 + 0.35 * k, 0.55, THREE.FrontSide, THREE.AdditiveBlending],
  ];
  for (const [color, opacity, scale, side, blending] of parts) {
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side, blending }));
    m.scale.setScalar(scale);
    m.layers.set(FX_LAYER);
    g.add(m);
  }
  set?.(g);
  return g;
}

function propGroup(scene, children) {
  const g = new THREE.Group();
  for (const c of children) g.add(c);
  scene.add(g);
  return {
    object: g,
    remove() {
      scene.remove(g);
      g.traverse((m) => m.material?.dispose());
    },
  };
}

export function createGuitarVfx(kit, scene) {
  const { shard, volley, impact, debris, embers, ringBurst, soundWaves, soundArcs, scars, glow } = kit;
  const n = (base, k) => Math.max(1, Math.round(base * (kit.calm() ? 0.5 : 1) * (0.6 + 0.4 * k)));
  const dirOf = (a, b) => {
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const d = Math.hypot(dx, dz) || 1;
    return { dir: { x: dx / d, z: dz / d }, d };
  };

  /** Shards burst out of a point in every direction (prop shatter / end). */
  function burst(at, k, count, speed = 9) {
    const p = { x: at.x, y: at.y ?? 0.8, z: at.z };
    for (let i = 0, c = n(count, k); i < c; i++) {
      const a = rnd(0, TAU);
      const s = rnd(0.6, 1.1) * speed;
      shard(ORANGE, p, { x: Math.cos(a) * s, y: rnd(0, 4), z: Math.sin(a) * s },
        { life: rnd(0.22, 0.4), drag: 7, w: rnd(0.06, 0.1), len: rnd(0.2, 0.4), stretch: 0.05 });
    }
  }

  let lastStacks = 0; // Feedback Loop: shards only when the stack count grows
  return {
    /** Every guitar special starts with this: a small orange sound ring and embers off the kid. */
    castIn(at, k) {
      lastStacks = 0;
      soundWaves(at, ORANGE, 1.4, 1, { life: 0.3, opacity: 0.6 + 0.3 * k });
      embers({ x: at.x, y: 0.9, z: at.z }, ORANGE, n(5, k), 0.7);
    },

    // ---------------- Chain Strum ----------------
    /** One jump of the chain: a brush strike from `from` to `to`; i = jump index (later jumps smaller). */
    chainJump(from, to, k, i = 0) {
      const { dir, d } = dirOf(from, to);
      const s = Math.pow(0.82, i);
      kit.line(from, dir, d, (0.55 + 0.45 * k) * s, ORANGE);
      // bolt core: a chain of white-hot shards laid along the jump (each with its ink twin = dark rim)
      const steps = Math.max(3, Math.round(d * 1.6));
      for (let j = 0; j < steps; j++) {
        const t = (j + Math.random() * 0.6) / steps;
        const off = (Math.random() - 0.5) * 0.25; // a little jag sideways, like an arc
        const p = { x: from.x + dir.x * d * t - dir.z * off, y: rnd(0.55, 0.85), z: from.z + dir.z * d * t + dir.x * off };
        shard(WHITE, p, { x: dir.x * 3, y: 0, z: dir.z * 3 },
          { life: rnd(0.18, 0.26), drag: 8, w: 0.05 + 0.03 * k, len: (d / steps) * 1.3, stretch: 0.02, delay: t * 0.05 });
      }
      impact(to, ORANGE, (0.8 + 0.5 * k) * s);
      scars.stroke(to, dir, ORANGE, 0.9 + 0.4 * s);
    },
    /** No target: a short strike forward. */
    chainMiss(from, dir, k) {
      kit.line(from, dir, 3, 0.5 + 0.3 * k, ORANGE);
    },

    // ---------------- Sustain ----------------
    sustainProp(at, k) {
      const body = layered(geos.body, k, (g) => { g.position.y = 0.55; g.scale.set(1, 1.15, 0.4); });
      const neck = layered(geos.neck, k, (g) => { g.position.y = 1.15; });
      const prop = propGroup(scene, [body, neck]);
      prop.object.position.set(at.x + 0.9, 0, at.z - 0.3); // beside the kid, not hidden behind them
      prop.object.scale.setScalar(1.35);
      prop.object.rotation.z = 0.18;
      soundWaves(at, ORANGE, 2.2, 2);
      scars.splat(at, ORANGE, 0.9);
      embers({ x: at.x, y: 0.8, z: at.z }, ORANGE, n(6, k));
      let hum = 0;
      return {
        object: prop.object,
        update(dt, ending, age) {
          prop.object.visible = !ending || kit.calm() || Math.floor(age * 8) % 2 === 0;
          if ((hum -= dt) <= 0 && prop.object.visible) {
            hum = 0.18;
            glow.emit({ p: { x: at.x + rnd(-0.3, 0.3), y: rnd(0.5, 1.4), z: at.z + rnd(-0.3, 0.3) },
              v: { x: 0, y: rnd(0.6, 1.2), z: 0 }, life: 0.5, drag: 1, w: 0.05, len: 0.1, stretch: 0.03, color: ORANGE, alpha: 0.8 });
          }
        },
        remove: prop.remove,
      };
    },
    sustainShot(from, to, k) {
      const { dir, d } = dirOf(from, to);
      volley(from, dir, d, 0.08, n(6, k), ORANGE, 0.2);
      impact(to, ORANGE, 0.55 + 0.25 * k);
      scars.stroke(to, dir, ORANGE, 0.7);
    },
    sustainEnd(at, k) {
      burst({ x: at.x, y: 0.9, z: at.z }, k, 14);
      debris({ x: at.x, y: 0.8, z: at.z }, null, n(6, k), 0.8);
    },

    // ---------------- String Snare ----------------
    /** Three held strings between the triangle's corners; hums while it lasts. */
    snareStrings(pts, k) {
      const strings = pts.map((a, i) => {
        const b = pts[(i + 1) % pts.length];
        const { d } = dirOf(a, b);
        const g = layered(geos.string, k, (s) => {
          s.position.set((a.x + b.x) / 2, 0.35, (a.z + b.z) / 2);
          s.rotation.y = -Math.atan2(b.z - a.z, b.x - a.x);
          s.scale.set(d, 1, 1);
        });
        return g;
      });
      const prop = propGroup(scene, strings);
      for (const p of pts) {
        impact(p, ORANGE, 0.6 + 0.3 * k);
        scars.splat(p, ORANGE, 0.6);
      }
      let t = 0;
      return {
        object: prop.object,
        update(dt) {
          t += dt;
          if (kit.calm()) return;
          strings.forEach((s, i) => { s.position.y = 0.35 + Math.sin(t * 40 + i) * 0.015; });
          if (Math.random() < dt * 6) {
            const a = pts[Math.floor(Math.random() * 3)];
            embers({ x: a.x, y: 0.4, z: a.z }, ORANGE, 1, 0.5);
          }
        },
        remove: prop.remove,
      };
    },
    /** An enemy hit the string a-b: flash on it, shards run along the string both ways. */
    snareCatch(at, a, b, k) {
      impact(at, ORANGE, 0.8 + 0.4 * k);
      for (const end of [a, b]) {
        const { dir, d } = dirOf(at, end);
        volley(at, dir, Math.min(d, 2.5), 0.06, n(5, k), ORANGE, 0.1);
      }
      scars.stroke(at, dirOf(a, b).dir, ORANGE, 0.8);
    },

    // ---------------- Power Chord ----------------
    power(o, dir, range, width, k) {
      kit.line(o, dir, range, width * (0.9 + 0.4 * k), ORANGE);
      volley(o, dir, range, 0.1, n(22, k), ORANGE, width); // denser than any normal attack
      soundArcs(o, dir, Math.min(range, 9), ORANGE, Math.PI / 6, 3);
      const end = { x: o.x + dir.x * range, z: o.z + dir.z * range };
      for (let i = 1; i <= 4; i++) {
        const p = { x: o.x + (dir.x * range * i) / 4.5, z: o.z + (dir.z * range * i) / 4.5 };
        scars.stroke(p, dir, ORANGE, 1.2);
      }
      impact(end, ORANGE, 1.3 + 0.5 * k);
      debris({ x: end.x, y: 0.6, z: end.z }, null, n(10, k), 1.2);
      scars.splat(end, ORANGE, 1.5);
    },
    /** Ring flash along the beam (kept from the old look, now a ragged brush ring). */
    powerRing(p) {
      kit.ring(p, 1.1, ORANGE);
    },

    // ---------------- Feedback Loop ----------------
    /** End of the loop: a ring of burn strokes on the floor where the rims were. */
    feedbackEnd(at, radius, k) {
      const c = n(10, k);
      for (let i = 0; i < c; i++) {
        const a = (i / c) * TAU + rnd(-0.15, 0.15);
        const p = { x: at.x + Math.cos(a) * radius, z: at.z + Math.sin(a) * radius };
        scars.stroke(p, { x: -Math.sin(a), z: Math.cos(a) }, ORANGE, 0.75); // tangent to the ring
      }
    },
    /** Every tick: brush sound rims, one per stack. Shards burst only when the stack count grows
     *  (a full ring every 0.5 s for 6 s buried the fight). */
    feedbackPulse(at, radius, stacks, k) {
      soundWaves(at, ORANGE, radius, stacks, { gap: 0.05, life: 0.45, opacity: 0.6 + 0.3 * k, start: 0.6 });
      if (stacks > lastStacks) ringBurst(at, radius * 0.6, ORANGE);
      lastStacks = stacks;
    },

    // ---------------- Serenade ----------------
    serenadeCast(o, radius, k) {
      soundWaves(o, ORANGE, radius, 3, { gap: 0.08, opacity: 0.85 + 0.15 * k });
      ringBurst(o, radius * 0.35, ORANGE);
      embers({ x: o.x, y: 0.6, z: o.z }, ORANGE, n(10, k), 0.8);
    },
    /** Notes circling a charmed enemy: glowing orange dots with a white core and a dark shell. */
    serenadeNotes(e, k) {
      let t = rnd(0, TAU);
      let spark = 0;
      return {
        update(dt, pos, a) {
          t += dt * 3;
          if ((spark -= dt) > 0) return;
          spark = 0.07;
          for (let i = 0; i < 2; i++) {
            const ang = t + i * Math.PI;
            const p = { x: pos.x + Math.cos(ang) * 0.45, y: (e.radius ?? 0.4) * 2 + 0.5, z: pos.z + Math.sin(ang) * 0.45 };
            kit.ink.emit({ p, life: 0.2, w: 0.42, shape: 1, color: INK, alpha: 0.6 * a });
            glow.emit({ p, life: 0.2, w: 0.3 + 0.06 * k, shape: 1, color: ORANGE, alpha: a });
            glow.emit({ p, life: 0.2, w: 0.12, shape: 1, color: WHITE, alpha: 0.9 * a });
          }
        },
      };
    },
    serenadeBite(from, to, k) {
      const { dir } = dirOf(from, to);
      impact(to, ORANGE, 0.5 + 0.2 * k);
      scars.stroke(to, dir, ORANGE, 0.6);
    },

    // ---------------- Encore Riff ----------------
    encorePick(k) {
      const pick = layered(geos.pick, k, (g) => { g.rotation.x = Math.PI; });
      const prop = propGroup(scene, [pick]);
      let trail = 0;
      return {
        object: prop.object,
        update(age, pos, dt = 0.016) {
          prop.object.position.set(pos.x - 0.55, 1.6 + Math.sin(age * 4) * 0.07, pos.z);
          prop.object.rotation.y = kit.calm() ? 0 : age * 3;
          if ((trail -= dt) <= 0) {
            trail = 0.12;
            const p = prop.object.position;
            glow.emit({ p: { x: p.x, y: p.y, z: p.z }, life: 0.16, w: 0.9, shape: 1, color: ORANGE, alpha: 0.35 }); // halo
            glow.emit({ p: { x: p.x, y: p.y, z: p.z }, v: { x: 0, y: -0.4, z: 0 }, life: 0.35, drag: 1,
              w: 0.06, len: 0.14, stretch: 0.04, color: ORANGE, alpha: 0.85 });
          }
        },
        shatter() {
          const p = prop.object.position;
          impact(p, ORANGE, 0.7 + 0.3 * k);
          burst({ x: p.x, y: p.y, z: p.z }, k, 10, 7);
        },
        remove: prop.remove,
      };
    },
  };
}
