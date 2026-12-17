import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { MINIBOSS } from '../src/config.js';
import { createMinibossVfx } from '../src/fx/minibossVfx.js';

// Miniboss VFX (white air): colours, pooling, two live storms at once, end() hides at once, throttled pulses.

const ALLOWED = new Set([0xf4f2ee, 0xffffff, 0x3a3028, 0x1a1620, 0x0b0910]);
// index of the colour argument for each kit helper that takes one
const COLOR_ARG = { shard: 0, impact: 1, embers: 1, ringBurst: 2, soundWaves: 1, soundArcs: 3, blownDust: 3, line: 4, ring: 2 };

function recordingKit() {
  const calls = [];
  const colors = [];
  const fn = (name) => (...args) => {
    calls.push(name);
    if (name in COLOR_ARG) colors.push([name, args[COLOR_ARG[name]]]);
  };
  const layer = (name) => ({ time: 0, emit(o) { calls.push(name); if (o.color !== undefined) colors.push([name, o.color]); } });
  const kit = {
    calm: () => false,
    ink: layer('ink'),
    glow: layer('glow'),
    scars: {
      stroke(_a, _d, c) { calls.push('scars.stroke'); colors.push(['scars.stroke', c]); },
      splat(_a, c) { calls.push('scars.splat'); colors.push(['scars.splat', c]); },
    },
  };
  for (const n of ['shard', 'volley', 'impact', 'debris', 'dust', 'embers', 'ringBurst', 'soundWaves', 'soundArcs', 'blownDust', 'line', 'ring']) {
    kit[n] = fn(n);
  }
  return { kit, calls, colors, tick: (dt) => { kit.glow.time += dt; kit.ink.time += dt; } };
}

const at = { x: 1, z: 2 };
const dir = { x: 0, z: 1 };
const storm = (swept, extra = {}) => ({
  stage: 'roll', center: { x: 0, z: 0 }, r: 6, a0: 0.3, sign: 1, swept, pos: { x: 6, z: 0 }, dir: null, ...extra,
});

describe('minibossVfx', () => {
  it('passes only white air / ink / grey dust colours to the kit', () => {
    const { kit, colors, tick } = recordingKit();
    const scene = new THREE.Scene();
    const fx = createMinibossVfx(kit, scene);
    const h = fx.sweepTell(at, dir, MINIBOSS.sweep, MINIBOSS.sweep.tell);
    fx.sweep(at, dir, MINIBOSS.sweep);
    h.end();
    const s = fx.stormTell({ x: 0, z: 0 }, 6, 1.2);
    for (let i = 0; i < 90; i++) {
      tick(1 / 60);
      fx.stormRoll({ x: 6, z: 0 }, 1 / 60);
      fx.stormTrail(s, storm(i * 0.1));
    }
    const lane = fx.stormDashTell({ x: 6, z: 0 }, { x: -1, z: 0 }, 9, 0.6);
    fx.stormDash({ x: 6, z: 0 }, { x: -1, z: 0 });
    fx.stormDaze({ x: 0, z: 0 });
    fx.aura(at, true, MINIBOSS.dome);
    fx.aura(at, false, 0);
    fx.wake(at, MINIBOSS.dome);
    lane.end();
    s.end();
    expect(colors.length).toBeGreaterThan(20);
    for (const [name, c] of colors) expect(ALLOWED.has(c), `${name} used 0x${c?.toString(16)}`).toBe(true);
  });

  it('pools the sweep sector: 10 tells add no scene children after the first', () => {
    const { kit } = recordingKit();
    const scene = new THREE.Scene();
    const fx = createMinibossVfx(kit, scene);
    fx.sweepTell(at, dir, MINIBOSS.sweep, MINIBOSS.sweep.tell).end();
    const count = scene.children.length;
    for (let i = 0; i < 10; i++) fx.sweepTell(at, dir, MINIBOSS.sweep, MINIBOSS.sweep.tell).end();
    expect(scene.children.length).toBe(count);
  });

  it('two live storms own distinct trail meshes; ending one leaves the other visible', () => {
    const { kit } = recordingKit();
    const fx = createMinibossVfx(kit, new THREE.Scene());
    const a = fx.stormTell({ x: 0, z: 0 }, 6, 1);
    const b = fx.stormTell({ x: 20, z: 0 }, 5, 1);
    fx.stormTrail(a, storm(2));
    fx.stormTrail(b, storm(3, { center: { x: 20, z: 0 }, r: 5 }));
    expect(a.trail).not.toBe(b.trail);
    expect(a.ring).not.toBe(b.ring);
    a.end();
    expect(a.trail.visible).toBe(false);
    expect(b.trail.visible).toBe(true);
    expect(b.ring.visible).toBe(true);
  });

  it('end() hides the mesh at once', () => {
    const { kit } = recordingKit();
    const fx = createMinibossVfx(kit, new THREE.Scene());
    const h = fx.sweepTell(at, dir, MINIBOSS.sweep, MINIBOSS.sweep.tell);
    expect(h.mesh.visible).toBe(true);
    h.end();
    expect(h.mesh.visible).toBe(false);
    const s = fx.stormTell({ x: 0, z: 0 }, 6, 1);
    fx.stormTrail(s, storm(1));
    s.end();
    expect(s.ring.visible).toBe(false);
    expect(s.trail.visible).toBe(false);
    fx.stormTrail(s, storm(2)); // a late call after end() must not bring the trail back
    expect(s.trail.visible).toBe(false);
  });

  it('trail shows exactly the rolled arc, capped at one full turn', () => {
    const { kit } = recordingKit();
    const fx = createMinibossVfx(kit, new THREE.Scene());
    const s = fx.stormTell({ x: 0, z: 0 }, 6, 1);
    fx.stormTrail(s, storm(0));
    expect(s.trail.visible).toBe(false); // nothing rolled yet
    fx.stormTrail(s, storm(2.5, { sign: -1 }));
    const u = s.trail.material.uniforms;
    expect(s.trail.visible).toBe(true);
    expect(u.uSwept.value).toBeCloseTo(2.5);
    expect(u.uA0.value).toBeCloseTo(0.3);
    expect(u.uSign.value).toBe(-1);
    fx.stormTrail(s, storm(1.5 * Math.PI * 2));
    expect(u.uSwept.value).toBeCloseTo(Math.PI * 2);
  });

  it('stormRoll pulses soundWaves 2-3 times a second, not every frame', () => {
    const { kit, calls, tick } = recordingKit();
    const fx = createMinibossVfx(kit, new THREE.Scene());
    for (let i = 0; i < 60; i++) {
      tick(1 / 60);
      fx.stormRoll({ x: 0, z: 0 }, 1 / 60);
    }
    const waves = calls.filter((c) => c === 'soundWaves').length;
    expect(waves).toBeGreaterThanOrEqual(2);
    expect(waves).toBeLessThanOrEqual(3);
  });
});
