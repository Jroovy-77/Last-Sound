import { describe, it, expect } from 'vitest';
import {
  createSkillRunner, hitsCircle, hitsBand, stepToward, applyPull, SKILL_POOL, SKILL_NAMES,
} from '../src/entities/bossSkills.js';
import { BOSS } from '../src/config.js';

const DT = 1 / 60;
const BOSS_AT = { x: 0, z: -6 };

// Deterministic rng (mulberry32).
function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Run `secs` of frames; returns [{ t, ev }] with t = time at the end of the frame.
function simulate(runner, phase, secs, kid = { x: 2, z: 3 }, start = 0) {
  const out = [];
  const frames = Math.round(secs / DT);
  for (let i = 1; i <= frames; i++) {
    const t = start + i * DT;
    for (const ev of runner.update(DT, { phase, boss: BOSS_AT, kid })) out.push({ t, ev });
  }
  return out;
}

describe('boss skill pool', () => {
  it('has the skill names and phase pools', () => {
    expect(SKILL_POOL).toEqual([['slam', 'wave'], ['slam', 'wave', 'suction']]);
    expect(SKILL_NAMES).toEqual({ slam: 'Golden Mic Slam', wave: 'Sound Wave', suction: 'Mic Suction' });
  });
});

describe('skill runner', () => {
  it('first tell comes after rest[phase]', () => {
    const r = createSkillRunner({ rng: () => 0 });
    const evs = simulate(r, 0, 3);
    const tell = evs.find((e) => e.ev.type === 'tell');
    expect(tell.t).toBeCloseTo(1.1, 1);
    expect(r.current).not.toBeNull();
  });

  it('slam tell locks kid position', () => {
    const r = createSkillRunner({ rng: () => 0 }); // picks slam
    const kid = { x: 4, z: 1 };
    let tell = null;
    let hit = null;
    for (let i = 0; i < 300 && !hit; i++) {
      for (const ev of r.update(DT, { phase: 1, boss: BOSS_AT, kid })) {
        if (ev.type === 'tell') { tell = ev; kid.x = -5; kid.z = 7; } // kid keeps moving
        if (ev.type === 'hit') hit = ev;
      }
    }
    expect(tell.id).toBe('slam');
    expect(tell.at).toEqual({ x: 4, z: 1 });
    expect(tell.radius).toBe(3);
    expect(tell.life).toBe(0.9);
    expect(hit.at).toEqual({ x: 4, z: 1 });
    expect(hit.radius).toBe(3);
  });

  it('flash fires 0.25 s before hit', () => {
    const r = createSkillRunner({ rng: () => 0 });
    const evs = simulate(r, 0, 4);
    const flash = evs.find((e) => e.ev.type === 'flash');
    const hit = evs.find((e) => e.ev.type === 'hit');
    expect(flash.ev.id).toBe('slam');
    expect(hit.t - flash.t).toBeGreaterThan(0.25 - DT - 1e-9);
    expect(hit.t - flash.t).toBeLessThan(0.25 + DT + 1e-9);
  });

  it('telegraphs are long enough', () => {
    for (const phase of [0, 1]) {
      const r = createSkillRunner({ rng: seeded(7 + phase) });
      const tells = simulate(r, phase, 120).filter((e) => e.ev.type === 'tell');
      expect(tells.length).toBeGreaterThan(10);
      for (const { ev } of tells) {
        expect(ev.life).toBeGreaterThanOrEqual(0.9);
      }
    }
  });

  it('hits are at least 2 s apart', () => {
    for (const phase of [0, 1]) {
      const r = createSkillRunner({ rng: seeded(11 + phase) });
      const times = simulate(r, phase, 120)
        .filter((e) => e.ev.type === 'hit' || e.ev.type === 'release')
        .map((e) => e.t);
      expect(times.length).toBeGreaterThan(10);
      for (let i = 1; i < times.length; i++) {
        // events land on frame ends, so allow one frame of quantization
        expect(times[i] - times[i - 1]).toBeGreaterThan(2.0 - DT - 1e-6);
      }
    }
  });

  it('never repeats a skill twice in a row', () => {
    for (const phase of [0, 1]) {
      const r = createSkillRunner({ rng: seeded(3 + phase) });
      const ids = simulate(r, phase, 120).filter((e) => e.ev.type === 'tell').map((e) => e.ev.id);
      for (let i = 1; i < ids.length; i++) expect(ids[i]).not.toBe(ids[i - 1]);
    }
  });

  it('suction only in phase 1', () => {
    const ids = (phase) => simulate(createSkillRunner({ rng: seeded(5) }), phase, 120)
      .filter((e) => e.ev.type === 'tell').map((e) => e.ev.id);
    expect(ids(0)).not.toContain('suction');
    expect(ids(1)).toContain('suction');
  });

  it('wave radius grows at speed and ends at maxRadius', () => {
    const r = createSkillRunner({ rng: () => 0.9 }); // phase 0 pool [slam, wave] -> wave
    const pre = simulate(r, 0, 2.2);
    const tell = pre.find((e) => e.ev.type === 'tell');
    expect(tell.ev).toMatchObject({ id: 'wave', at: BOSS_AT, radius: 2.5, life: 1.0 });
    const rel = pre.find((e) => e.ev.type === 'release');
    expect(rel.ev).toMatchObject({ id: 'wave', at: BOSS_AT });
    expect(rel.t).toBeCloseTo(2.1, 1);
    // advance to exactly release + 1 s
    simulate(r, 0, rel.t + 1 - 2.2, undefined, 2.2);
    expect(r.wave.r).toBeCloseTo(9.5, 0);
    expect(r.wave.thick).toBe(1);
    expect(r.busy).toBe(true);
    let ended = false;
    for (let i = 0; i < 600 && !ended; i++) {
      const w = r.wave;
      const evs = r.update(DT, { phase: 0, boss: BOSS_AT, kid: { x: 0, z: 0 } });
      if (evs.some((e) => e.type === 'end' && e.id === 'wave')) {
        ended = true;
        expect(w.r).toBeLessThanOrEqual(24);
      }
    }
    expect(ended).toBe(true);
    expect(r.wave).toBeNull();
  });

  it('pull only during the suction pull window', () => {
    const r = createSkillRunner({ rng: () => 0.9 }); // phase 1 pool -> suction
    const kid = { x: 3, z: 0 };
    let tell = null;
    let hit = null;
    let pullFrames = 0;
    for (let i = 0; i < 600 && !hit; i++) {
      for (const ev of r.update(DT, { phase: 1, boss: BOSS_AT, kid })) {
        if (ev.type === 'tell') tell = ev;
        if (ev.type === 'hit') hit = ev;
      }
      if (!tell || hit) expect(r.pull).toBeNull();
      if (r.pull) {
        pullFrames++;
        expect(r.pull.speed).toBe(2.6);
        expect(r.pull.to).toEqual(BOSS_AT);
      }
    }
    expect(tell).toMatchObject({ id: 'suction', at: BOSS_AT, radius: 3.5, life: 3, arrowsIn: true });
    expect(hit).toMatchObject({ id: 'suction', at: BOSS_AT, radius: 3.5 });
    expect(pullFrames * DT).toBeCloseTo(2, 1);
    expect(r.pull).toBeNull();
  });

  it('reset() clears current, wave and pull', () => {
    const w = createSkillRunner({ rng: () => 0.9 });
    simulate(w, 0, 3);
    expect(w.wave).not.toBeNull();
    w.reset();
    expect(w.current).toBeNull();
    expect(w.wave).toBeNull();
    expect(w.busy).toBe(false);

    const s = createSkillRunner({ rng: () => 0.9 });
    simulate(s, 1, 2.5);
    expect(s.pull).not.toBeNull();
    s.reset();
    expect(s.current).toBeNull();
    expect(s.pull).toBeNull();
    // starts over with rest[phase] before the next tell
    const evs = simulate(s, 1, 2);
    expect(evs.find((e) => e.ev.type === 'tell').t).toBeCloseTo(0.7, 1);
  });

  it('uses BOSS.skills by default', () => {
    expect(BOSS.skills.flash).toBe(0.25);
    expect(BOSS.walk).toEqual({ speed: 0.9, minDist: 3 });
  });
});

describe('hit tests', () => {
  it('hitsCircle counts the kid radius', () => {
    expect(hitsCircle({ x: 3.2, z: 0 }, { x: 0, z: 0 }, 3, 0.3)).toBe(true);
    expect(hitsCircle({ x: 3.4, z: 0 }, { x: 0, z: 0 }, 3, 0.3)).toBe(false);
  });

  it('hitsBand edges', () => {
    expect(hitsBand({ x: 5, z: 0 }, { x: 0, z: 0 }, 5, 1, 0.3)).toBe(true);
    expect(hitsBand({ x: 6, z: 0 }, { x: 0, z: 0 }, 5, 1, 0.3)).toBe(false);
    expect(hitsBand({ x: 4.3, z: 0 }, { x: 0, z: 0 }, 5, 1, 0.3)).toBe(true);
    expect(hitsBand({ x: 4.1, z: 0 }, { x: 0, z: 0 }, 5, 1, 0.3)).toBe(false);
  });
});

describe('stepToward', () => {
  const arena = { minX: -10, maxX: 10, minZ: -10, maxZ: 10 };

  it('stepToward stops at minDist', () => {
    const p = stepToward({ x: 0, z: 0 }, { x: 0, z: 10 }, 0.9, 100, 3, arena);
    expect(p.x).toBeCloseTo(0, 6);
    expect(p.z).toBeCloseTo(7, 6);
  });

  it('moves speed * dt when far', () => {
    const p = stepToward({ x: 0, z: 0 }, { x: 0, z: 10 }, 0.9, 1, 3, arena);
    expect(p.z).toBeCloseTo(0.9, 6);
  });

  it('stepToward clamps to arena', () => {
    const small = { minX: -2, maxX: 2, minZ: -2, maxZ: 2 };
    const p = stepToward({ x: 0, z: 0 }, { x: 30, z: 30 }, 5, 10, 3, small);
    expect(p).toEqual({ x: 2, z: 2 });
    const q = stepToward({ x: 9, z: -9 }, { x: 9.5, z: -9.5 }, 1, 1, 3, small); // already outside, inside minDist
    expect(q).toEqual({ x: 2, z: -2 });
  });
});

describe('applyPull', () => {
  it('pull never moves the kid closer than minDist', () => {
    const pull = { to: { x: 0, z: 0 }, speed: 2 };
    const kid = { x: 0, z: 3.2 };
    const p = applyPull(kid, pull, 1, BOSS.walk.minDist);
    expect(Math.hypot(p.x, p.z)).toBeGreaterThanOrEqual(BOSS.walk.minDist - 1e-9);
    expect(p.z).toBeLessThan(3.2);
    const far = applyPull({ x: 10, z: 0 }, pull, 0.5, BOSS.walk.minDist); // far: speed * dt
    expect(far.x).toBeCloseTo(9, 6);
    const close = applyPull({ x: 1, z: 0 }, pull, 1, BOSS.walk.minDist); // already inside: stays
    expect(close).toEqual({ x: 1, z: 0 });
  });
});

describe('runner hardening', () => {
  it('returns no events for a bad dt', () => {
    const r = createSkillRunner({ rng: seeded(1) });
    for (const dt of [0, -1, NaN]) expect(r.update(dt, { phase: 0, boss: BOSS_AT, kid: { x: 2, z: 3 } })).toEqual([]);
  });

  it('events do not share one at object', () => {
    const r = createSkillRunner({ rng: seeded(3) });
    const evs = simulate(r, 0, 40).map((e) => e.ev).filter((ev) => ev.at);
    for (let i = 1; i < evs.length; i++) expect(evs[i].at).not.toBe(evs[i - 1].at);
  });
});

describe('boss buff (2026-12-17)', () => {
  it('has more HP, shorter rests and faster skills', () => {
    expect(BOSS.heartHp).toEqual([380, 480]);
    expect(BOSS.skills.rest).toEqual([1.1, 0.7]);
    expect(BOSS.skills.recover).toBe(0.45);
    expect(BOSS.skills.slam.tell).toEqual([1.0, 0.9]);
    expect(BOSS.skills.wave.speed).toBe(9.5);
    expect(BOSS.skills.suction.pullSpeed).toBe(2.6);
  });

  it('summons minions more often', () => {
    expect(BOSS.summon[0][0].every).toBe(10);
    expect(BOSS.summon[1].map((s) => s.every)).toEqual([8, 12]);
  });

  it('keeps every tell at least 0.9 s', () => {
    const tells = [...BOSS.skills.slam.tell, ...BOSS.skills.wave.tell, BOSS.skills.suction.tell];
    expect(tells.every((t) => t >= 0.9)).toBe(true);
  });
});
