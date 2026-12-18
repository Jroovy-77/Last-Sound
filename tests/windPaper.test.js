import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { createWindPaper } from '../src/world/windPaper.js';

const heights = (paper) => {
  const m = new THREE.Matrix4();
  return Array.from({ length: paper.mesh.count }, (_, i) => (paper.mesh.getMatrixAt(i, m), m.elements[13]));
};

describe('windPaper', () => {
  it('is off without env.paper', () => {
    expect(createWindPaper({})).toBeNull();
  });

  it('lies flat until a skill blast throws the scraps near it into the air', () => {
    const paper = createWindPaper({ paper: { count: 12, radius: 3, every: [999, 999] } }); // no gust in the test
    const at = { x: 0, z: 0 };
    paper.update(0.016, at);
    expect(Math.max(...heights(paper))).toBeLessThan(0.2);
    paper.blast(0, 0, 6, 1); // every scrap is within 3 m
    paper.update(0.2, at);
    expect(heights(paper).filter((y) => y > 0.3).length).toBe(12);
    for (let i = 0; i < 200; i++) paper.update(0.02, at); // 4 s later they have settled again
    expect(Math.max(...heights(paper))).toBeLessThan(0.2);
  });

  it('a blast leaves scraps out of its reach alone', () => {
    const paper = createWindPaper({ paper: { count: 8, radius: 3, every: [999, 999] } });
    paper.update(0.016, { x: 0, z: 0 });
    paper.blast(50, 50, 6, 1);
    paper.update(0.2, { x: 0, z: 0 });
    expect(Math.max(...heights(paper))).toBeLessThan(0.2);
  });
});
