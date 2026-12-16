import { BOSS } from '../config.js';

// Boss skill runner: pure logic (no three.js / DOM), driven by boss.js each frame.
// Cycle per skill: rest -> tell -> active -> recover -> rest. Phase index 0/1 = fight phase 1/2.
//   slam:    tell locks the kid's spot, hit at the end of the tell (active = 0 s).
//   wave:    tell charges at the boss, release, then a ring grows at `speed` until maxRadius.
//   suction: tell at the boss, then pull toward it for `pull` s, hit at the end of the pull.
// `flash` fires cfg.flash s before each hit moment (wave: before the release).

export const SKILL_POOL = [['slam', 'wave'], ['slam', 'wave', 'suction']];
export const SKILL_NAMES = { slam: 'Golden Mic Slam', wave: 'Sound Wave', suction: 'Mic Suction' };

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export function hitsCircle(kid, at, radius, kidR) {
  return dist(kid, at) <= radius + kidR;
}

export function hitsBand(kid, at, r, thick, kidR) {
  const d = dist(kid, at);
  return d >= r - thick / 2 - kidR && d <= r + thick / 2 + kidR;
}

/** Walk pos toward target at speed, never closer than minDist, clamped inside arena. */
export function stepToward(pos, target, speed, dt, minDist, arena) {
  const d = dist(pos, target);
  let { x, z } = pos;
  if (d > minDist) {
    const move = Math.min(speed * dt, d - minDist);
    x += ((target.x - x) / d) * move;
    z += ((target.z - z) / d) * move;
  }
  return {
    x: Math.min(arena.maxX, Math.max(arena.minX, x)),
    z: Math.min(arena.maxZ, Math.max(arena.minZ, z)),
  };
}

export function createSkillRunner({ cfg = BOSS.skills, rng = Math.random } = {}) {
  let cur = null; // { id, stage, t, dur, phase, at, flashAt, flashed }
  let wave = null;
  let pull = null;
  let last = null;

  const tellLife = (id, phase) => (id === 'suction' ? cfg.suction.tell : cfg[id].tell[phase]);

  function pick(phase) {
    const pool = SKILL_POOL[phase].filter((id) => id !== last);
    return pool[Math.min(pool.length - 1, Math.floor(rng() * pool.length))];
  }

  function enter(stage, dur, flashAt = null) {
    cur.stage = stage;
    cur.t = 0;
    cur.dur = dur;
    cur.flashAt = flashAt;
    cur.flashed = false;
  }

  function startRest(phase) {
    cur = { id: pick(phase), phase };
    enter('rest', cfg.rest[phase]);
  }

  // Stage `cur.stage` just ran out: emit its events and move on.
  function advance(ctx, out) {
    const { id } = cur;
    if (cur.stage === 'rest') {
      cur.phase = ctx.phase;
      const life = tellLife(id, cur.phase);
      cur.at = id === 'slam' ? { x: ctx.kid.x, z: ctx.kid.z } : { x: ctx.boss.x, z: ctx.boss.z };
      if (id === 'slam') {
        out.push({ type: 'tell', id, at: cur.at, radius: cfg.slam.radius, life, arrowsIn: false });
      } else if (id === 'wave') {
        out.push({ type: 'tell', id, at: cur.at, radius: cfg.wave.charge, life, arrowsIn: false });
      } else {
        out.push({
          type: 'tell', id, at: cur.at, radius: cfg.suction.radius,
          life: life + cfg.suction.pull, arrowsIn: true,
        });
      }
      last = id;
      enter('tell', life, id === 'suction' ? null : life - cfg.flash);
    } else if (cur.stage === 'tell') {
      if (id === 'slam') {
        out.push({ type: 'hit', id, at: cur.at, radius: cfg.slam.radius });
        enter('active', 0);
      } else if (id === 'wave') {
        out.push({ type: 'release', id, at: cur.at });
        wave = { at: cur.at, r: 0, thick: cfg.wave.thick };
        enter('active', cfg.wave.maxRadius / cfg.wave.speed);
      } else {
        pull = { to: cur.at, speed: cfg.suction.pullSpeed };
        enter('active', cfg.suction.pull, cfg.suction.pull - cfg.flash);
      }
    } else if (cur.stage === 'active') {
      if (id === 'suction') {
        out.push({ type: 'hit', id, at: cur.at, radius: cfg.suction.radius });
        pull = null;
      }
      if (id === 'wave') wave = null;
      out.push({ type: 'end', id });
      enter('recover', cfg.recover);
    } else {
      startRest(ctx.phase);
    }
  }

  function update(dt, ctx) {
    const out = [];
    if (!cur) startRest(ctx.phase);
    let left = dt;
    for (;;) {
      if (left >= cur.dur - cur.t) {
        left -= cur.dur - cur.t;
        cur.t = cur.dur; // exact, no float drift on stage ends
      } else {
        cur.t += left;
        left = 0;
      }
      if (cur.flashAt !== null && !cur.flashed && cur.t >= cur.flashAt) {
        cur.flashed = true;
        out.push({ type: 'flash', id: cur.id });
      }
      if (wave && cur.stage === 'active') wave.r = cfg.wave.speed * cur.t;
      if (cur.t < cur.dur) break;
      advance(ctx, out);
      if (left <= 0 && cur.dur > 0) break;
    }
    return out;
  }

  return {
    update,
    get current() { return cur && { id: cur.id, stage: cur.stage, t: cur.t }; },
    get wave() { return wave; },
    get pull() { return pull; },
    get busy() { return !!cur && (cur.stage === 'tell' || cur.stage === 'active'); },
    reset() {
      cur = null;
      wave = null;
      pull = null;
      last = null;
    },
  };
}
