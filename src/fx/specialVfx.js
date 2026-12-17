import * as THREE from 'three';
import { createParticleLayer, SHAPE } from './particles.js';
import { FX_LAYER } from './outline.js';

// VFX for the instrument specials, the cages and the mini-boss: dust and light in fog, muted
// tints, no neon. Three pooled mesh kinds (segment, ring, soft disc) + two particle layers.
// `k` (0.5..1, from the skill level) scales particle counts and opacity: Lv1 is subtle.

export const levelK = (level = 1) => [0.5, 0.72, 0.82, 0.92, 1][Math.max(1, Math.min(5, level)) - 1];

export const DUST = 0x8a8478;
export const ASH = 0x6d6a66;
export const RUST = 0xa8432f;

const rnd = (a, b) => a + Math.random() * (b - a);
const TAU = Math.PI * 2;

const segGeo = new THREE.BoxGeometry(1, 0.02, 1).translate(0, 0, 0.5); // runs 0..1 along +Z
const ringGeo = new THREE.RingGeometry(0.93, 1, 56).rotateX(-Math.PI / 2);
const discGeo = new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2);

let softTex = null;
function softTexture() {
  if (softTex) return softTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 4, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.7, 'rgba(255,255,255,0.55)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  softTex = new THREE.CanvasTexture(c);
  return softTex;
}

// Hits heat color helper, used by vfx.js for non-locked effects (kept from the later vfx commit;
// the specials themselves are the locked reference and never call it).
const hotCache = new Map();
const hotC = new THREE.Color();
const hotHsl = { h: 0, s: 0, l: 0 };
export function hotColor(color, k) {
  const q = Math.round(k * 8);
  if (q <= 0 || typeof color !== 'number') return color;
  const key = color * 16 + q;
  let out = hotCache.get(key);
  if (out === undefined) {
    const t = q / 8;
    hotC.set(color).getHSL(hotHsl);
    if (hotHsl.s < 0.25 || hotHsl.l < 0.15) out = color;
    else {
      hotC.setHSL(hotHsl.h, hotHsl.s + (1 - hotHsl.s) * t, hotHsl.l + (0.5 - hotHsl.l) * 0.6 * t);
      out = hotC.getHex();
    }
    hotCache.set(key, out);
  }
  return out;
}

export function createSpecialVfx(scene) {
  const calm = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const glow = createParticleLayer(scene, { max: 1500, ink: false, renderOrder: 6 });
  const ink = createParticleLayer(scene, { max: 1500, ink: true, renderOrder: 5 });
  const free = { seg: [], ring: [], disc: [] };
  const live = new Set();
  let fogSave = null; // Clear Air: the scene fog before it was pushed back
  let fogTime = 0;

  function acquire(kind, color, opacity) {
    let m = free[kind].pop();
    if (!m) {
      const geo = kind === 'seg' ? segGeo : kind === 'ring' ? ringGeo : discGeo;
      const mat = new THREE.MeshBasicMaterial({
        transparent: true, depthWrite: false, side: THREE.DoubleSide,
        map: kind === 'disc' ? softTexture() : null,
      });
      m = new THREE.Mesh(geo, mat);
      m.frustumCulled = false;
      m.layers.set(FX_LAYER);
    }
    m.material.color.set(color);
    m.material.opacity = opacity;
    m.rotation.set(0, 0, 0);
    m.scale.set(1, 1, 1);
    scene.add(m);
    return m;
  }

  /** Track a pooled mesh: fades over `life`, `tick(mesh, t01, dt)` may animate it. */
  function track(kind, mesh, life, opacity, tick = null) {
    const item = { kind, mesh, age: 0, life, opacity, tick };
    live.add(item);
    return {
      mesh,
      remove() { release(item); },
    };
  }

  function release(item) {
    if (!live.delete(item)) return;
    scene.remove(item.mesh);
    free[item.kind].push(item.mesh);
  }

  /** Flat strip from a to b ({x,z}) at height y. */
  function seg(a, b, { color, width = 0.06, life = 0.2, opacity = 0.7, y = 0.7, tick = null } = {}) {
    const m = acquire('seg', color, opacity);
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    m.position.set(a.x, y, a.z);
    m.rotation.y = Math.atan2(dx, dz);
    m.scale.set(width, 1, Math.hypot(dx, dz) || 0.001);
    return track('seg', m, life, opacity, tick);
  }

  /** Jagged / wavy chain of strips (strings, lightning, cracks). */
  function bolt(a, b, { color, width, life, opacity, y, jitter = 0.25, parts = 5 } = {}) {
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const d = Math.hypot(dx, dz) || 1;
    let prev = a;
    for (let i = 1; i <= parts; i++) {
      const off = i === parts ? 0 : (i % 2 ? 1 : -1) * rnd(0.3, 1) * jitter;
      const next = { x: a.x + (dx * i) / parts - (dz / d) * off, z: a.z + (dz * i) / parts + (dx / d) * off };
      seg(prev, next, { color, width, life, opacity, y });
      prev = next;
    }
  }

  /** Thin circle going from radius r0 to r1 over `life`. */
  function ring(at, r1, { color, r0 = r1 * 0.3, life = 0.35, opacity = 0.6, y = 0.08 } = {}) {
    const m = acquire('ring', color, opacity);
    m.position.set(at.x, y, at.z);
    m.scale.set(r0, 1, r0);
    return track('ring', m, life, opacity, (mesh, t) => {
      const r = r0 + (r1 - r0) * (1 - (1 - t) * (1 - t));
      mesh.scale.set(r, 1, r);
    });
  }

  /** Soft patch on the ground (scorch, frost, fog). follow: () => {x,z}. */
  function disc(at, radius, { color, life = 1, opacity = 0.35, y = 0.05, follow = null } = {}) {
    const m = acquire('disc', color, opacity);
    m.position.set(at.x, y, at.z);
    m.scale.set(radius, 1, radius);
    return track('disc', m, life, opacity, follow && ((mesh) => {
      const p = follow();
      mesh.position.set(p.x, y, p.z);
    }));
  }

  const count = (n, k) => Math.max(1, Math.round(n * k));

  /** Dust thrown out (or pulled in) on the ground. */
  function puff(at, { n = 10, k = 1, color = DUST, radius = 1, alpha = 0.3, inward = false, y = 0.2 } = {}) {
    for (let i = 0; i < count(n, k); i++) {
      const a = rnd(0, TAU);
      const r = inward ? radius : radius * 0.3;
      const s = (inward ? -1 : 1) * rnd(1, 2.2) * radius;
      ink.emit({
        p: { x: at.x + Math.cos(a) * r, y, z: at.z + Math.sin(a) * r },
        v: { x: Math.cos(a) * s, y: rnd(0.2, 0.9), z: Math.sin(a) * s },
        life: inward ? rnd(0.25, 0.4) : rnd(0.5, 0.85), drag: inward ? 1 : 3, w: rnd(0.3, 0.65), shape: SHAPE.DOT,
        color, alpha, rot: rnd(0, TAU), spin: rnd(-1, 1),
      });
    }
  }

  /** Small motes of tinted light drifting up. */
  function motes(at, { n = 6, k = 1, color, radius = 0.5, y = 0.6, rise = 1, size = 0.09 } = {}) {
    for (let i = 0; i < count(n, k); i++) {
      glow.emit({
        p: { x: at.x + rnd(-radius, radius), y: y + rnd(-0.2, 0.3), z: at.z + rnd(-radius, radius) },
        v: { x: rnd(-0.5, 0.5), y: rnd(0.3, 1.2) * rise, z: rnd(-0.5, 0.5) },
        life: rnd(0.35, 0.8), drag: 2, w: rnd(0.6, 1.2) * size, shape: SHAPE.DOT, color, alpha: 0.45 + 0.4 * k,
      });
    }
  }

  /** Falling / lifted chips of ground. */
  function debris(at, { n = 8, k = 1, radius = 0.6 } = {}) {
    for (let i = 0; i < count(n, k); i++) {
      ink.emit({
        p: { x: at.x + rnd(-radius, radius), y: 0.15, z: at.z + rnd(-radius, radius) },
        v: { x: rnd(-1.5, 1.5), y: rnd(2.5, 6), z: rnd(-1.5, 1.5) },
        life: rnd(0.5, 1), drag: 1, grav: 18, w: rnd(0.06, 0.13), shape: SHAPE.CHUNK,
        color: 0x38322c, alpha: 0.95, rot: rnd(0, TAU), spin: rnd(-12, 12),
      });
    }
  }

  return {
    /** Any special still on screen (rings, bolts, discs...). */
    get busy() { return live.size > 0; },
    calm,
    seg,
    bolt,
    ring,
    disc,
    puff,
    motes,
    debris,

    /** Cast tell shared by all specials: a dust ring collapses into the kid in 0.15 s. */
    castIn(at, color, k) {
      ring(at, 0.25, { color: DUST, r0: 1.6, life: 0.15, opacity: 0.35 + 0.25 * k });
      puff(at, { n: 10, k, radius: 1.3, inward: true, alpha: 0.28 });
      motes(at, { n: 5, k, color });
    },

    /** Tinted spark that dies to gray ash. */
    spark(at, color, k = 1) {
      motes(at, { n: 5, k, color, radius: 0.2, y: 0.7 });
      puff(at, { n: 3, k, color: ASH, radius: 0.35, y: 0.6, alpha: 0.35 });
    },

    /** Glowing note heads circling a point; the returned handle is moved / removed by the caller. */
    orbit(color, { n = 3, radius = 0.7, y = 1.1, size = 0.13 } = {}) {
      let t = rnd(0, TAU);
      return {
        update(dt, at, strength = 1) {
          t += dt * (calm ? 0.8 : 3);
          for (let i = 0; i < n; i++) {
            const a = t + (i * TAU) / n;
            glow.emit({
              p: { x: at.x + Math.cos(a) * radius, y: y + Math.sin(a * 2) * 0.08, z: at.z + Math.sin(a) * radius },
              life: 0.09, w: size * strength, shape: SHAPE.DOT, color, alpha: 0.8 * strength,
            });
          }
        },
      };
    },

    /** Push the world fog back for `duration` s (Clear Air). */
    clearAir(duration) {
      const f = scene.fog;
      if (!f) return;
      if (!fogSave) {
        fogSave = { near: f.near, far: f.far, density: f.density };
        if (f.isFogExp2) f.density *= 0.6;
        else { f.near *= 1.3; f.far *= 1.35; }
      }
      fogTime = duration;
    },

    restoreFog() {
      const f = scene.fog;
      if (fogSave && f) {
        if (f.isFogExp2) f.density = fogSave.density;
        else { f.near = fogSave.near; f.far = fogSave.far; }
      }
      fogSave = null;
      fogTime = 0;
    },

    update(dt) {
      glow.update(dt);
      ink.update(dt);
      if (fogSave && (fogTime -= dt) <= 0) this.restoreFog();
      for (const item of live) {
        item.age += dt;
        const t = Math.min(1, item.age / item.life);
        item.tick?.(item.mesh, t, dt);
        item.mesh.material.opacity = item.opacity * Math.min(1, (1 - t) * 3);
        if (t >= 1) release(item);
      }
    },

    clear() {
      for (const item of [...live]) release(item);
      this.restoreFog();
    },
  };
}
