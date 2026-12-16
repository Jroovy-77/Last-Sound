import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { createBossTell } from '../src/fx/bossTell.js';

const make = () => createBossTell(new THREE.Scene());

describe('bossTell circle', () => {
  it('circle fills over life', () => {
    const tell = make();
    const { mesh } = tell.circle({ at: { x: 0, z: 0 }, radius: 3, life: 1 });
    tell.update(0.5);
    expect(mesh.material.uniforms.uFill.value).toBeCloseTo(0.5, 5);
    expect(mesh.material.uniforms.uFlash.value).toBe(0);
  });

  it('circle flashes in the last 0.25 s', () => {
    const tell = make();
    const { mesh } = tell.circle({ at: { x: 0, z: 0 }, radius: 3, life: 1 });
    tell.update(0.9);
    expect(mesh.material.uniforms.uFlash.value).toBeGreaterThan(0);
  });

  it('circle hides after life', () => {
    const tell = make();
    const { mesh } = tell.circle({ at: { x: 0, z: 0 }, radius: 3, life: 1 });
    tell.update(1.1);
    expect(mesh.visible).toBe(false);
  });

  it('accepts skill-runner tell events with extra fields', () => {
    const tell = make();
    const { mesh } = tell.circle({ type: 'tell', id: 'slam', at: { x: 2, z: -4 }, radius: 2.5, life: 1.2, arrowsIn: true });
    expect(mesh.visible).toBe(true);
    expect(mesh.position.x).toBe(2);
    expect(mesh.position.z).toBe(-4);
    expect(mesh.scale.x).toBe(2.5);
    expect(mesh.material.uniforms.uArrows.value).toBe(1);
  });

  it('reuses pooled meshes', () => {
    const tell = make();
    const a = tell.circle({ at: { x: 0, z: 0 }, radius: 3, life: 0.5 }).mesh;
    tell.update(0.6);
    const b = tell.circle({ at: { x: 0, z: 0 }, radius: 3, life: 0.5 }).mesh;
    expect(b).toBe(a);
  });

  it('clear() hides every circle and the band', () => {
    const tell = make();
    const { mesh } = tell.circle({ at: { x: 0, z: 0 }, radius: 3, life: 1 });
    tell.band({ at: { x: 0, z: 0 }, r: 2, thick: 1 });
    tell.clear();
    expect(mesh.visible).toBe(false);
    tell.update(0.1);
    expect(mesh.visible).toBe(false);
  });
});

describe('bossTell depth safety and band', () => {
  it('material is depth-safe', () => {
    const tell = make();
    const { mesh } = tell.circle({ at: { x: 0, z: 0 }, radius: 3, life: 1 });
    const m = mesh.material;
    expect(m.depthWrite === false && m.polygonOffset === true).toBe(true);
    expect(m.polygonOffsetFactor).toBe(-2);
    expect(m.polygonOffsetUnits).toBe(-2);
    expect(m.transparent).toBe(true);
    expect(m.fog).toBe(false);
    expect(mesh.position.y).toBeCloseTo(0.1, 6);
  });

  it('band(null) hides the wave mesh', () => {
    const scene = new THREE.Scene();
    const tell = createBossTell(scene);
    tell.band({ at: { x: 1, z: 1 }, r: 3, thick: 1.2 });
    const shown = scene.children.filter((c) => c.visible);
    expect(shown.length).toBe(1);
    const bm = shown[0].material;
    expect(bm.depthWrite === false && bm.polygonOffset === true).toBe(true);
    expect(bm.polygonOffsetFactor).toBe(-2);
    expect(bm.polygonOffsetUnits).toBe(-2);
    expect(bm.transparent && bm.fog === false).toBe(true);
    expect(shown[0].position.y).toBeCloseTo(0.1, 6);
    tell.band(null);
    expect(scene.children.every((c) => !c.visible)).toBe(true);
  });

  it('dispose() removes meshes from the scene', () => {
    const scene = new THREE.Scene();
    const tell = createBossTell(scene);
    tell.circle({ at: { x: 0, z: 0 }, radius: 3, life: 1 });
    tell.band({ at: { x: 0, z: 0 }, r: 1, thick: 1 });
    tell.dispose();
    expect(scene.children.length).toBe(0);
  });
});
