import { describe, it, expect } from 'vitest';
import { createSweep } from '../src/entities/minibossSkills.js';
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
