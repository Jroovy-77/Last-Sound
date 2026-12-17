import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { SPECIALS } from '../src/config.js';
import { SPECIAL_CASTS } from '../src/combat/specials.js';

// Guitar specials are drawn by fx/guitarVfx.js (c.gfx), drum by fx/drumVfx.js (c.dfx); flute keeps fx/specialVfx.js (c.fx).

function recorder(calls) {
  const stub = { object: new THREE.Group(), update() {}, remove() {}, shatter() {}, end() {}, beat() {}, hit() {} };
  return new Proxy({}, {
    get(_, name) {
      if (name === 'calm') return false;
      return (...args) => { calls.push(name); return stub; };
    },
  });
}

function fakeContext() {
  const fxCalls = [];
  const gfxCalls = [];
  const dfxCalls = [];
  const ffxCalls = [];
  const pos = (x, z) => new THREE.Vector3(x, 0, z);
  const enemies = {
    list: [
      { alive: true, radius: 0.4, hp: 99, position: pos(2, 0) },
      { alive: true, radius: 0.4, hp: 99, position: pos(2.5, 0.5) },
    ],
  };
  const player = { position: pos(0, 0), state: { moving: false, facing: 0 }, boost() {}, addShield() {}, gale() {}, setGhost() {} };
  const effects = [];
  const c = {
    player, enemies, scene: new THREE.Scene(), events: { emit() {} },
    fx: recorder(fxCalls), gfx: recorder(gfxCalls), dfx: recorder(dfxCalls), ffx: recorder(ffxCalls), tint: 0xd9a35b, k: 1,
    after: (_t, fn) => fn(),
    pick: () => enemies.list[0],
    dirTo: () => ({ x: 1, z: 0 }),
    facing: () => ({ x: 1, z: 0 }),
    spot: () => ({ at: { x: 2, z: 0 }, dir: { x: 1, z: 0 } }),
    hit: () => {},
    addEffect: (e) => effects.push(e),
    setEncore() {}, encorePending: () => true,
    setRangeBuff() {}, charging: () => false, setCharging() {}, kick() {},
  };
  const run = () => {
    for (const e of effects) for (let i = 0; i < 2000 && e.update(0.016); i++);
  };
  return { c, run, fxCalls, gfxCalls, dfxCalls, ffxCalls };
}

const GUITAR = Object.keys(SPECIALS).filter((id) => SPECIALS[id].instrument === 'guitar');

describe('guitar specials VFX', () => {
  it('covers the 7 guitar specials', () => {
    expect(GUITAR.sort()).toEqual(['chain', 'encore', 'feedback', 'power', 'serenade', 'snare', 'sustain']);
  });

  for (const id of GUITAR) {
    it(`${id} draws only through gfx`, () => {
      const { c, run, fxCalls, gfxCalls } = fakeContext();
      SPECIAL_CASTS[id]({ ...SPECIALS[id].guitar, level: 1 }, c);
      run();
      expect(fxCalls).toEqual([]);
      expect(gfxCalls.length).toBeGreaterThan(0);
    });
  }

  const DRUM = Object.keys(SPECIALS).filter((id) => SPECIALS[id].instrument === 'drum');
  it('covers the 7 drum specials', () => {
    expect(DRUM.sort()).toEqual(['crescendo', 'heartbeat', 'march', 'pound', 'thunder', 'totem', 'tremor']);
  });
  for (const id of DRUM.filter((d) => d !== 'march')) {
    it(`${id} draws only through dfx`, () => {
      const { c, run, fxCalls, gfxCalls, dfxCalls } = fakeContext();
      SPECIAL_CASTS[id]({ ...SPECIALS[id].drum, level: 1 }, c);
      run();
      expect(fxCalls).toEqual([]);
      expect(gfxCalls).toEqual([]);
      expect(dfxCalls.length).toBeGreaterThan(0);
    });
  }

  it('Marching Beat draws only through dfx', () => {
    const { c, fxCalls, dfxCalls } = fakeContext();
    const effects = [];
    c.addEffect = (e) => effects.push(e);
    SPECIAL_CASTS.march({ ...SPECIALS.march.drum, level: 1 }, c);
    for (let i = 0; i < 40; i++) { c.player.position.x += 0.5; effects[0].update(0.016); }
    expect(fxCalls).toEqual([]);
    expect(dfxCalls).toContain('marchStep');
    expect(dfxCalls).toContain('marchBeat');
  });

  const FLUTE = Object.keys(SPECIALS).filter((id) => SPECIALS[id].instrument === 'flute');
  it('covers the 7 flute specials', () => {
    expect(FLUTE.sort()).toEqual(['clear', 'fog', 'frost', 'gale', 'pied', 'trill', 'whirl']);
  });
  for (const id of FLUTE) {
    it(`${id} draws only through ffx`, () => {
      const { c, run, fxCalls, ffxCalls } = fakeContext();
      SPECIAL_CASTS[id]({ ...SPECIALS[id].flute, level: 1 }, c);
      run();
      expect(fxCalls.filter((f) => f !== 'clearAir')).toEqual([]); // world fog stays on fx
      expect(ffxCalls.length).toBeGreaterThan(0);
    });
  }
});
