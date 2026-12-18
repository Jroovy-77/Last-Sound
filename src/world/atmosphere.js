import * as THREE from 'three';
import { worldUniforms, patchWorldShader } from './worldMaterial.js';

// Stage atmosphere, all generated in code (no image files):
//  - ground texture: a tiling CanvasTexture painted per stage (asphalt grain, cracks, patches)
//  - light pools: soft additive discs on the floor under lamps / at the open exit (1 draw)
//  - mist sheets: a few big low translucent sheets drifting over the ground (1 draw)
//  - dust drift: the frozen ash barely moves (vertex shader, no CPU work)

// ---------------------------------------------------------------------------
// Ground texture
// ---------------------------------------------------------------------------

function seeded(seed) {
  let s = seed % 2147483647 || 1;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

/** Draw fn at (x, y) and at its wrapped copies, so the texture tiles without seams. */
function wrapped(size, x, y, reach, fn) {
  for (const ox of [-size, 0, size]) {
    for (const oy of [-size, 0, size]) {
      const px = x + ox;
      const py = y + oy;
      if (px + reach < 0 || px - reach > size || py + reach < 0 || py - reach > size) continue;
      fn(px, py);
    }
  }
}

function blotches(ctx, S, rand, n, rMin, rMax, alpha) {
  for (let i = 0; i < n; i++) {
    const x = rand() * S;
    const y = rand() * S;
    const r = rMin + rand() * (rMax - rMin);
    const v = rand() < 0.55 ? 0 : 255;
    const a = alpha * (0.4 + rand() * 0.6);
    wrapped(S, x, y, r, (px, py) => {
      const g = ctx.createRadialGradient(px, py, 0, px, py, r);
      g.addColorStop(0, `rgba(${v},${v},${v},${a})`);
      g.addColorStop(1, `rgba(${v},${v},${v},0)`);
      ctx.fillStyle = g;
      ctx.fillRect(px - r, py - r, r * 2, r * 2);
    });
  }
}

function speckle(ctx, S, rand, n, lo, hi, alpha) {
  for (let i = 0; i < n; i++) {
    const v = Math.round(lo + rand() * (hi - lo));
    ctx.fillStyle = `rgba(${v},${v},${v},${alpha})`;
    const s = rand() < 0.15 ? 2 : 1;
    ctx.fillRect(Math.floor(rand() * S), Math.floor(rand() * S), s, s);
  }
}

/** Branching random-walk cracks. */
function cracks(ctx, S, rand, n, shade, alpha) {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const walk = (x, y, a, len, w, depth) => {
    const pts = [[x, y]];
    for (let i = 0; i < len; i++) {
      a += (rand() - 0.5) * 0.9;
      x += Math.cos(a) * 5;
      y += Math.sin(a) * 5;
      pts.push([x, y]);
      if (depth < 2 && rand() < 0.08) walk(x, y, a + (rand() < 0.5 ? 1 : -1) * (0.6 + rand() * 0.6), len * 0.45, w * 0.6, depth + 1);
    }
    for (const ox of [-S, 0, S]) {
      for (const oy of [-S, 0, S]) {
        ctx.beginPath();
        ctx.moveTo(pts[0][0] + ox, pts[0][1] + oy);
        for (const p of pts) ctx.lineTo(p[0] + ox, p[1] + oy);
        ctx.strokeStyle = `rgba(${shade},${shade},${shade},${alpha})`;
        ctx.lineWidth = w;
        ctx.stroke();
      }
    }
  };
  for (let i = 0; i < n; i++) walk(rand() * S, rand() * S, rand() * Math.PI * 2, 10 + rand() * 26, 1 + rand() * 1.4, 0);
}

/** Rectangular repair patches (slightly different asphalt), hard edges. */
function patches(ctx, S, rand, n) {
  for (let i = 0; i < n; i++) {
    const w = 30 + rand() * 90;
    const h = 20 + rand() * 60;
    const v = rand() < 0.5 ? 0 : 255;
    const x = rand() * S;
    const y = rand() * S;
    wrapped(S, x, y, Math.max(w, h), (px, py) => {
      ctx.fillStyle = `rgba(${v},${v},${v},0.06)`;
      ctx.fillRect(px, py, w, h);
      ctx.strokeStyle = 'rgba(0,0,0,0.12)';
      ctx.lineWidth = 1;
      ctx.strokeRect(px + 0.5, py + 0.5, w, h);
    });
  }
}

/** Square tile grid with dark grout; every tile a slightly different shade, some cracked. */
function tileGrid(ctx, S, rand, n, base) {
  const t = S / n;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const v = Math.round(base + (rand() - 0.5) * 26);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(i * t, j * t, t, t);
      // soft bevel: lighter top-left edge, darker bottom-right
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fillRect(i * t, j * t, t, 2);
      ctx.fillStyle = 'rgba(0,0,0,0.1)';
      ctx.fillRect(i * t, j * t + t - 3, t, 2);
      if (rand() < 0.05) {
        ctx.strokeStyle = 'rgba(30,30,30,0.6)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(i * t + rand() * t, j * t);
        ctx.lineTo(i * t + rand() * t, j * t + t * 0.5);
        ctx.lineTo(i * t + rand() * t, j * t + t);
        ctx.stroke();
      }
    }
  }
  ctx.fillStyle = 'rgba(40,40,40,0.85)';
  for (let i = 0; i <= n; i++) {
    ctx.fillRect(i * t - 1, 0, 2, S);
    ctx.fillRect(0, i * t - 1, S, 2);
  }
}

/**
 * Herringbone paving: brick-sized stones laid in a zig-zag (90° pairs), each a slightly
 * different shade, dark joints. One 512 px tile = 8 x 8 herringbone cells, seamless.
 */
function herringbone(ctx, S, rand, cells, base) {
  const u = S / cells; // cell = one 2:1 stone pair
  const stone = (x, y, w, h) => {
    const v = Math.round(base + (rand() - 0.5) * 34);
    wrapped(S, x + w / 2, y + h / 2, Math.max(w, h), (px, py) => {
      const ox = px - w / 2;
      const oy = py - h / 2;
      ctx.fillStyle = `rgb(${v},${v - 2},${v - 5})`;
      ctx.fillRect(ox, oy, w, h);
      ctx.fillStyle = 'rgba(255,255,255,0.07)';
      ctx.fillRect(ox, oy, w, 2);
      ctx.fillStyle = 'rgba(0,0,0,0.12)';
      ctx.fillRect(ox, oy + h - 2, w, 2);
      ctx.strokeStyle = 'rgba(45,40,38,0.8)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(ox + 0.75, oy + 0.75, w - 1.5, h - 1.5);
    });
  };
  for (let i = 0; i < cells; i++) {
    for (let j = 0; j < cells; j++) {
      const x = i * u;
      const y = j * u;
      // alternate cells flip the pair so rows zig-zag
      if ((i + j) % 2 === 0) {
        stone(x, y, u, u / 2);
        stone(x, y + u / 2, u / 2, u / 2);
        stone(x + u / 2, y + u / 2, u / 2, u / 2);
      } else {
        stone(x, y, u / 2, u);
        stone(x + u / 2, y, u / 2, u / 2);
        stone(x + u / 2, y + u / 2, u / 2, u / 2);
      }
    }
  }
}

/** Worn floorboards along x, staggered butt joints, a few nail dots and scuffs. */
function boards(ctx, S, rand, rows, base) {
  const h = S / rows;
  for (let r = 0; r < rows; r++) {
    let x = -rand() * S * 0.3;
    while (x < S) {
      const w = S * (0.25 + rand() * 0.35);
      const v = Math.round(base + (rand() - 0.5) * 30);
      wrapped(S, x + w / 2, r * h + h / 2, w, (px, py) => {
        const ox = px - w / 2;
        const oy = py - h / 2;
        ctx.fillStyle = `rgb(${v},${v - 6},${v - 12})`;
        ctx.fillRect(ox, oy, w, h);
        // grain streaks
        for (let k = 0; k < 3; k++) {
          ctx.fillStyle = `rgba(0,0,0,${0.04 + rand() * 0.05})`;
          ctx.fillRect(ox, oy + rand() * h, w, 1);
        }
        ctx.fillStyle = 'rgba(30,22,18,0.75)';
        ctx.fillRect(ox, oy, 2, h); // butt joint
        ctx.fillStyle = 'rgba(30,22,18,0.4)';
        ctx.fillRect(ox + 6, oy + h * 0.3, 2, 2);
        ctx.fillRect(ox + 6, oy + h * 0.7, 2, 2);
      });
      x += w;
    }
  }
  ctx.fillStyle = 'rgba(30,22,18,0.8)';
  for (let r = 0; r <= rows; r++) ctx.fillRect(0, r * h - 1, S, 2);
}

const GROUND_RECIPES = {
  /** Plaza stone paving: herringbone + rain blotches + grit. */
  paving(ctx, S, rand) {
    herringbone(ctx, S, rand, 8, 212);
    blotches(ctx, S, rand, 34, 50, 150, 0.14);
    blotches(ctx, S, rand, 70, 10, 34, 0.1);
    speckle(ctx, S, rand, 5000, 70, 230, 0.25);
    cracks(ctx, S, rand, 3, 60, 0.3);
  },
  /** Theater floor: old boards, dusty blotches. */
  boards(ctx, S, rand) {
    boards(ctx, S, rand, 12, 214);
    blotches(ctx, S, rand, 30, 50, 140, 0.16);
    speckle(ctx, S, rand, 3000, 80, 220, 0.2);
  },
  /** Worn asphalt: big soft tone shifts, coarse aggregate, cracks, repair patches. */
  asphalt(ctx, S, rand) {
    ctx.fillStyle = 'rgb(214,214,214)';
    ctx.fillRect(0, 0, S, S);
    blotches(ctx, S, rand, 40, 60, 160, 0.16);
    blotches(ctx, S, rand, 90, 12, 40, 0.12);
    patches(ctx, S, rand, 4);
    speckle(ctx, S, rand, 9000, 120, 255, 0.35);
    speckle(ctx, S, rand, 2500, 40, 90, 0.4);
    cracks(ctx, S, rand, 5, 50, 0.35);
  },
  /** Grimy station floor tiles: grid + damp blotches + dirt speckle. */
  tile(ctx, S, rand) {
    tileGrid(ctx, S, rand, 16, 205);
    blotches(ctx, S, rand, 30, 50, 140, 0.18);
    blotches(ctx, S, rand, 60, 10, 30, 0.12);
    speckle(ctx, S, rand, 4000, 60, 200, 0.25);
  },
};

/**
 * Tiling ground texture. env.groundTex = { kind, tile (m per repeat) }.
 * Near-white so it multiplies the ground color without shifting the palette.
 */
export function makeGroundTexture(env, seed) {
  const spec = env.groundTex;
  if (!spec) return null;
  const S = 512;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = S;
  const ctx = canvas.getContext('2d');
  (GROUND_RECIPES[spec.kind] ?? GROUND_RECIPES.asphalt)(ctx, S, seeded(seed));
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

/** Ground material: world shader (grain, tint, height fog) + the painted texture. */
export function makeGroundMaterial(tex) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, map: tex, roughness: 1, metalness: 0 });
  mat.onBeforeCompile = (s) => patchWorldShader(s);
  mat.customProgramCacheKey = () => 'world-ground';
  return mat;
}

// ---------------------------------------------------------------------------
// Soft textures shared by pools and mist (cached for the whole session)
// ---------------------------------------------------------------------------

let radialTex = null;
function radialTexture() {
  if (radialTex) return radialTex;
  const S = 128;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.55)');
  g.addColorStop(0.7, 'rgba(255,255,255,0.15)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  radialTex = new THREE.CanvasTexture(c);
  return radialTex;
}

let mistTex = null;
function mistTexture() {
  if (mistTex) return mistTex;
  const S = 256;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const ctx = c.getContext('2d');
  const rand = seeded(4242);
  // Lumpy cloud: many soft blobs, densest in the middle, fading to 0 at the edge.
  for (let i = 0; i < 70; i++) {
    const a = rand() * Math.PI * 2;
    const d = Math.sqrt(rand()) * S * 0.3;
    const x = S / 2 + Math.cos(a) * d;
    const y = S / 2 + Math.sin(a) * d;
    const r = S * (0.08 + rand() * 0.16);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(255,255,255,0.22)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  mistTex = new THREE.CanvasTexture(c);
  return mistTex;
}

// ---------------------------------------------------------------------------
// Light pools
// ---------------------------------------------------------------------------

// Shared across stages. A zone's dispose() may dispose it; three.js re-uploads it on next use.
const flatPlane = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);

/**
 * All static light pools of a map as one InstancedMesh (additive). Flickering pools are
 * re-colored per frame (a handful of instances, cheap).
 */
export function buildPools(pools) {
  if (!pools.length) return null;
  const mat = new THREE.MeshBasicMaterial({
    map: radialTexture(),
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false, // pools are landmarks: they should glow through the mist
  });
  const mesh = new THREE.InstancedMesh(flatPlane, mat, pools.length);
  const m = new THREE.Matrix4();
  const c = new THREE.Color();
  pools.forEach((p, i) => {
    // above every floor decal (decals top out below ~0.1 m) so the glow never shares their depth
    m.makeScale(p.r * 2, 1, p.r * 2).setPosition(p.x, 0.12 + (i % 4) * 0.003, p.z);
    mesh.setMatrixAt(i, m);
    mesh.setColorAt(i, c.setHex(p.c).multiplyScalar(p.i));
  });
  mesh.instanceMatrix.needsUpdate = true;
  mesh.frustumCulled = false; // spread over the whole map, one draw anyway
  mesh.renderOrder = 1;
  const flickering = pools.map((p, i) => [p, i]).filter(([p]) => p.flicker > 0);

  function update(time) {
    if (!flickering.length) return;
    for (const [p, i] of flickering) {
      // Dying lamp: mostly on, sometimes dips or blinks out for a moment.
      const n = Math.sin(time * 13.7 + i * 7.1) * Math.sin(time * 3.1 + i * 2.3);
      const off = Math.sin(time * 0.9 + i * 4.7) > 1 - p.flicker * 0.35 && n > 0.2;
      mesh.setColorAt(i, c.setHex(p.c).multiplyScalar(off ? p.i * 0.08 : p.i * (0.8 + n * 0.2)));
    }
    mesh.instanceColor.needsUpdate = true;
  }
  return { mesh, update };
}

/**
 * Slow blinking lights (dead traffic lights' amber): one Points draw, soft glow sprites that blink
 * together, about one second on, one off, with soft edges.
 */
export function buildBlinkers(list) {
  if (!list?.length) return null;
  const pos = new Float32Array(list.length * 3);
  list.forEach((b, i) => pos.set([b.x, b.y, b.z], i * 3));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({
    map: radialTexture(), color: list[0].c, size: 1.3, sizeAttenuation: true,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
  });
  const points = new THREE.Points(g, mat);
  points.frustumCulled = false;
  return {
    mesh: points,
    update(time) {
      const ph = (time / 2.2) % 1; // 2.2 s cycle
      mat.opacity = 0.08 + 0.92 * (Math.min(1, ph / 0.08) * (1 - Math.min(1, Math.max(0, (ph - 0.42) / 0.1))));
    },
  };
}

/** Single movable pool (the open exit's light on the floor). */
export function buildExitPool(color = 0xfff1c8, radius = 5, intensity = 0.55) {
  const mat = new THREE.MeshBasicMaterial({
    map: radialTexture(),
    color: new THREE.Color(color).multiplyScalar(intensity),
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  });
  const mesh = new THREE.Mesh(flatPlane, mat);
  mesh.scale.set(radius * 2, 1, radius * 2);
  mesh.renderOrder = 1;
  mesh.visible = false;
  return mesh;
}

// ---------------------------------------------------------------------------
// Mist sheets
// ---------------------------------------------------------------------------

/**
 * env.mist = { count, color, opacity, minSize, maxSize, minY, maxY, speed, clear }.
 * Sheets live in a box around the kid (wrapping), drift slowly, and fade out within
 * `clear` m of the kid so the player and nearby enemies always stay readable.
 */
export function buildMist(env, seed) {
  const o = env.mist;
  if (!o) return null;
  const rand = seeded(seed * 31 + 5);
  const BOX = 72; // m, sheets wrap inside this square around the kid (fog hides the pop)
  const mat = new THREE.MeshBasicMaterial({
    map: mistTexture(),
    color: o.color,
    transparent: true,
    opacity: o.opacity,
    depthWrite: false,
  });
  const uPlayer = { value: new THREE.Vector3() };
  const uClear = { value: o.clear ?? 4 };
  mat.onBeforeCompile = (s) => {
    s.uniforms.uPlayer = uPlayer;
    s.uniforms.uClear = uClear;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vMistW;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvMistW = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uPlayer;\nuniform float uClear;\nvarying vec3 vMistW;')
      .replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.a *= smoothstep(uClear, uClear + 5.0, distance(vMistW.xz, uPlayer.xz));');
  };
  mat.customProgramCacheKey = () => 'mist';
  const mesh = new THREE.InstancedMesh(flatPlane, mat, o.count);
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  const sheets = Array.from({ length: o.count }, () => ({
    x: (rand() - 0.5) * BOX,
    z: (rand() - 0.5) * BOX,
    y: o.minY + rand() * (o.maxY - o.minY),
    s: o.minSize + rand() * (o.maxSize - o.minSize),
    rot: rand() * Math.PI * 2,
    vx: (0.6 + rand() * 0.8) * o.speed,
    vz: (rand() - 0.3) * o.speed * 0.6,
  }));
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const pos = new THREE.Vector3();
  const scl = new THREE.Vector3();
  const wrap = (v) => ((((v + BOX / 2) % BOX) + BOX) % BOX) - BOX / 2;

  function update(time, target) {
    uPlayer.value.copy(target);
    sheets.forEach((sh, i) => {
      pos.set(
        target.x + wrap(sh.x + sh.vx * time - target.x),
        sh.y,
        target.z + wrap(sh.z + sh.vz * time - target.z),
      );
      q.setFromAxisAngle(up, sh.rot + time * 0.01);
      scl.set(sh.s, 1, sh.s * 0.7);
      mesh.setMatrixAt(i, m.compose(pos, q, scl));
    });
    mesh.instanceMatrix.needsUpdate = true;
  }
  return { mesh, update };
}

// ---------------------------------------------------------------------------
// Dust drift
// ---------------------------------------------------------------------------

/** Make a Points material drift its particles slowly (amp = sway in m). */
export function driftPoints(material, amp) {
  material.onBeforeCompile = (s) => {
    s.uniforms.uTime = worldUniforms.uTime;
    s.uniforms.uAmp = { value: amp };
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;\nuniform float uAmp;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
transformed.y += sin(uTime * 0.31 + position.x * 0.7 + position.z * 0.3) * uAmp * 0.6;
transformed.x += sin(uTime * 0.17 + position.z * 0.45) * uAmp;
transformed.z += cos(uTime * 0.13 + position.x * 0.4) * uAmp * 0.7;`,
      );
  };
  material.customProgramCacheKey = () => 'dust-drift';
}
