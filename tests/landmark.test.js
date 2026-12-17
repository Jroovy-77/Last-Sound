import { describe, it, expect } from 'vitest';
import { landmarkDir, landmarkSpot } from '../src/world/landmark.js';
import { LANDMARK } from '../src/config.js';

const B = { minX: -60, maxX: 60, minZ: -60, maxZ: 60 };

describe('landmark', () => {
  it('stands the same way on every stage, outside the map, closer each stage', () => {
    const d = landmarkDir();
    const s1 = landmarkSpot('stage1', B);
    const s2 = landmarkSpot('stage2', B);
    for (const s of [s1, s2]) {
      expect(s.silhouette).toBe(true);
      expect((s.x * d.x + s.z * d.z) / Math.hypot(s.x, s.z)).toBeCloseTo(1); // along dir
      expect(Math.hypot(s.x, s.z)).toBeGreaterThan(60); // off the map
    }
    expect(Math.hypot(s2.x, s2.z)).toBeLessThan(Math.hypot(s1.x, s1.z));
  });

  it('stage 3 uses the real Theater; other zones have none', () => {
    const s3 = landmarkSpot('stage3', B);
    expect(s3.silhouette).toBe(false);
    expect(s3).toMatchObject(LANDMARK.stages.stage3.at);
    expect(landmarkSpot('tutorial', B)).toBeNull();
    expect(landmarkSpot('theater', B)).toBeNull();
  });

  it("stage 3's real Theater lies along the same direction", () => {
    const d = landmarkDir();
    const t = LANDMARK.stages.stage3.at;
    expect((t.x * d.x + t.z * d.z) / Math.hypot(t.x, t.z)).toBeGreaterThan(0.99);
  });
});
