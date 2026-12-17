import { MINIBOSS } from '../config.js';
import { hitsCone } from '../combat/attacks.js';

// Miniboss move runners: pure logic (no three.js / DOM), driven by miniboss.js each frame.
// Each runner returns event lists; the caller wires them to VFX / damage / movement.
//   sweep (The Hush): tell locks origin + direction, flash before the hit, wide cone hit at
//   the end of the tell, then recover. The wipe travels toward side = dir rotated +90 deg (xz).
//   storm (Iron Bellow): ring locked round the kid's start spot; tell (slide to the ring) ->
//   roll (laps round it, the rolled arc becomes a wall) -> dashTell -> dash (caller moves) -> daze.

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

const TAU = Math.PI * 2;

/** Largest radius (radius, then -shrink down to minRadius) whose `samples` ring points are all free; null if none. */
export function fitStormRadius(center, cfg, blocked) {
  for (let k = 0; cfg.radius - k * cfg.shrink >= cfg.minRadius - 1e-6; k++) {
    const r = cfg.radius - k * cfg.shrink;
    let free = true;
    for (let i = 0; i < cfg.samples && free; i++) {
      const a = (TAU * i) / cfg.samples;
      if (blocked(center.x + r * Math.cos(a), center.z + r * Math.sin(a))) free = false;
    }
    if (free) return r;
  }
  return null;
}

/** Whether angle `ang` (around the centre) lies on the arc already rolled from a0 in direction sign. */
export function rolledCovers(storm, ang) {
  if (storm.swept >= TAU - EPS) return true;
  let d = (storm.sign * (ang - storm.a0)) % TAU;
  if (d < 0) d += TAU;
  return d <= storm.swept + EPS;
}

export function createStorm(cfg = MINIBOSS.storm) {
  let cd = 0; // seconds until the next storm may start
  let st = null; // { stage, center, r, a0, sign, swept, pos, dir }
  let t = 0; // time in the current stage
  let tellLife = 0;
  let tellSent = false;
  let inside = false; // kid inside the ring when the roll began (and has not left it through an open arc)
  let target = null; // kid position locked at roll end
  let dashDoneWall = null; // set by dashDone(): pending daze
  const total = cfg.laps * TAU;

  const finish = () => {
    st = null;
    storm.busy = false;
    cd = cfg.cooldown;
    return { type: 'end' };
  };
  const ringPoint = (a) => ({ x: st.center.x + st.r * Math.cos(a), z: st.center.z + st.r * Math.sin(a) });

  // Trail: kid who started the roll inside, at/past the band, on an already rolled angle -> push to centre.
  const trail = (ctx, out) => {
    if (!inside) return;
    const dx = ctx.kid.x - st.center.x, dz = ctx.kid.z - st.center.z;
    const d = Math.hypot(dx, dz);
    if (d < st.r - cfg.trailThick / 2 - ctx.kidR) return;
    if (rolledCovers(st, Math.atan2(dz, dx))) {
      out.push({ type: 'trail', push: { x: (-dx / d) * cfg.pushBack, z: (-dz / d) * cfg.pushBack } });
    } else if (d > st.r + cfg.trailThick / 2 + ctx.kidR) {
      inside = false; // walked out through an arc not yet rolled: free for good
    }
  };

  const storm = {
    busy: false,
    get state() {
      if (!st) return null;
      return { ...st, center: { ...st.center }, pos: { ...st.pos }, dir: st.dir ? { ...st.dir } : null };
    },

    ready(ctx) {
      if (storm.busy || cd > 0) return false;
      return Math.hypot(ctx.kid.x - ctx.me.x, ctx.kid.z - ctx.me.z) <= cfg.trigger;
    },

    start(ctx) {
      const center = { x: ctx.kid.x, z: ctx.kid.z };
      const r = fitStormRadius(center, cfg, ctx.blocked);
      if (r === null) return false;
      const dx = ctx.me.x - center.x, dz = ctx.me.z - center.z;
      const a0 = Math.hypot(dx, dz) > EPS ? Math.atan2(dz, dx) : 0;
      st = { stage: 'tell', center, r, a0, sign: 1, swept: 0, pos: { x: ctx.me.x, z: ctx.me.z }, dir: null };
      const p = ringPoint(a0);
      const travel = Math.hypot(p.x - st.pos.x, p.z - st.pos.z) / (ctx.chaseSpeed * cfg.tellSpeedMult);
      tellLife = travel + cfg.tellMin;
      tellSent = false;
      t = 0;
      inside = false;
      target = null;
      dashDoneWall = null;
      storm.busy = true;
      return true;
    },

    update(dt, ctx) {
      const out = [];
      if (!storm.busy) {
        cd = Math.max(0, cd - dt);
        return out;
      }
      t += dt;
      if (st.stage === 'tell') {
        if (!tellSent) {
          tellSent = true;
          out.push({ type: 'tell', center: { ...st.center }, r: st.r, life: tellLife });
        }
        const p = ringPoint(st.a0);
        const dx = p.x - st.pos.x, dz = p.z - st.pos.z;
        const left = Math.hypot(dx, dz);
        const stepLen = ctx.chaseSpeed * cfg.tellSpeedMult * dt;
        if (left <= stepLen) st.pos = p;
        else st.pos = { x: st.pos.x + (dx / left) * stepLen, z: st.pos.z + (dz / left) * stepLen };
        if (t >= tellLife - EPS) {
          st.pos = p;
          st.stage = 'roll';
          t = 0;
          inside = Math.hypot(ctx.kid.x - st.center.x, ctx.kid.z - st.center.z) < st.r;
          out.push({ type: 'roll' });
        }
        return out;
      }
      if (st.stage === 'roll') {
        st.swept = Math.min(total, st.swept + (total / cfg.rollTime) * dt);
        st.pos = ringPoint(st.a0 + st.sign * st.swept);
        trail(ctx, out);
        if (Math.hypot(ctx.kid.x - st.pos.x, ctx.kid.z - st.pos.z) < ctx.kidR + 1.2) out.push({ type: 'body' });
        if (t >= cfg.rollTime - EPS) {
          st.swept = total;
          st.pos = ringPoint(st.a0 + st.sign * total);
          st.stage = 'dashTell';
          t = 0;
          target = { x: ctx.kid.x, z: ctx.kid.z };
          const dx = target.x - st.pos.x, dz = target.z - st.pos.z;
          st.dir = unit(dx, dz) || unit(st.center.x - st.pos.x, st.center.z - st.pos.z) || { x: 0, z: 1 };
          out.push({
            type: 'dashTell',
            from: { ...st.pos },
            dir: { ...st.dir },
            length: Math.hypot(dx, dz) + cfg.dashOver,
          });
        }
        return out;
      }
      if (st.stage === 'dashTell') {
        trail(ctx, out);
        if (t >= cfg.dashTell - EPS) {
          st.stage = 'dash';
          t = 0;
          out.push({ type: 'dash' });
        }
        return out;
      }
      if (st.stage === 'dash') {
        if (dashDoneWall === null) {
          trail(ctx, out);
          return out;
        }
        st.stage = 'daze';
        t = 0;
        out.push({ type: 'daze', wall: dashDoneWall });
        return out;
      }
      // daze
      if (t >= cfg.daze - EPS) out.push(finish());
      return out;
    },

    /** Caller finished moving the dash (|target - pos| + dashOver metres, or stopped by a wall). */
    dashDone(hitWall) {
      if (st && st.stage === 'dash') dashDoneWall = !!hitWall;
    },

    cancel() {
      if (!storm.busy) return [];
      return [finish()];
    },
  };
  return storm;
}
