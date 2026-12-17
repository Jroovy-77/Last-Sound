import { INSTRUMENT_INFO } from '../config.js';

// Drum specials VFX, same approach as guitarVfx.js: built only from the normal-attack prototype kit
// (vfx.kit): brush shards with ink twins, flash then hold then cut, drum red + white core, burn scars.
// Drum reads heavy: things go down into the floor (cracks, dust, debris) rather than out into the air.
// Moves are moved over one at a time; the rest still draw through fx/specialVfx.js.

const RED = INSTRUMENT_INFO.drum.color;
const WHITE = 0xffffff;
const rnd = (a, b) => a + Math.random() * (b - a);
const TAU = Math.PI * 2;

export function createDrumVfx(kit) {
  const { shard, impact, debris, dust, embers, ringBurst, soundWaves, scars } = kit;
  const n = (base, k) => Math.max(1, Math.round(base * (kit.calm() ? 0.5 : 1) * (0.6 + 0.4 * k)));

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
      impact(at, RED, 1.4 + 0.5 * k);
      kit.ring(at, radius, RED);
      soundWaves(at, RED, radius, 2, { gap: 0.07, opacity: 0.8 + 0.2 * k });
      ringBurst(at, radius * 0.55, RED);
      // cracks: a chain of burn strokes out from the centre, each crack slightly bent
      const cracks = n(7, k);
      for (let i = 0; i < cracks; i++) {
        let a = (i / cracks) * TAU + rnd(-0.3, 0.3);
        const len = radius * rnd(0.7, 1);
        for (let d = 0.6; d < len; d += 0.65) {
          a += rnd(-0.18, 0.18);
          const dir = { x: Math.cos(a), z: Math.sin(a) };
          scars.stroke({ x: at.x + dir.x * d, z: at.z + dir.z * d }, dir, RED, 0.9 * (1 - d / (len * 1.6)));
        }
        // a white-hot shard skims low along the crack
        shard(WHITE, { x: at.x, y: 0.15, z: at.z }, { x: Math.cos(a) * len * 8, y: 0, z: Math.sin(a) * len * 8 },
          { life: rnd(0.18, 0.26), drag: 8, w: 0.06 + 0.03 * k, len: 0.35, stretch: 0.05, delay: rnd(0, 0.03) });
      }
      scars.splat(at, RED, 1.6);
      dust(at, n(10, k), radius * 0.7);
      debris({ x: at.x, y: 0.3, z: at.z }, null, n(12, k), 1.3);
      embers({ x: at.x, y: 0.4, z: at.z }, RED, n(8, k), 1.2);
    },
    /** An enemy caught in the slam: a hit flash and dust kicked up under it. */
    poundHit(pos, k) {
      impact(pos, RED, 0.55 + 0.25 * k);
      dust(pos, n(2, k), 0.5);
    },

    // ---------------- Marching Beat ----------------
    /** Every step: a small red footprint burnt into the floor and a puff of dust. */
    marchStep(at, k) {
      scars.splat(at, RED, 0.35 + 0.1 * k);
      dust(at, 1, 0.4);
      embers({ x: at.x, y: 0.15, z: at.z }, RED, 1, 0.4);
    },
    /** Every 4th step (the downbeat): a stomp ring that hits, shards skimming out low. */
    marchBeat(at, radius, k) {
      soundWaves(at, RED, radius, 1, { life: 0.3, opacity: 0.7 + 0.25 * k });
      ringBurst(at, radius * 0.4, RED);
      scars.splat(at, RED, 0.8);
      dust(at, n(3, k), radius * 0.5);
    },
    /** While boosted and moving: wind streaks peel off the kid and trail behind (speed feedback).
     *  dir = the way the kid is moving. Called every ~0.05 s, so keep it light. */
    marchWind(at, dir, k) {
      const side = { x: -dir.z, z: dir.x };
      const c = kit.calm() ? 2 : 4;
      for (let i = 0; i < c; i++) {
        const lat = rnd(-0.45, 0.45);
        const p = { x: at.x + side.x * lat - dir.x * 0.2, y: rnd(0.25, 1.2), z: at.z + side.z * lat - dir.z * 0.2 };
        const s = rnd(6, 10);
        const white = Math.random() < 0.35;
        shard(white ? WHITE : RED, p, { x: -dir.x * s, y: rnd(0, 0.4), z: -dir.z * s },
          { life: rnd(0.22, 0.32), drag: 5, w: white ? 0.05 : 0.08 + 0.03 * k, len: rnd(0.7, 1.1), stretch: 0.09 });
      }
      if (Math.random() < 0.3) kit.ink.emit({ p: { x: at.x - dir.x * 0.4, y: 0.2, z: at.z - dir.z * 0.4 },
        v: { x: -dir.x * 1.5, y: 0.4, z: -dir.z * 1.5 }, life: 0.5, drag: 3, w: rnd(0.4, 0.7), shape: 1, color: 0x3a3028, alpha: 0.25 });
    },
    marchHit(pos, k) {
      impact(pos, RED, 0.45 + 0.2 * k);
    },
  };
}
