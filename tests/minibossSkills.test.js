import { describe, it, expect } from 'vitest';
import { createSweep, createStorm, fitStormRadius, rolledCovers } from '../src/entities/minibossSkills.js';
import { MINIBOSS } from '../src/config.js';

const DT = 1 / 60;
const CFG = MINIBOSS.sweep;
const KID_R = 0.4;
const facing = { x: 0, z: 1 };
const mk = (kid) => ({ me: { x: 0, z: 0 }, kid, kidR: KID_R, facing });

// Start the sweep, run `secs`, return [{ t, ev }] including start's events (t = 0).
function run(sweep, ctx, secs, onFrame) {
  const out = sweep.start(ctx).map((ev) => ({ t: 0, ev }));
  const n = Math.round(secs / DT);
  for (let i = 1; i <= n; i++) {
    if (onFrame) onFrame(i * DT, ctx);
    for (const ev of sweep.update(DT, ctx)) out.push({ t: i * DT, ev });
  }
  return out;
}
const of = (evs, type) => evs.filter((e) => e.ev.type === type);

describe('createSweep', () => {
  it('is ready only with the kid in the front sector', () => {
    const s = createSweep();
    expect(s.ready(mk({ x: 0, z: -2 }))).toBe(false);
    expect(s.ready(mk({ x: 0, z: 3 }))).toBe(true);
    expect(s.ready(mk({ x: 0, z: 20 }))).toBe(false);
  });

  it('emits tell, flash, hit, end once each at the right times', () => {
    const s = createSweep();
    const evs = run(s, mk({ x: 0, z: 3 }), 2);
    for (const type of ['tell', 'flash', 'hit', 'end']) expect(of(evs, type)).toHaveLength(1);
    expect(of(evs, 'tell')[0].ev.life).toBe(CFG.tell);
    expect(of(evs, 'flash')[0].t).toBeCloseTo(CFG.tell - CFG.flash, 1);
    expect(Math.abs(of(evs, 'flash')[0].t - 0.65)).toBeLessThanOrEqual(DT);
    expect(Math.abs(of(evs, 'hit')[0].t - 0.9)).toBeLessThanOrEqual(DT);
    expect(Math.abs(of(evs, 'end')[0].t - 1.5)).toBeLessThanOrEqual(DT);
    expect(s.busy).toBe(false);
  });

  it('hits a kid in range, misses one out of range or behind', () => {
    const hitOf = (kid, moveTo) => {
      const s = createSweep();
      const ctx = mk(kid);
      const evs = run(s, ctx, 2, (t) => { if (moveTo && t > 0.3) ctx.kid = moveTo; });
      return of(evs, 'hit')[0].ev;
    };
    expect(hitOf({ x: 0, z: 4 }).kidHit).toBe(true);
    expect(hitOf({ x: 0, z: 6.8 }).kidHit).toBe(false);
    expect(hitOf({ x: 0, z: 3 }, { x: 0, z: -3 }).kidHit).toBe(false);
  });

  it('push is side * push, side = dir rotated +90 deg', () => {
    const s = createSweep();
    const evs = run(s, mk({ x: 0, z: 3 }), 2);
    const tell = of(evs, 'tell')[0].ev;
    const hit = of(evs, 'hit')[0].ev;
    expect(tell.side.x).toBeCloseTo(-1);
    expect(tell.side.z).toBeCloseTo(0);
    expect(hit.push.x).toBeCloseTo(-CFG.push);
    expect(hit.push.z).toBeCloseTo(0);
  });

  it('keeps the start direction while the kid moves, and copies the points', () => {
    const s = createSweep();
    const ctx = mk({ x: 0, z: 3 });
    const evs = run(s, ctx, 2, (t) => { ctx.kid = { x: 3 * Math.cos(t), z: 3 * Math.sin(t) }; });
    const hit = of(evs, 'hit')[0].ev;
    expect(hit.dir).toEqual({ x: 0, z: 1 });
    expect(s.dir).toEqual({ x: 0, z: 1 });
    expect(hit.at).not.toBe(ctx.me);
    ctx.me.x = 9;
    expect(of(evs, 'tell')[0].ev.at.x).toBe(0);
  });

  it('cools down for 4 s after end', () => {
    const s = createSweep();
    const ctx = mk({ x: 0, z: 3 });
    run(s, ctx, 2);
    expect(s.ready(ctx)).toBe(false);
    for (let i = 0; i < Math.round(3.5 / DT); i++) s.update(DT, ctx);
    expect(s.ready(ctx)).toBe(false);
    for (let i = 0; i < Math.round(0.6 / DT); i++) s.update(DT, ctx);
    expect(s.ready(ctx)).toBe(true);
  });

  it('cancel mid-tell ends it, no hit follows, cooldown applies', () => {
    const s = createSweep();
    const ctx = mk({ x: 0, z: 3 });
    s.start(ctx);
    for (let i = 0; i < 20; i++) s.update(DT, ctx);
    expect(s.cancel()).toEqual([{ type: 'end' }]);
    expect(s.busy).toBe(false);
    const later = [];
    for (let i = 0; i < 120; i++) later.push(...s.update(DT, ctx));
    expect(later).toEqual([]);
    expect(s.ready(ctx)).toBe(false);
    expect(s.cancel()).toEqual([]);
  });
});

describe('fitStormRadius', () => {
  const C = { x: 2, z: -3 };
  const SC = MINIBOSS.storm;
  it('uses the full radius in an open field', () => {
    expect(fitStormRadius(C, SC, () => false)).toBe(6);
  });
  it('shrinks in 0.5 m steps past a wall', () => {
    const beyond5 = (x, z) => Math.hypot(x - C.x, z - C.z) > 5.01;
    expect(fitStormRadius(C, SC, beyond5)).toBe(5);
  });
  it('gives null when nothing fits', () => {
    expect(fitStormRadius(C, SC, () => true)).toBeNull();
  });
});

describe('rolledCovers', () => {
  it('covers only the rolled arc, all of it past 2pi', () => {
    const st = { a0: 0, sign: 1, swept: Math.PI / 2 };
    expect(rolledCovers(st, Math.PI / 4)).toBe(true);
    expect(rolledCovers(st, -Math.PI / 4)).toBe(false);
    expect(rolledCovers({ ...st, sign: -1 }, -Math.PI / 4)).toBe(true);
    expect(rolledCovers({ ...st, swept: 2 * Math.PI }, Math.PI)).toBe(true);
  });
});

describe('createStorm', () => {
  const SC = MINIBOSS.storm;
  const open = () => false;
  // kid at the origin = ring centre; me starts on the ring at angle 0 by default
  const smk = (me = { x: 6, z: 0 }, kid = { x: 0, z: 0 }) => ({ me, kid, kidR: KID_R, chaseSpeed: 2, blocked: open });
  // Run updates until `pred(ev)` or `secs`; returns [{ t, ev }].
  function step(storm, ctx, secs, onFrame) {
    const out = [];
    const n = Math.round(secs / DT);
    for (let i = 1; i <= n; i++) {
      if (onFrame) onFrame(i * DT, ctx);
      for (const ev of storm.update(DT, ctx)) out.push({ t: i * DT, ev });
    }
    return out;
  }
  const rollAt = (evs) => of(evs, 'roll')[0].t;

  it('is ready only with the kid within 10 m', () => {
    const s = createStorm();
    expect(s.ready(smk({ x: 9, z: 0 }))).toBe(true);
    expect(s.ready(smk({ x: 11, z: 0 }))).toBe(false);
  });

  it('skips the move when no radius fits', () => {
    const s = createStorm();
    const ctx = { ...smk(), blocked: () => true };
    expect(s.start(ctx)).toBe(false);
    expect(s.busy).toBe(false);
    expect(s.state).toBeNull();
  });

  it('tells for exactly tellMin when starting on the ring', () => {
    const s = createStorm();
    const ctx = smk();
    expect(s.start(ctx)).toBe(true);
    expect(s.busy).toBe(true);
    const evs = step(s, ctx, 2);
    const tell = of(evs, 'tell')[0];
    expect(tell.t).toBeCloseTo(DT);
    expect(tell.ev).toEqual({ type: 'tell', center: { x: 0, z: 0 }, r: 6, life: SC.tellMin });
    expect(Math.abs(rollAt(evs) - 1.0)).toBeLessThanOrEqual(DT);
  });

  it('tells for travel time + tellMin when starting 10 m out', () => {
    const s = createStorm();
    const ctx = smk({ x: 10, z: 0 });
    s.start(ctx);
    let atRoll = null;
    const evs = step(s, ctx, 3, () => { if (!atRoll && s.state.stage === 'roll') atRoll = s.state.pos; });
    const want = 1 + 4 / (2 * SC.tellSpeedMult); // 4 m to the ring at 6 m/s
    expect(of(evs, 'tell')[0].ev.life).toBeCloseTo(want);
    expect(Math.abs(rollAt(evs) - want)).toBeLessThanOrEqual(DT);
    // arrived on the ring, at the nearest point
    expect(atRoll.x).toBeCloseTo(6, 5);
    expect(atRoll.z).toBeCloseTo(0, 5);
  });

  it('rolls on the ring and sweeps laps * 2pi over rollTime', () => {
    const s = createStorm();
    const ctx = smk({ x: 3.6, z: 4.8 }); // on the ring (r 6), angle ~0.93 rad
    s.start(ctx);
    step(s, ctx, 1); // tell
    expect(s.state.stage).toBe('roll');
    let off = 0;
    step(s, ctx, SC.rollTime - 2 * DT, () => {
      const st = s.state;
      if (st.stage === 'roll') off = Math.max(off, Math.abs(Math.hypot(st.pos.x, st.pos.z) - st.r));
    });
    expect(off).toBeLessThan(0.01);
    expect(s.state.stage).toBe('roll');
    const evs = step(s, ctx, 3 * DT);
    expect(of(evs, 'dashTell')).toHaveLength(1);
    expect(s.state.swept).toBeCloseTo(SC.laps * 2 * Math.PI);
  });

  it('trail fires only on rolled angles, pushing toward the centre', () => {
    const s = createStorm();
    const ctx = smk(); // me at angle 0, sign +1
    s.start(ctx);
    step(s, ctx, 1); // tell, kid at the centre = inside
    step(s, ctx, 0.5); // rolled ~1.35 rad
    expect(s.state.sign).toBe(1);
    // kid on the band at a not-yet-rolled angle (pi)
    ctx.kid = { x: -5.8, z: 0 };
    expect(of(step(s, ctx, DT), 'trail')).toHaveLength(0);
    // kid on the band at a rolled angle (0.5 rad)
    ctx.kid = { x: 5.8 * Math.cos(0.5), z: 5.8 * Math.sin(0.5) };
    const tr = of(step(s, ctx, DT), 'trail');
    expect(tr).toHaveLength(1);
    const p = tr[0].ev.push;
    expect(Math.hypot(p.x, p.z)).toBeCloseTo(SC.pushBack);
    expect(p.x).toBeCloseTo(-SC.pushBack * Math.cos(0.5));
    expect(p.z).toBeCloseTo(-SC.pushBack * Math.sin(0.5));
  });

  it('never trails a kid who left the ring during the tell', () => {
    const s = createStorm();
    const ctx = smk();
    s.start(ctx);
    const evs = step(s, ctx, 1 + SC.rollTime + SC.dashTell, (t) => {
      if (t < 0.5) ctx.kid = { x: 0, z: -2 * t * 14 }; // runs out to 14 m by 0.5 s
    });
    expect(of(evs, 'roll')).toHaveLength(1);
    expect(of(evs, 'trail')).toHaveLength(0);
  });

  it('keeps trailing every frame while the kid presses outward', () => {
    const s = createStorm();
    const ctx = smk();
    s.start(ctx);
    step(s, ctx, 1);
    step(s, ctx, SC.rollTime / SC.laps + 0.1); // one full lap: ring closed
    ctx.kid = { x: 0, z: -6.2 }; // standing on the wall, never moved back
    const evs = step(s, ctx, 0.5);
    expect(of(evs, 'trail')).toHaveLength(Math.round(0.5 / DT));
  });

  it('dash locks onto the kid at roll end, wall hit dazes', () => {
    const s = createStorm();
    const ctx = smk();
    s.start(ctx);
    step(s, ctx, 1);
    let evs = step(s, ctx, SC.rollTime + 2 * DT, (t) => {
      if (t > SC.rollTime - 0.2) ctx.kid = { x: 1, z: 2 };
    });
    const dt = of(evs, 'dashTell')[0].ev;
    ctx.kid = { x: -3, z: -3 }; // moving after the lock changes nothing
    const from = s.state.pos;
    const dx = 1 - from.x, dz = 2 - from.z, L = Math.hypot(dx, dz);
    expect(dt.from.x).toBeCloseTo(from.x);
    expect(dt.dir.x).toBeCloseTo(dx / L);
    expect(dt.dir.z).toBeCloseTo(dz / L);
    expect(dt.length).toBeCloseTo(L + SC.dashOver);
    evs = step(s, ctx, SC.dashTell + 2 * DT);
    expect(of(evs, 'dash')).toHaveLength(1);
    expect(s.state.stage).toBe('dash');
    expect(s.state.dir.x).toBeCloseTo(dx / L);
    s.dashDone(true);
    evs = step(s, ctx, DT);
    expect(of(evs, 'daze')[0].ev).toEqual({ type: 'daze', wall: true });
    evs = step(s, ctx, SC.daze + 2 * DT);
    expect(of(evs, 'end')).toHaveLength(1);
    expect(s.busy).toBe(false);
    expect(s.state).toBeNull();
  });

  it('cancel mid-roll ends it with no later events', () => {
    const s = createStorm();
    const ctx = smk();
    s.start(ctx);
    step(s, ctx, 2);
    expect(s.cancel()).toEqual([{ type: 'end' }]);
    expect(s.state).toBeNull();
    expect(s.busy).toBe(false);
    ctx.kid = { x: 6.2, z: 0 };
    expect(step(s, ctx, 5)).toEqual([]);
    expect(s.cancel()).toEqual([]);
  });

  it('cools down for 9 s after end', () => {
    const s = createStorm();
    const ctx = smk();
    s.start(ctx);
    step(s, ctx, 2);
    s.cancel();
    expect(s.ready(ctx)).toBe(false);
    step(s, ctx, 8.9);
    expect(s.ready(ctx)).toBe(false);
    step(s, ctx, 0.2);
    expect(s.ready(ctx)).toBe(true);
  });
});
