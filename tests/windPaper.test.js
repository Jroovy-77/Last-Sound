import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { createWindPaper, gustFor } from '../src/world/windPaper.js';

const state = (paper) => {
  const m = new THREE.Matrix4();
  return Array.from({ length: paper.mesh.count }, (_, i) => {
    paper.mesh.getMatrixAt(i, m);
    return { x: m.elements[12], y: m.elements[13], z: m.elements[14] };
  });
};
const calm = (count) => createWindPaper({ paper: { count, radius: 4, every: [999, 999] } }); // no wind gust in tests
const run = (paper, s, at = { x: 0, z: 0 }) => { for (let t = 0; t < s; t += 0.02) paper.update(0.02, at); };

describe('gustFor (the air a skill throws)', () => {
  it('reads the skill shape', () => {
    expect(gustFor('wave', 'flute').kind).toBe('line'); // gust beam
    expect(gustFor('wave', 'guitar').kind).toBe('cone');
    expect(gustFor('wave', 'drum').kind).toBe('ring'); // shockwaves
    expect(gustFor('shield', 'guitar').kind).toBe('swirl');
    expect(gustFor('whirl', 'flute').kind).toBe('swirl'); // pulls
    expect(gustFor('power', 'guitar').kind).toBe('line');
    expect(gustFor('pound', 'drum').kind).toBe('ring');
  });
  it('a perfect beat blows harder', () => {
    expect(gustFor('pound', 'drum', true).power).toBeGreaterThan(gustFor('pound', 'drum').power);
  });
});

describe('windPaper', () => {
  it('is off without env.paper', () => {
    expect(createWindPaper({})).toBeNull();
  });

  it('a ring blast throws every scrap near it up and out, then they settle flat', () => {
    const paper = calm(12);
    run(paper, 0.05);
    const before = state(paper);
    expect(Math.max(...before.map((p) => p.y))).toBeLessThan(0.2);
    paper.gust(0, 0, { x: 1, z: 0 }, { kind: 'ring', range: 7, power: 1 });
    run(paper, 0.35);
    expect(state(paper).filter((p) => p.y > 0.3).length).toBe(12);
    run(paper, 5);
    const after = state(paper);
    expect(Math.max(...after.map((p) => p.y))).toBeLessThan(0.2);
    after.forEach((p, i) => expect(Math.hypot(p.x, p.z)).toBeGreaterThan(Math.hypot(before[i].x, before[i].z))); // pushed outward
  });

  it('a beam carries the scraps in it forward and leaves the rest', () => {
    const paper = calm(40);
    run(paper, 0.05);
    const before = state(paper);
    paper.gust(0, 0, { x: 1, z: 0 }, { kind: 'line', range: 8, width: 2.6, power: 1 });
    run(paper, 3);
    const after = state(paper);
    before.forEach((b, i) => {
      const inBeam = b.x > -0.5 && Math.abs(b.z) < 1.3;
      if (inBeam) expect(after[i].x - b.x).toBeGreaterThan(1);
      else expect(Math.hypot(after[i].x - b.x, after[i].z - b.z)).toBeLessThan(1e-6);
    });
  });

  it('a cone only blows inside its fan', () => {
    const paper = calm(40);
    run(paper, 0.05);
    const before = state(paper);
    paper.gust(0, 0, { x: 0, z: 1 }, { kind: 'cone', range: 6, angle: 90, power: 1 });
    run(paper, 3);
    const after = state(paper);
    before.forEach((b, i) => {
      if (b.z < -0.7) expect(Math.hypot(after[i].x - b.x, after[i].z - b.z)).toBeLessThan(1e-6); // behind the kid
    });
  });

  it('the air front reaches far scraps later than near ones', () => {
    const paper = calm(1);
    run(paper, 0.05);
    const p = state(paper)[0];
    const d = Math.hypot(p.x, p.z);
    paper.gust(0, 0, { x: 1, z: 0 }, { kind: 'ring', range: 10, power: 1 });
    paper.update(Math.max(0.005, d / 18 - 0.03), { x: 0, z: 0 });
    if (d > 1) expect(state(paper)[0].y).toBeLessThan(0.11);
  });
});
