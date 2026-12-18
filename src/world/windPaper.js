import * as THREE from 'three';
import { LANDMARK } from '../config.js';

// Paper scraps lying on the street. Now and then a gust picks some up and tumbles them toward the
// Theater (LANDMARK.dir, where all the sound drifts), then they settle again (user, 18 Dec: the map
// looked lifeless). One InstancedMesh round the camera's target; scraps that blow out of range come
// back upwind, lying still. env.paper: { count, color?, radius?, every? [min, max] s between gusts }.

const REST_Y = 0.105; // above the floor decals (they top out below ~0.1 m)
const rnd = (a, b) => a + Math.random() * (b - a);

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
  const ps = Array.from({ length: n }, () => ({ x: 0, y: REST_Y, z: 0, rx: -Math.PI / 2, ry: 0, rz: 0, vx: 0, vy: 0, vz: 0, spin: 0, fly: 0 }));
  let ready = false;
  let gust = rnd(1.5, 3);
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
    p.fly = 0;
  }

  function update(dt, target) {
    if (!ready) { for (const p of ps) lay(p, target.x, target.z, false); ready = true; }
    if ((gust -= dt) <= 0) {
      gust = rnd(every[0], every[1]);
      for (const p of ps) {
        if (Math.random() > 0.6) continue;
        const s = rnd(2.5, 4.5);
        const side = rnd(-1, 1);
        p.vx = wx * s - wz * side;
        p.vz = wz * s + wx * side;
        p.vy = rnd(0.8, 1.7);
        p.spin = rnd(4, 9) * (Math.random() < 0.5 ? -1 : 1);
        p.fly = rnd(1.2, 2.4);
      }
    }
    for (const p of ps) {
      if (p.fly > 0) {
        p.fly -= dt;
        const drag = Math.exp(-0.7 * dt);
        p.vx *= drag;
        p.vz *= drag;
        p.vy -= 3.2 * dt;
        p.x += p.vx * dt;
        p.z += p.vz * dt;
        p.y += p.vy * dt;
        if (p.y < REST_Y) { p.y = REST_Y; p.vy = Math.abs(p.vy) * 0.3; }
        p.rx += p.spin * dt;
        p.rz += p.spin * 0.6 * dt;
        if (p.fly <= 0) { p.y = REST_Y; p.rx = -Math.PI / 2; p.rz = 0; } // settles flat
      }
      if (Math.hypot(p.x - target.x, p.z - target.z) > R + 4) lay(p, target.x, target.z, true);
    }
    ps.forEach((p, i) => {
      q.setFromEuler(e.set(p.rx, p.ry, p.rz, 'YXZ'));
      mesh.setMatrixAt(i, m4.compose(pos.set(p.x, p.y, p.z), q, one));
    });
    mesh.instanceMatrix.needsUpdate = true;
  }

  /** A skill went off at (x, z) (user, 18 Dec): scraps within r m fly out from it, harder close in. */
  function blast(x, z, r = 6, power = 1) {
    for (const p of ps) {
      const dx = p.x - x;
      const dz = p.z - z;
      const d = Math.hypot(dx, dz);
      if (d > r) continue;
      const k = (1 - d / r) * 0.7 + 0.3;
      const s = rnd(5, 8) * k * power;
      const ux = d > 0.01 ? dx / d : Math.cos(rnd(0, 6.3));
      const uz = d > 0.01 ? dz / d : Math.sin(rnd(0, 6.3));
      p.vx = ux * s;
      p.vz = uz * s;
      p.vy = rnd(2.4, 3.6) * (0.5 + 0.5 * k) * power; // up off the street where it reads, not a shuffle
      p.spin = rnd(7, 13) * (Math.random() < 0.5 ? -1 : 1);
      p.fly = rnd(1.4, 2.2);
    }
  }

  return { mesh, update, blast, dispose() { geo.dispose(); mat.dispose(); } };
}
