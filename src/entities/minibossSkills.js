import { MINIBOSS } from '../config.js';
import { hitsCone } from '../combat/attacks.js';

// Miniboss move runners: pure logic (no three.js / DOM), driven by miniboss.js each frame.
// Each runner returns event lists; the caller wires them to VFX / damage / movement.
//   sweep (The Hush): tell locks origin + direction, flash before the hit, wide cone hit at
//   the end of the tell, then recover. The wipe travels toward side = dir rotated +90 deg (xz).

const EPS = 1e-9;
const unit = (x, z) => {
  const l = Math.hypot(x, z);
  return l > EPS ? { x: x / l, z: z / l } : null;
};
const kidTarget = (ctx) => [{ alive: true, position: { x: ctx.kid.x, z: ctx.kid.z }, radius: ctx.kidR }];

export function createSweep(cfg = MINIBOSS.sweep) {
  let cd = 0; // seconds until the next sweep may start
  let t = 0;
  let flashed = false;
  let hit = false;
  let at = null;
  let dir = null;

  const sweep = {
    busy: false,
    get dir() { return dir ? { ...dir } : null; },

    ready(ctx) {
      if (sweep.busy || cd > 0) return false;
      const f = unit(ctx.facing.x, ctx.facing.z);
      if (!f) return false;
      return hitsCone(kidTarget(ctx), ctx.me, f, cfg.range * cfg.trigger, cfg.angle).length > 0;
    },

    start(ctx) {
      at = { x: ctx.me.x, z: ctx.me.z };
      dir = unit(ctx.kid.x - ctx.me.x, ctx.kid.z - ctx.me.z) || unit(ctx.facing.x, ctx.facing.z) || { x: 0, z: 1 };
      sweep.busy = true;
      t = 0;
      flashed = false;
      hit = false;
      return [{ type: 'tell', at: { ...at }, dir: { ...dir }, side: { x: -dir.z, z: dir.x }, life: cfg.tell }];
    },

    update(dt, ctx) {
      const out = [];
      if (!sweep.busy) {
        cd = Math.max(0, cd - dt);
        return out;
      }
      t += dt;
      if (!flashed && t >= cfg.tell - cfg.flash - EPS) {
        flashed = true;
        out.push({ type: 'flash' });
      }
      if (!hit && t >= cfg.tell - EPS) {
        hit = true;
        const side = { x: -dir.z, z: dir.x };
        out.push({
          type: 'hit',
          at: { ...at },
          dir: { ...dir },
          kidHit: hitsCone(kidTarget(ctx), at, dir, cfg.range, cfg.angle).length > 0,
          push: { x: side.x * cfg.push, z: side.z * cfg.push },
        });
      }
      if (t >= cfg.tell + cfg.recover - EPS) {
        sweep.busy = false;
        cd = cfg.cooldown;
        out.push({ type: 'end' });
      }
      return out;
    },

    cancel() {
      if (!sweep.busy) return [];
      sweep.busy = false;
      cd = cfg.cooldown;
      return [{ type: 'end' }];
    },
  };
  return sweep;
}
