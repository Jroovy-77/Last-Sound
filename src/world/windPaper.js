import * as THREE from 'three';
import { LANDMARK, SKILLS } from '../config.js';

// Paper scraps lying on the street (user, 18 Dec: the map looked lifeless). Two kinds of air move them:
//  - a gust now and then, toward the Theater (LANDMARK.dir, where all the sound drifts);
//  - a skill's air (user: "blow with the skill, by physics"): a line pushes along it, a cone fans out
//    inside its angle, a ring blows out all round, a shield / whirl spins them round the kid. The
//    air front travels out at FRONT m/s, so far scraps go a moment later than near ones.
// Each scrap is a light sheet: strong air drag (it stops fast), a slow swaying fall (terminal speed
// TERM), tumbling as fast as it flies, a slide on the ground before it stops flat.
// One InstancedMesh round the camera's target; scraps that drift out of range come back upwind, lying.
// env.paper: { count, color?, radius?, every? [min, max] s between gusts }.

const REST_Y = 0.105; // above the floor decals (they top out below ~0.1 m)
const G = 9.8;
const TERM = 0.75; // m/s: a falling sheet's terminal speed
const KV = G / (TERM * TERM); // vertical drag that gives TERM
const KH = 0.55; // horizontal drag (1/m)
const FRONT = 18; // m/s: how fast a skill's air travels out
const rnd = (a, b) => a + Math.random() * (b - a);

/**
 * The air a skill throws, from its config: { kind: 'line'|'cone'|'ring'|'swirl', range, width?,
 * angle? (deg), power }. Pure (tests/windPaper.test.js).
 */
export function gustFor(id, instrument, band = false) {
  const s = SKILLS[id];
  const c = s?.[instrument] ?? s?.[s?.instrument] ?? {};
  const power = (1 + Math.min(1, (c.knockback ?? 0) / 8) * 0.6 + (c.shake ? 0.35 : 0)) * (band ? 1.2 : 1);
  if (c.shape === 'shield' || c.pull) return { kind: 'swirl', range: (c.radius ?? 2.5) + 1.5, power: power * 0.8 };
  if (c.shape === 'cone') return { kind: 'cone', range: c.range ?? 6, angle: c.angle ?? 90, power };
  if (c.shape === 'line' || (c.range && c.width)) return { kind: 'line', range: c.range ?? 8, width: Math.max(1.6, c.width ?? 1.6) + 1, power };
  return { kind: 'ring', range: (c.radius ?? c.range ?? 4) + 1.5, power };
}

export function createWindPaper(env) {
  const cfg = env.paper;
  if (!cfg?.count) return null;
  const n = cfg.count;
  const R = cfg.radius ?? 13;
  const every = cfg.every ?? [4, 8];
  const geo = new THREE.PlaneGeometry(0.42, 0.3);
  const mat = new THREE.MeshLambertMaterial({ color: cfg.color ?? 0xd6cfc0, side: THREE.DoubleSide });
  const mesh = new THREE.InstancedMesh(geo, mat, n);
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  const d = Math.hypot(LANDMARK.dir.x, LANDMARK.dir.z) || 1;
  const wx = LANDMARK.dir.x / d;
  const wz = LANDMARK.dir.z / d;
  const ps = Array.from({ length: n }, () => ({
    x: 0, y: REST_Y, z: 0, rx: -Math.PI / 2, ry: 0, rz: 0, vx: 0, vy: 0, vz: 0,
    spin: 0, ph: rnd(0, 6.3), air: false, wait: -1, kick: null,
  }));
  let ready = false;
  let gustT = rnd(0.4, 0.75) * every[0]; // the first gust comes a little sooner
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const one = new THREE.Vector3(1, 1, 1);
  const pos = new THREE.Vector3();

  /** Lay a scrap down near (cx, cz); upwind: on the side the wind comes from. */
  function lay(p, cx, cz, upwind) {
    const a = rnd(0, Math.PI * 2);
    const r = Math.sqrt(Math.random()) * R;
    p.x = cx + Math.cos(a) * r;
    p.z = cz + Math.sin(a) * r;
    if (upwind) { p.x = cx - wx * rnd(0.5, 1) * R - wz * rnd(-R, R); p.z = cz - wz * rnd(0.5, 1) * R + wx * rnd(-R, R); }
    p.y = REST_Y;
    p.rx = -Math.PI / 2;
    p.rz = 0;
    p.ry = rnd(0, Math.PI * 2);
    p.vx = p.vy = p.vz = 0;
    p.air = false;
    p.wait = -1;
  }

  /** Give a scrap a push (horizontal speed, up speed), now or after `wait` s (the air front arriving). */
  function push(p, vx, vz, vy, wait = 0) {
    p.kick = { vx, vz, vy };
    p.wait = wait;
  }
  function apply(p) {
    const k = p.kick;
    p.vx += k.vx;
    p.vz += k.vz;
    p.vy = Math.min(5, Math.max(p.vy, 0) + k.vy); // up to ~1.3 m: paper, not a rocket
    p.spin = rnd(6, 12) * (Math.random() < 0.5 ? -1 : 1);
    p.air = true;
    p.kick = null;
  }

  /** A skill's air from (x, z) facing dir {x, z} (gustFor gives its shape). */
  function gust(x, z, dir, g) {
    const dl = Math.hypot(dir?.x ?? 0, dir?.z ?? 0);
    const fx = dl > 1e-3 ? dir.x / dl : 0;
    const fz = dl > 1e-3 ? dir.z / dl : 1;
    for (const p of ps) {
      const dx = p.x - x;
      const dz = p.z - z;
      const dist = Math.hypot(dx, dz);
      const ux = dist > 0.01 ? dx / dist : Math.cos(rnd(0, 6.3));
      const uz = dist > 0.01 ? dz / dist : Math.sin(rnd(0, 6.3));
      const along = dx * fx + dz * fz;
      const side = -dx * fz + dz * fx;
      let near; // 1 at the source .. 0 at the edge of its reach
      let hx;
      let hz;
      if (g.kind === 'line') {
        if (along < -0.5 || along > g.range || Math.abs(side) > g.width / 2) continue;
        near = 1 - Math.max(0, along) / g.range;
        const out = Math.sign(side) * rnd(0.1, 0.35); // a little spread off the beam's sides
        hx = fx + -fz * out;
        hz = fz + fx * out;
      } else if (g.kind === 'cone') {
        if (dist > g.range || (dist > 0.6 && (ux * fx + uz * fz) < Math.cos(((g.angle / 2) * Math.PI) / 180))) continue;
        near = 1 - dist / g.range;
        hx = ux;
        hz = uz;
      } else if (g.kind === 'swirl') {
        if (dist > g.range) continue;
        near = 1 - dist / g.range;
        hx = -uz + ux * 0.35; // round the kid, a little outward
        hz = ux + uz * 0.35;
      } else {
        if (dist > g.range) continue;
        near = 1 - dist / g.range;
        hx = ux;
        hz = uz;
      }
      const sp = (3.5 + 5 * near) * g.power * rnd(0.85, 1.15);
      const hl = Math.hypot(hx, hz) || 1;
      push(p, (hx / hl) * sp, (hz / hl) * sp, (2 + 2.5 * near) * g.power * rnd(0.8, 1.2), g.kind === 'swirl' ? 0 : Math.max(0, dist) / FRONT);
    }
  }

  function step(p, dt) {
    if (p.kick && (p.wait -= dt) <= 0) apply(p);
    if (!p.air) return;
    // sheet in the air: quadratic drag (semi-implicit, stable), gravity, a sway while it falls
    const hs = Math.hypot(p.vx, p.vz);
    const hk = 1 / (1 + KH * hs * dt);
    p.vx *= hk;
    p.vz *= hk;
    // rising: the air under the sheet carries it (light drag); falling: it parachutes (drag to TERM)
    p.vy = p.vy > 0 ? (p.vy - G * dt) / (1 + 1.2 * dt) : (p.vy - G * dt) / (1 + KV * Math.abs(p.vy) * dt);
    const falling = p.y > REST_Y + 0.02 && p.vy < 0 ? 1 : 0;
    p.ph += dt * 5.5;
    p.x += (p.vx + Math.cos(p.ph) * 0.7 * falling) * dt;
    p.z += (p.vz + Math.sin(p.ph * 0.8) * 0.7 * falling) * dt;
    p.y += p.vy * dt;
    const tumble = Math.min(1, (hs + Math.abs(p.vy)) / 3); // tumbles as fast as it flies
    p.rx += p.spin * tumble * dt;
    p.rz += p.spin * 0.6 * tumble * dt;
    if (p.y <= REST_Y) { // on the ground: lies flat, slides, stops
      p.y = REST_Y;
      p.vy = 0;
      p.rx = -Math.PI / 2;
      p.rz = 0;
      p.ry += p.spin * 0.05 * dt;
      const f = Math.exp(-5 * dt);
      p.vx *= f;
      p.vz *= f;
      if (Math.hypot(p.vx, p.vz) < 0.15) { p.vx = p.vz = 0; p.air = false; }
    }
  }

  function update(dt, target) {
    if (!ready) { for (const p of ps) lay(p, target.x, target.z, false); ready = true; }
    if ((gustT -= dt) <= 0) { // the wind toward the Theater
      gustT = rnd(every[0], every[1]);
      for (const p of ps) {
        if (Math.random() > 0.6) continue;
        const s = rnd(2.5, 4.2);
        const sd = rnd(-0.8, 0.8);
        push(p, wx * s - wz * sd, wz * s + wx * sd, rnd(1.2, 2.2), rnd(0, 0.4));
      }
    }
    const sub = dt > 0.034 ? 2 : 1;
    for (const p of ps) {
      for (let i = 0; i < sub; i++) step(p, dt / sub);
      if (Math.hypot(p.x - target.x, p.z - target.z) > R + 4) lay(p, target.x, target.z, true);
    }
    ps.forEach((p, i) => {
      q.setFromEuler(e.set(p.rx, p.ry, p.rz, 'YXZ'));
      mesh.setMatrixAt(i, m4.compose(pos.set(p.x, p.y, p.z), q, one));
    });
    mesh.instanceMatrix.needsUpdate = true;
  }

  return { mesh, update, gust, dispose() { geo.dispose(); mat.dispose(); } };
}
