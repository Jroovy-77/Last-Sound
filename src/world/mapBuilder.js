import * as THREE from 'three';
import { WORLD } from '../config.js';
import { worldMaterial, glowMaterial, applyWorldEnv, worldUniforms, createFadeTexture } from './worldMaterial.js';
import { makeGroundTexture, makeGroundMaterial, buildPools, buildExitPool, buildMist, driftPoints, buildBlinkers } from './atmosphere.js';
import { createWindPaper } from './windPaper.js';

// Turns pure map data (mapGen.js) into a handful of meshes.
//
// Draw-call budget: thousands of parts become ONE merged mesh per 30 m chunk (all with the
// same material, colors baked into vertices), so the camera only draws the 4-6 chunks in
// view, and the sun's shadow pass only the chunks inside its small frustum. Glow parts
// share one mesh. Ground, dust and the exit beacon are one draw each.
// Typical frame: ~10-20 world draw calls including shadows, independent of prop count.

const templates = new Map();

/** Non-indexed unit primitive (positions + normals), cached per shape. */
function template(p) {
  const key = p.k === 'box' ? 'box' : `cyl:${p.seg}:${p.rt}`;
  let t = templates.get(key);
  if (!t) {
    const g = p.k === 'box'
      ? new THREE.BoxGeometry(1, 1, 1)
      : new THREE.CylinderGeometry(0.5 * p.rt, 0.5, 1, p.seg, 1);
    const ng = g.toNonIndexed();
    // Drop bottom faces (normal -y): the camera always looks down at the world, so they are
    // never seen. Saves 1/6 of every box and the bottom cap of every cylinder.
    const P = ng.attributes.position.array;
    const N = ng.attributes.normal.array;
    const pos = [];
    const nor = [];
    for (let i = 0; i < P.length; i += 9) {
      if (N[i + 1] < -0.99 && N[i + 4] < -0.99 && N[i + 7] < -0.99) continue;
      for (let k = 0; k < 9; k++) {
        pos.push(P[i + k]);
        nor.push(N[i + k]);
      }
    }
    t = { pos: new Float32Array(pos), nor: new Float32Array(nor) };
    g.dispose();
    ng.dispose();
    templates.set(key, t);
  }
  return t;
}

function makeBucket() {
  return { pos: [], nor: [], col: [], gid: [] };
}

function bucketToMesh(b, material, castShadow) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(b.nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 3));
  g.setAttribute('aGid', new THREE.Float32BufferAttribute(b.gid, 1)); // fade group (0 = never fades)
  g.computeBoundingSphere();
  g.computeBoundingBox();
  const mesh = new THREE.Mesh(g, material);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = castShadow;
  mesh.matrixAutoUpdate = false; // static: never recompute matrices
  mesh.updateMatrix();
  return mesh;
}

/** Bake all parts into chunk meshes. Returns { meshes, stats }. */
function bakeParts(map) {
  const half = map.size / 2;
  const CS = WORLD.chunkSize;
  const chunks = new Map();
  const glow = makeBucket();

  const m = new THREE.Matrix4();
  const nm = new THREE.Matrix3();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler(0, 0, 0, 'YXZ'); // tilt (x/z) first, then yaw
  const sv = new THREE.Vector3();
  const tv = new THREE.Vector3();
  const v = new THREE.Vector3();
  const n = new THREE.Vector3();
  const c = new THREE.Color();

  for (const p of map.parts) {
    let b = glow;
    if (!p.glow) {
      // Clamp so edge walls just outside the map join the border chunks (4 x 4 = 16 chunks).
      const last = Math.ceil(map.size / CS) - 1;
      const cx = Math.max(0, Math.min(last, Math.floor((p.x + half) / CS)));
      const cz = Math.max(0, Math.min(last, Math.floor((p.z + half) / CS)));
      const key = `${cx}:${cz}`;
      b = chunks.get(key);
      if (!b) chunks.set(key, (b = makeBucket()));
    }
    const t = template(p);
    e.set(p.rx, p.ry, p.rz);
    q.setFromEuler(e);
    sv.set(p.w, p.h, p.d);
    tv.set(p.x, p.y + p.h / 2, p.z);
    m.compose(tv, q, sv);
    nm.getNormalMatrix(m);
    c.setHex(p.c); // sRGB hex -> linear working color
    for (let i = 0; i < t.pos.length; i += 3) {
      v.fromArray(t.pos, i).applyMatrix4(m);
      n.fromArray(t.nor, i).applyMatrix3(nm).normalize();
      // Painted-AO gradient: bottoms a touch darker, which reads as hand-shaded.
      const g = p.grad ? 0.72 + 0.28 * (t.pos[i + 1] + 0.5) : 1;
      b.pos.push(v.x, v.y, v.z);
      b.nor.push(n.x, n.y, n.z);
      b.col.push(c.r * g, c.g * g, c.b * g);
      b.gid.push(p.gid || 0);
    }
  }

  const meshes = [];
  let vertices = 0;
  for (const b of chunks.values()) {
    meshes.push(bucketToMesh(b, worldMaterial, true));
    vertices += b.pos.length / 3;
  }
  if (glow.pos.length) {
    meshes.push(bucketToMesh(glow, glowMaterial, false));
    vertices += glow.pos.length / 3;
  }
  return { meshes, stats: { parts: map.parts.length, chunks: chunks.size, vertices } };
}

function buildGround(map) {
  // env.groundMargin: floor past the map edge (outdoor stages run on into the fog; an indoor
  // room sets ~1 so the floor stops at its walls and the void outside stays dark).
  const size = map.size + (map.env.groundMargin ?? 80);
  const g = new THREE.PlaneGeometry(size, size, 1, 1);
  g.rotateX(-Math.PI / 2);
  const c = new THREE.Color(map.env.ground);
  const col = new Float32Array(g.attributes.position.count * 3);
  for (let i = 0; i < col.length; i += 3) col.set([c.r, c.g, c.b], i);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  // Painted ground texture (env.groundTex), tiled every `tile` m; plain world material otherwise.
  const tex = makeGroundTexture(map.env, map.id * 131 + 7);
  if (tex) tex.repeat.set(size / map.env.groundTex.tile, size / map.env.groundTex.tile);
  const mesh = new THREE.Mesh(g, tex ? makeGroundMaterial(tex) : worldMaterial);
  mesh.receiveShadow = true;
  mesh.name = 'ground';
  mesh.matrixAutoUpdate = false;
  return mesh;
}

/** Dust/ash frozen mid-air (design: ฝุ่นขี้เถ้าค้างกลางอากาศ). One static Points draw. */
function buildDust(map) {
  const d = map.env.dust;
  if (!d) return null;
  let s = map.id * 9973 + 17;
  const rand = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const half = map.size / 2;
  const pos = new Float32Array(d.count * 3);
  for (let i = 0; i < d.count; i++) {
    pos[i * 3] = (rand() * 2 - 1) * half;
    pos[i * 3 + 1] = 0.3 + rand() * d.top;
    pos[i * 3 + 2] = (rand() * 2 - 1) * half;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({ color: d.color, size: d.size, sizeAttenuation: true });
  if (d.drift) driftPoints(mat, d.drift);
  const pts = new THREE.Points(g, mat);
  pts.matrixAutoUpdate = false;
  return pts;
}

/** Soft additive light shaft over the open exit; visible through the fog when near. */
function buildBeacon() {
  const g = new THREE.CylinderGeometry(1.2, 1.6, 16, 12, 1, true);
  const mat = new THREE.MeshBasicMaterial({
    color: 0xfff1c8,
    transparent: true,
    opacity: 0.16,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    forceSinglePass: true, // DoubleSide + transparent would otherwise be 2 draws
  });
  const mesh = new THREE.Mesh(g, mat);
  mesh.visible = false;
  return mesh;
}

/**
 * Occlusion fade (see worldMaterial.js): each frame, find the buildings that stand between
 * the camera and the kid, or between the camera and a ring of points around the kid (so
 * enemies closing in stay visible too), and ease their fade value toward 1; all others
 * ease back to 0. Segment-vs-AABB slab tests on nearby buildings only: ~0.05 ms.
 */
function createOcclusionFade(map) {
  const groups = map.groups ?? [];
  if (!groups.length) return null;
  const { tex, data } = createFadeTexture(groups.length);
  const fade = new Float32Array(groups.length);
  const want = new Uint8Array(groups.length);
  const RING = 8;
  const pts = Array.from({ length: RING + 1 }, () => new THREE.Vector3());

  /** Does the segment o -> o + d (t in 0..1) pass through the box? */
  function hits(o, d, g) {
    let t0 = 0;
    let t1 = 1;
    const axes = [[o.x, d.x, g.minX, g.maxX], [o.y, d.y, 0, g.top], [o.z, d.z, g.minZ, g.maxZ]];
    for (const [p, v, lo, hi] of axes) {
      if (Math.abs(v) < 1e-6) {
        if (p < lo || p > hi) return false;
        continue;
      }
      let a = (lo - p) / v;
      let b = (hi - p) / v;
      if (a > b) [a, b] = [b, a];
      if (a > t0) t0 = a;
      if (b < t1) t1 = b;
      if (t0 > t1) return false;
    }
    return true;
  }

  const dir = new THREE.Vector3();
  // ring: m round the target whose ground must stay visible (camera shots pass a small one: only what
  // really hides their subject fades, not every building near it)
  function update(dt, camPos, target, ring = WORLD.fadeRing) {
    pts[0].set(target.x, 1.0, target.z);
    for (let i = 0; i < RING; i++) {
      const a = (i / RING) * Math.PI * 2;
      pts[i + 1].set(target.x + Math.cos(a) * ring, 0.6, target.z + Math.sin(a) * ring);
    }
    want.fill(0);
    const R = WORLD.fadeRange;
    for (let i = 0; i < groups.length; i++) {
      const g = groups[i];
      // Skip by distance to the box EDGE: a long building can reach the kid while its centre
      // is far away (the centre test skipped exactly those).
      if (target.x - g.maxX > R || g.minX - target.x > R || target.z - g.maxZ > R || g.minZ - target.z > R) continue;
      for (const p of pts) {
        // A RING point inside this building is not visible ground: it must not fade it.
        // The kid's own point (pts[0]) is never skipped: standing inside a building's box
        // means hugging its wall, which is exactly when it hides the kid.
        if (p !== pts[0] && p.x > g.minX && p.x < g.maxX && p.z > g.minZ && p.z < g.maxZ) continue;
        dir.subVectors(p, camPos);
        if (hits(camPos, dir, g)) {
          want[i] = 1;
          break;
        }
      }
    }
    let dirty = false;
    const k = Math.min(1, dt * WORLD.fadeSpeed);
    for (let i = 0; i < groups.length; i++) {
      const f = fade[i];
      if (f === want[i]) continue;
      let n = f + (want[i] - f) * k;
      if (Math.abs(n - want[i]) < 0.01) n = want[i];
      fade[i] = n;
      const b = Math.round(n * 255);
      if (data[i] !== b) {
        data[i] = b;
        dirty = true;
      }
    }
    if (dirty) tex.needsUpdate = true;
  }
  return { update, fade, dispose: () => tex.dispose() };
}

/**
 * Builds a full stage into `group`. Returns gameplay data + per-frame update.
 * @param {ReturnType<import('./mapGen.js').generateMap>} map
 */
export function buildStage(scene, group, map) {
  const env = map.env;
  scene.background = new THREE.Color(env.background);
  scene.fog = new THREE.Fog(env.background, env.fogNear, env.fogFar);
  applyWorldEnv(env);
  scene.traverse((o) => {
    if (o.isHemisphereLight) {
      o.color.set(env.hemiSky);
      o.groundColor.set(env.hemiGround);
      o.intensity = env.hemiIntensity;
    } else if (o.isDirectionalLight) {
      o.color.set(env.sunColor);
      o.intensity = env.sunIntensity;
      o.shadow.normalBias = 0.03;
    }
  });

  group.add(buildGround(map));
  const { meshes, stats } = bakeParts(map);
  for (const mesh of meshes) group.add(mesh);
  const dust = buildDust(map);
  if (dust) group.add(dust);
  const beacon = buildBeacon();
  group.add(beacon);
  const pools = buildPools(map.pools ?? []);
  if (pools) group.add(pools.mesh);
  const exitPool = env.exitPool ? buildExitPool(env.exitPool.color, env.exitPool.radius, env.exitPool.intensity) : null;
  if (exitPool) group.add(exitPool);
  const mist = buildMist(env, map.id);
  if (mist) group.add(mist.mesh);
  const blinkers = buildBlinkers(map.blinkers);
  if (blinkers) group.add(blinkers.mesh);
  const paper = createWindPaper(env); // scraps a gust now and then tumbles toward the Theater
  if (paper) group.add(paper.mesh);

  const occlusion = createOcclusionFade(map);

  let playerLight = null;
  if (env.playerLight) {
    playerLight = new THREE.PointLight(env.playerLight.color, env.playerLight.intensity, env.playerLight.distance, 1.6);
    group.add(playerLight);
  }

  let time = 0;
  let renderInfo = { calls: 0, triangles: 0 };

  function setActiveExit(i) {
    const ex = map.exits[i];
    beacon.visible = !!ex;
    if (ex) beacon.position.set(ex.x, 8, ex.z);
    if (exitPool) {
      exitPool.visible = !!ex;
      if (ex) exitPool.position.set(ex.x, 0.135, ex.z);
    }
  }

  /** Per frame, before render: occlusion fade, beacon pulse, player light, stats. */
  function update(dt, target, camera, renderer, fadeRing) {
    time += dt;
    worldUniforms.uTime.value = time;
    // Read last frame's counters before this frame's render() resets them.
    renderInfo = { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles };
    occlusion?.update(dt, camera.position, target, fadeRing);
    beacon.material.opacity = 0.13 + Math.sin(time * 2.2) * 0.05;
    pools?.update(time);
    mist?.update(time, target);
    blinkers?.update(time);
    paper?.update(dt, target);
    if (exitPool) exitPool.material.opacity = 0.85 + Math.sin(time * 2.2) * 0.15;
    if (playerLight) playerLight.position.set(target.x, target.y + (env.playerLight.height ?? 5), target.z);
  }

  return {
    stats,
    setActiveExit,
    update,
    occlusion,
    blowPaper: (x, z, dir, gust) => paper?.gust(x, z, dir, gust),
    get renderInfo() {
      return renderInfo;
    },
  };
}

/**
 * Wraps a collider array with a uniform grid. The array itself is unchanged (callers can
 * still iterate it); `colliders.near(x, z)` returns only the boxes around a point, which
 * resolveCircleVsBoxes / pointBlocked use to avoid testing every box for every enemy.
 */
export function indexColliders(colliders, size, cell = 4, margin = 2) {
  const half = size / 2 + 2;
  const n = Math.ceil((half * 2) / cell);
  const cells = Array.from({ length: n * n }, () => []);
  const clamp = (v) => Math.max(0, Math.min(n - 1, v));
  for (const c of colliders) {
    const x0 = clamp(Math.floor((c.minX - margin + half) / cell));
    const x1 = clamp(Math.floor((c.maxX + margin + half) / cell));
    const z0 = clamp(Math.floor((c.minZ - margin + half) / cell));
    const z1 = clamp(Math.floor((c.maxZ + margin + half) / cell));
    for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) cells[z * n + x].push(c);
  }
  colliders.near = (x, z) => cells[clamp(Math.floor((z + half) / cell)) * n + clamp(Math.floor((x + half) / cell))];
  return colliders;
}

/**
 * Flow field so enemies walk around walls instead of pressing into them (room layouts).
 * A BFS from the target's 1 m cell over the walkable grid gives every cell its step
 * distance; an enemy steers toward its lowest-distance neighbor. The BFS only re-runs
 * when the target changes cell (~0.3 ms for 120 x 120 cells).
 * Attaches to the collider array (like `near`):
 *   colliders.retarget(x, z)        call once per frame with the kid's position
 *   colliders.steer(pos, dir, len)  rewrites dir to the path direction (length len)
 *   colliders.reachable(x, z)       false for walls and sealed pockets
 */
export function addFlowField(colliders, size, radius = 0.45) {
  const half = size / 2;
  const n = size;
  const blocked = new Uint8Array(n * n);
  for (const c of colliders) {
    const x0 = Math.max(0, Math.floor(c.minX - radius + half));
    const x1 = Math.min(n - 1, Math.floor(c.maxX + radius + half));
    const z0 = Math.max(0, Math.floor(c.minZ - radius + half));
    const z1 = Math.min(n - 1, Math.floor(c.maxZ + radius + half));
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
      // only block when the cell center is really inside the expanded box
      const px = x - half + 0.5;
      const pz = z - half + 0.5;
      if (px > c.minX - radius && px < c.maxX + radius && pz > c.minZ - radius && pz < c.maxZ + radius) blocked[z * n + x] = 1;
    }
  }
  const dist = new Int32Array(n * n).fill(-1);
  const queue = new Int32Array(n * n);
  const cellOf = (x, z) => {
    const cx = Math.floor(x + half);
    const cz = Math.floor(z + half);
    return cx < 0 || cz < 0 || cx >= n || cz >= n ? -1 : cz * n + cx;
  };
  let targetCell = -2;

  colliders.retarget = (x, z) => {
    const t = cellOf(x, z);
    if (t === targetCell || t < 0) return;
    targetCell = t;
    dist.fill(-1);
    let head = 0;
    let tail = 0;
    dist[t] = 0;
    queue[tail++] = t;
    while (head < tail) {
      const i = queue[head++];
      const cx = i % n;
      const d = dist[i] + 1;
      if (cx > 0 && dist[i - 1] < 0 && !blocked[i - 1]) { dist[i - 1] = d; queue[tail++] = i - 1; }
      if (cx < n - 1 && dist[i + 1] < 0 && !blocked[i + 1]) { dist[i + 1] = d; queue[tail++] = i + 1; }
      if (i >= n && dist[i - n] < 0 && !blocked[i - n]) { dist[i - n] = d; queue[tail++] = i - n; }
      if (i < n * n - n && dist[i + n] < 0 && !blocked[i + n]) { dist[i + n] = d; queue[tail++] = i + n; }
    }
  };

  colliders.reachable = (x, z) => {
    const i = cellOf(x, z);
    return i >= 0 && !blocked[i] && (targetCell < 0 || dist[i] >= 0);
  };

  colliders.steer = (pos, dir, len) => {
    const i = cellOf(pos.x, pos.z);
    if (i < 0 || dist[i] <= 2) return false; // unknown, or close: chase directly
    const cx = i % n;
    const cz = (i - cx) / n;
    let best = dist[i];
    let bx = 0;
    let bz = 0;
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dz) continue;
        const x = cx + dx;
        const z = cz + dz;
        if (x < 0 || z < 0 || x >= n || z >= n) continue;
        const j = z * n + x;
        if (dist[j] < 0) continue;
        // diagonals only when both side cells are open (no corner cutting)
        if (dx && dz && (dist[cz * n + x] < 0 || dist[z * n + cx] < 0)) continue;
        const dj = dist[j] + (dx && dz ? 0.4 : 0);
        if (dj < best) { best = dj; bx = dx; bz = dz; }
      }
    }
    if (!bx && !bz) return false;
    // aim at the neighbor cell's center, so enemies slide around corners smoothly
    const tx = cx + bx - half + 0.5 - pos.x;
    const tz = cz + bz - half + 0.5 - pos.z;
    const l = Math.hypot(tx, tz) || 1;
    dir.set((tx / l) * len, 0, (tz / l) * len);
    return true;
  };
  return colliders;
}
