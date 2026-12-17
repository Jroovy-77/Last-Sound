import * as THREE from 'three';
import { INSTRUMENT_INFO } from '../config.js';
import { layered, propGroup } from './props.js';

// Drum specials VFX, same approach as guitarVfx.js: built only from the normal-attack prototype kit
// (vfx.kit): brush shards with ink twins, flash then hold then cut, drum red + white core, burn scars.
// Drum reads heavy: things go down into the floor (cracks, dust, debris) rather than out into the air.

const RED = INSTRUMENT_INFO.drum.color;
const WHITE = 0xffffff;
const rnd = (a, b) => a + Math.random() * (b - a);
const TAU = Math.PI * 2;

const geos = {
  drum: new THREE.CylinderGeometry(0.55, 0.5, 0.75, 16),
  skin: new THREE.CylinderGeometry(0.52, 0.52, 0.04, 20),
  stick: new THREE.CylinderGeometry(0.045, 0.06, 0.7, 6),
  heart: new THREE.SphereGeometry(0.16, 10, 8),
};

export function createDrumVfx(kit, scene) {
  const { shard, impact, debris, dust, embers, ringBurst, soundWaves, scars } = kit;
  const n = (base, k) => Math.max(1, Math.round(base * (kit.calm() ? 0.5 : 1) * (0.6 + 0.4 * k)));

  /** Cracks of burn running out from `at`, each a chain of bent strokes, with a white-hot shard
   *  skimming low along it. Shared by Ground Pound and Crescendo Slam. */
  function cracks(at, radius, k, count, size = 0.9) {
    const c = n(count, k);
    for (let i = 0; i < c; i++) {
      let a = (i / c) * TAU + rnd(-0.3, 0.3);
      const len = radius * rnd(0.7, 1);
      for (let d = 0.6; d < len; d += 0.65) {
        a += rnd(-0.18, 0.18);
        const dir = { x: Math.cos(a), z: Math.sin(a) };
        scars.stroke({ x: at.x + dir.x * d, z: at.z + dir.z * d }, dir, RED, size * (1 - d / (len * 1.6)));
      }
      shard(WHITE, { x: at.x, y: 0.15, z: at.z }, { x: Math.cos(a) * len * 8, y: 0, z: Math.sin(a) * len * 8 },
        { life: rnd(0.18, 0.26), drag: 8, w: 0.06 + 0.03 * k, len: 0.35, stretch: 0.05, delay: rnd(0, 0.03) });
    }
  }

  /** The heavy slam all the big drum hits share. */
  function slam(at, radius, k, power = 1) {
    impact(at, RED, (1.4 + 0.5 * k) * power);
    kit.ring(at, radius, RED);
    soundWaves(at, RED, radius, 2, { gap: 0.07, opacity: 0.8 + 0.2 * k });
    ringBurst(at, radius * 0.55, RED);
    cracks(at, radius, k, Math.round(7 * power));
    scars.splat(at, RED, 1.6 * power);
    dust(at, n(10 * power, k), radius * 0.7);
    debris({ x: at.x, y: 0.3, z: at.z }, null, n(12 * power, k), 1.3);
    embers({ x: at.x, y: 0.4, z: at.z }, RED, n(8 * power, k), 1.2);
  }

  return {
    /** Every drum special starts with this: a low red sound ring and a puff of dust at the kid's feet. */
    castIn(at, k) {
      soundWaves(at, RED, 1.3, 1, { life: 0.3, opacity: 0.6 + 0.3 * k });
      dust(at, n(3, k), 0.8);
    },

    // ---------------- Ground Pound ----------------
    /** The slam: white flash, a ragged shock ring, cracks of burn running out across the floor,
     *  shards skimming low along the ground, heavy dust and chunks. */
    pound(at, radius, k) {
      slam(at, radius, k);
    },
    /** An enemy caught in the slam: a hit flash and dust kicked up under it. */
    poundHit(pos, k) {
      impact(pos, RED, 0.55 + 0.25 * k);
      dust(pos, n(2, k), 0.5);
    },

    // ---------------- Marching Beat ----------------
    /** Every step: a small red footprint burnt into the floor and a puff of dust. */
    marchStep(at, k) {
      scars.splat(at, RED, 0.5 + 0.15 * k);
      soundWaves(at, RED, 0.8, 1, { life: 0.3, opacity: 1, start: 0.35 }); // red rim round the print: reads on dark asphalt // each step is a beat on the floor
      dust(at, 2, 0.5);
      embers({ x: at.x, y: 0.15, z: at.z }, RED, 2, 0.5);
    },
    /** Every 4th step (the downbeat): a stomp ring that hits, shards skimming out low. */
    marchBeat(at, radius, k) {
      // a big flat stomp ring on the floor (clean silhouette), a short flash, only a few shards
      kit.glow.emit({ p: { x: at.x, y: 0.3, z: at.z }, life: 0.1, w: 1.4, shape: 1, color: WHITE, alpha: 0.8 });
      kit.ring(at, radius * 1.1, RED);
      soundWaves(at, RED, radius * 1.1, 2, { gap: 0.07, life: 0.35, opacity: 1 });
      for (let i = 0, c = n(6, k); i < c; i++) {
        const a = (i / c) * TAU + rnd(-0.2, 0.2);
        shard(RED, { x: at.x + Math.cos(a) * 0.5, y: 0.2, z: at.z + Math.sin(a) * 0.5 }, { x: Math.cos(a) * 9, y: 0.5, z: Math.sin(a) * 9 },
          { life: 0.24, drag: 7, w: 0.1, len: 0.4, stretch: 0.05 });
      }
      scars.splat(at, RED, 1);
      dust(at, n(4, k), radius * 0.5);
    },
    /** While boosted and moving: wind streaks peel off the kid and trail behind (speed feedback).
     *  dir = the way the kid is moving. Called every ~0.05 s, so keep it light. */
    marchWind(at, dir, k) {
      const side = { x: -dir.z, z: dir.x };
      const c = kit.calm() ? 2 : 3;
      for (let i = 0; i < c; i++) {
        // a red wind ribbon starting just behind the kid's feet (never on the kid), streaming back
        const lat = (i - (c - 1) / 2) * 0.3 + rnd(-0.08, 0.08);
        const p = { x: at.x + side.x * lat - dir.x * 0.7, y: rnd(0.3, 0.8), z: at.z + side.z * lat - dir.z * 0.7 };
        const v = { x: -dir.x * rnd(6, 9), y: 0, z: -dir.z * rnd(6, 9) };
        const o = { life: rnd(0.28, 0.36), drag: 5, len: rnd(1, 1.4), stretch: 0.14 };
        // thin ink rim, wide red body, white core: red owns the fill
        kit.ink.emit({ p, v, ...o, w: 0.5, color: 0x0b0910, alpha: 0.35, delay: 0.012 });
        kit.glow.emit({ p, v, ...o, w: 0.4 + 0.06 * k, color: RED, alpha: 1 });
        kit.glow.emit({ p, v, ...o, life: o.life * 0.8, w: 0.11, color: WHITE, alpha: 1 });
      }
      if (Math.random() < 0.25) kit.ink.emit({ p: { x: at.x - dir.x * 0.8, y: 0.2, z: at.z - dir.z * 0.8 },
        v: { x: -dir.x * 1.5, y: 0.4, z: -dir.z * 1.5 }, life: 0.5, drag: 3, w: rnd(0.4, 0.7), shape: 1, color: 0x3a3028, alpha: 0.2 });
    },
    marchHit(pos, k) {
      impact(pos, RED, 0.45 + 0.2 * k);
    },
    // ---------------- Tremor Line ----------------
    /** One segment a->b of the line: the floor splits (burn strokes along it), white shards and
     *  chunks erupt upward out of the crack. i = segment index (the far end hits hardest). */
    tremorSeg(a, b, dir, width, k, i) {
      const mid = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
      const side = { x: -dir.z, z: dir.x };
      for (let j = 0; j < 2; j++) {
        const off = rnd(-0.25, 0.25);
        scars.stroke({ x: mid.x + side.x * off, z: mid.z + side.z * off }, dir, RED, 1.1);
      }
      for (let j = 0, c = n(5, k); j < c; j++) {
        const off = rnd(-width / 2, width / 2);
        const p = { x: mid.x + side.x * off, y: 0.1, z: mid.z + side.z * off };
        shard(j % 2 ? WHITE : RED, p, { x: side.x * off * 3, y: rnd(9, 14), z: side.z * off * 3 },
          { life: rnd(0.2, 0.3), drag: 7, w: 0.07 + 0.03 * k, len: rnd(0.3, 0.5), stretch: 0.06, delay: rnd(0, 0.03) });
      }
      soundWaves(mid, RED, width * 0.7, 1, { life: 0.25, opacity: 0.6 + 0.3 * k });
      debris({ x: mid.x, y: 0.2, z: mid.z }, null, n(4, k), 0.7);
      dust(mid, n(2, k), width * 0.5);
      if (i === 5) impact(b, RED, 0.9 + 0.4 * k);
    },
    /** An enemy launched off its feet by the line. */
    tremorHit(pos, k) {
      impact(pos, RED, 0.6 + 0.3 * k);
      for (let j = 0; j < 4; j++) {
        shard(WHITE, { x: pos.x, y: 0.3, z: pos.z }, { x: rnd(-2, 2), y: rnd(8, 12), z: rnd(-2, 2) },
          { life: 0.22, drag: 6, w: 0.06, len: 0.35, stretch: 0.05 });
      }
    },

    // ---------------- Heartbeat ----------------
    /** A red heart glowing over the kid's head while the block lasts, beating; burst when it ends. */
    heartGlow(k) {
      const heart = layered(geos.heart, k, RED, (g) => g.scale.setScalar(2.4));
      const prop = propGroup(scene, [heart]);
      let t = 0;
      let last = 1;
      return {
        object: prop.object,
        update(dt, pos) {
          t += dt;
          const ph = (t % 1.2) / 1.2; // lub-dub every 1.2 s
          if (ph < last && !kit.calm()) { // each beat: the block shows as a red rim round the kid and a halo on the heart
            soundWaves(pos, RED, 1.1, 2, { gap: 0.12, life: 0.35, opacity: 0.85, start: 0.6 });
            kit.glow.emit({ p: { x: pos.x, y: 2.05, z: pos.z }, life: 0.25, w: 1.4, shape: 1, color: RED, alpha: 0.5 });
            kit.glow.emit({ p: { x: pos.x, y: 2.05, z: pos.z }, life: 0.12, w: 0.6, shape: 1, color: WHITE, alpha: 0.8 });
          }
          last = ph;
          const beat = Math.max(Math.exp(-ph * 30), 0.8 * Math.exp(-Math.abs(ph - 0.12) * 30));
          prop.object.position.set(pos.x, 2.05, pos.z); // above the head: at the chest the kid hid it
          prop.object.scale.setScalar(1 + (kit.calm() ? 0 : beat * 0.8));
        },
        end(pos) {
          impact(pos, RED, 0.5 + 0.2 * k);
          prop.remove();
        },
        remove: prop.remove,
      };
    },
    /** One heartbeat: a big "lub" wave and a smaller "dub" right after (delay handled by the caller). */
    heartLub(at, radius, k) {
      impact(at, RED, 1 + 0.3 * k);
      kit.ring(at, radius, RED);
      soundWaves(at, RED, radius, 1, { life: 0.4, opacity: 0.9 + 0.1 * k });
      ringBurst(at, radius * 0.5, RED);
      embers({ x: at.x, y: 1, z: at.z }, RED, n(6, k), 0.8);
      scars.splat(at, RED, 0.7);
    },
    heartDub(at, radius, k) {
      soundWaves(at, RED, radius * 0.7, 2, { gap: 0.05, life: 0.3, opacity: 0.8 + 0.2 * k });
      ringBurst(at, radius * 0.3, RED);
      dust(at, n(3, k), radius * 0.4);
    },
    heartHit(pos, k) {
      impact(pos, RED, 0.4 + 0.2 * k);
    },

    // ---------------- War Drum Totem ----------------
    /** A war drum rises out of the floor; beats send shock rings off its skin; it shatters at the end. */
    totemProp(at, dir, k) {
      const body = layered(geos.drum, k, RED, (g) => { g.position.y = 0.4; });
      const skin = layered(geos.skin, k, 0xe8b8a0, (g) => { g.position.y = 0.8; }); // pale hide, not white: the body must read red
      const prop = propGroup(scene, [body, skin]);
      // the drum itself stands a little further out so it never hides the kid (hits stay centred on `at`)
      prop.object.position.set(at.x + dir.x * 0.6, 0, at.z + dir.z * 0.6);
      prop.object.scale.setScalar(0.1);
      impact(at, RED, 0.9 + 0.4 * k);
      cracks(at, 1.8, k, 5, 0.7);
      scars.splat(at, RED, 1.2);
      dust(at, n(8, k), 1.3);
      debris({ x: at.x, y: 0.3, z: at.z }, null, n(8, k), 1);
      let pulse = 0;
      let lure = 0;
      return {
        object: prop.object,
        update(dt, age) {
          prop.object.scale.setScalar(Math.min(1, 0.1 + age * 5));
          pulse = Math.max(0, pulse - dt * 6);
          skin.scale.set(1 + pulse * 0.25, 1, 1 + pulse * 0.25);
          if ((lure -= dt) <= 0 && !kit.calm()) { // a thin red note drifting up: "come here"
            lure = 0.25;
            kit.glow.emit({ p: { x: at.x + rnd(-0.4, 0.4), y: 0.9, z: at.z + rnd(-0.4, 0.4) }, v: { x: 0, y: rnd(1, 1.8), z: 0 },
              life: 0.6, drag: 1, w: 0.06, len: 0.16, stretch: 0.04, color: RED, alpha: 0.9 });
          }
        },
        /** One beat: the skin flashes, a shock ring rolls out over the hit radius, a taunt ripple further. */
        beat(radius, tauntRadius) {
          pulse = 1;
          const top = { x: at.x, y: 0.85, z: at.z };
          impact(top, RED, 0.6 + 0.2 * k);
          soundWaves(at, RED, radius, 2, { gap: 0.06, opacity: 0.8 + 0.2 * k });
          soundWaves(at, RED, tauntRadius, 1, { life: 0.5, opacity: 0.25, start: 0.5 });
          ringBurst(at, radius * 0.45, RED);
          dust(at, n(3, k), radius * 0.5);
        },
        shatter() {
          const p = { x: at.x, y: 0.5, z: at.z };
          impact(p, RED, 1 + 0.3 * k);
          for (let i = 0, c = n(14, k); i < c; i++) {
            const a = rnd(0, TAU);
            shard(i % 3 ? RED : WHITE, p, { x: Math.cos(a) * rnd(5, 9), y: rnd(1, 5), z: Math.sin(a) * rnd(5, 9) },
              { life: rnd(0.22, 0.38), drag: 7, w: rnd(0.06, 0.1), len: rnd(0.2, 0.4), stretch: 0.05 });
          }
          debris(p, null, n(8, k), 1);
          prop.remove();
        },
        remove: prop.remove,
      };
    },
    totemHit(pos, k) {
      impact(pos, RED, 0.4 + 0.2 * k);
    },

    // ---------------- Thunder Roll ----------------
    /** Two drumsticks spinning over the kid's head while the roll lasts. */
    thunderSticks(k) {
      const sticks = [0, 1].map(() => layered(geos.stick, k, RED));
      const prop = propGroup(scene, sticks);
      let t = 0;
      return {
        object: prop.object,
        update(dt, pos) {
          t += dt * 9;
          prop.object.position.set(pos.x, 1.95, pos.z);
          sticks.forEach((s, i) => {
            const a = t + i * Math.PI;
            s.position.set(Math.cos(a) * 0.35, 0, Math.sin(a) * 0.35);
            s.rotation.set(Math.PI / 2, 0, -a);
          });
        },
        /** A stick comes down: the near one flashes. */
        hit() { t += 1.2; },
        remove: prop.remove,
      };
    },
    /** A bolt from above onto the target: a column of white-hot shards, flash, black burn on the floor. */
    thunderStrike(at, k) {
      const top = 4.5;
      const steps = 7;
      let x = at.x + rnd(-0.5, 0.5);
      let z = at.z + rnd(-0.5, 0.5);
      for (let j = 0; j < steps; j++) {
        const t = j / steps;
        const nx = at.x + (x - at.x) * 0.5 + rnd(-0.2, 0.2);
        const nz = at.z + (z - at.z) * 0.5 + rnd(-0.2, 0.2);
        const y = top * (1 - t);
        const v = { x: (nx - x) * 4, y: -top / steps * 12, z: (nz - z) * 4 };
        shard(RED, { x, y, z }, v, { life: 0.22, drag: 12, w: 0.14 + 0.04 * k, len: top / steps * 1.3, stretch: 0.02, delay: t * 0.03 });
        kit.glow.emit({ p: { x, y, z }, v, life: 0.2, drag: 12, w: 0.06 + 0.02 * k, len: top / steps * 1.3, stretch: 0.02,
          color: WHITE, alpha: 1, delay: t * 0.03 }); // white-hot core over the red bolt
        x = nx; z = nz;
      }
      impact(at, RED, 0.8 + 0.4 * k);
      scars.splat(at, RED, 0.9);
      soundWaves(at, RED, 1.1, 1, { life: 0.22, opacity: 0.7 });
      embers({ x: at.x, y: 0.3, z: at.z }, RED, n(4, k), 0.9);
    },

    // ---------------- Crescendo Slam ----------------
    /** While charging (p 0..1): shards and dust are pulled in from the release radius, the kid glows hotter. */
    crescendoCharge(at, radius, p, k) {
      for (let i = 0, c = n(4 + p * 6, k); i < c; i++) {
        const a = rnd(0, TAU);
        const r = radius * rnd(0.8, 1.1);
        const from = { x: at.x + Math.cos(a) * r, y: rnd(0.2, 0.9), z: at.z + Math.sin(a) * r };
        shard(p > 0.8 && i % 2 ? WHITE : RED, from, { x: -Math.cos(a) * r * 5, y: 0, z: -Math.sin(a) * r * 5 },
          { life: rnd(0.16, 0.22), drag: 5, w: 0.05 + 0.04 * p, len: rnd(0.3, 0.5), stretch: 0.06 });
      }
      kit.glow.emit({ p: { x: at.x, y: 0.7, z: at.z }, life: 0.2, w: 0.6 + 1.2 * p, shape: 1, color: RED, alpha: 0.35 + 0.4 * p });
      if (p > 0.6) kit.glow.emit({ p: { x: at.x, y: 0.7, z: at.z }, life: 0.12, w: 0.4 + 0.6 * p, shape: 1, color: WHITE, alpha: 0.5 * p });
    },
    /** Release: the heavy slam, scaled by how long it charged. */
    crescendoRelease(at, radius, p, k) {
      slam(at, radius, k, 0.8 + 0.8 * p);
    },
    crescendoHit(pos, k) {
      impact(pos, RED, 0.6 + 0.3 * k);
    },
  };
}
