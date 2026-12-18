import * as THREE from 'three';
import { FX_LAYER } from './outline.js';

// The moment a music chest breaks (user, 18 Dec: make the chest break and the page prettier).
// Three beats, PAGE time in all (the cards open at the same moment as before):
//  1. burst: the chest flies apart (lid up and over, four walls and the floor outward, the brass
//     straps and lock), the pieces fall, bounce, slide and sink away; a gold light shaft and a
//     white flash from inside.
//  2. the page: an old torn page with a clef and two staves, a little curled, rises out of the
//     light swaying like paper and turns to face the camera; a gold halo and slow rays behind it,
//     small notes circling it, a warm pool on the ground under it.
//  3. the end: the page breaks into its notes, they fly into the kid, a flash there, then the cards.
// Colours: the chest's gold (GOLD) with white cores; ink-dark wood debris. Everything here is FX_LAYER
// (no ink outline) except the wood pieces, which are world objects with shadows.

const GOLD = 0xffc56a;
const DEEP = 0xd9a35b; // the chest lamp colour (cages.js LAMP)
const G = 12;
export const REVEAL = { rise: 1.15 }; // s: page rising
/** s the light takes to float from the chest to the kid `dist` m away (main.js matches its camera to it). */
export const flyTime = (dist) => Math.min(1.5, 0.6 + dist / 16);
const rnd = (a, b) => a + Math.random() * (b - a);
const easeOut = (k) => 1 - (1 - k) ** 3;

let tex = null;
export function revealTextures() {
  if (tex) return tex;
  const canvas = (w, h, draw) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  const glow = canvas(128, 128, (g, S) => {
    const r = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
    r.addColorStop(0, 'rgba(255,255,255,1)');
    r.addColorStop(0.3, 'rgba(255,255,255,0.5)');
    r.addColorStop(0.65, 'rgba(255,255,255,0.12)');
    r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r;
    g.fillRect(0, 0, S, S);
  });
  const rays = canvas(256, 256, (g, S) => { // soft tapered rays round a centre
    g.translate(S / 2, S / 2);
    for (let i = 0; i < 14; i++) {
      g.rotate((Math.PI * 2) / 14 + (i % 2 ? 0.08 : -0.05));
      const len = S * (i % 2 ? 0.34 : 0.48);
      const r = g.createLinearGradient(0, 0, 0, -len);
      r.addColorStop(0, 'rgba(255,255,255,0.9)');
      r.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = r;
      g.beginPath();
      g.moveTo(-S * 0.025, 0);
      g.lineTo(0, -len);
      g.lineTo(S * 0.025, 0);
      g.fill();
    }
  });
  const notes = ['♪', '♫', '♩', '♬'].map((ch) => canvas(64, 64, (g, S) => {
    g.font = 'bold 46px "Segoe UI Symbol", "Noto Music", serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.shadowColor = 'rgba(255,190,90,1)';
    g.shadowBlur = 10;
    g.fillStyle = '#fff6e0';
    g.fillText(ch, S / 2, S / 2 + 2);
    g.shadowBlur = 0;
    g.fillText(ch, S / 2, S / 2 + 2);
  }));
  const pillar = canvas(64, 256, (g, W, H) => { // soft across, fading up
    const img = g.createImageData(W, H);
    for (let y = 0; y < H; y++) {
      const up = 1 - y / H; // 1 at the bottom row of the texture (drawn last)
      for (let x = 0; x < W; x++) {
        const u = (x / (W - 1)) * 2 - 1;
        const a = Math.exp(-u * u * 5) * (1 - up) ** 1.6 * Math.min(1, up * 12);
        const i = (y * W + x) * 4;
        img.data[i] = img.data[i + 1] = img.data[i + 2] = 255;
        img.data[i + 3] = Math.round(255 * a);
      }
    }
    g.putImageData(img, 0, 0);
  });
  const page = canvas(256, 336, paintPage);
  tex = { glow, rays, notes, page, pillar };
  return tex;
}

/** Aged page: torn, burnt edge, gold rule, a G clef, two staves with beamed notes. */
function paintPage(g, W, H) {
  // torn outline
  const pts = [];
  const edge = (x0, y0, x1, y1, n, jag) => {
    for (let i = 0; i < n; i++) {
      const t = i / n;
      const nx = -(y1 - y0);
      const ny = x1 - x0;
      const l = Math.hypot(nx, ny);
      const j = (Math.random() - 0.3) * jag;
      pts.push([x0 + (x1 - x0) * t + (nx / l) * j, y0 + (y1 - y0) * t + (ny / l) * j]);
    }
  };
  const m = 10;
  edge(m, m, W - m, m, 14, 7);
  edge(W - m, m, W - m, H - m, 18, 5);
  edge(W - m, H - m, m, H - m, 14, 9);
  edge(m, H - m, m, m, 18, 5);
  const torn = () => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); };
  // paper
  torn();
  const paper = g.createRadialGradient(W * 0.45, H * 0.4, 20, W / 2, H / 2, W * 0.8);
  paper.addColorStop(0, '#f6ead0');
  paper.addColorStop(0.7, '#e6d2a6');
  paper.addColorStop(1, '#b98d55');
  g.fillStyle = paper;
  g.fill();
  // burnt rim
  g.save();
  torn();
  g.clip();
  g.lineWidth = 16;
  g.strokeStyle = 'rgba(90,50,20,0.35)';
  torn();
  g.stroke();
  g.lineWidth = 5;
  g.strokeStyle = 'rgba(60,32,12,0.55)';
  torn();
  g.stroke();
  // stains
  for (let i = 0; i < 5; i++) {
    const x = rnd(30, W - 30);
    const y = rnd(30, H - 30);
    const s = g.createRadialGradient(x, y, 0, x, y, rnd(14, 30));
    s.addColorStop(0, 'rgba(140,95,40,0.16)');
    s.addColorStop(1, 'rgba(140,95,40,0)');
    g.fillStyle = s;
    g.fillRect(0, 0, W, H);
  }
  g.restore();
  // gold rule
  g.strokeStyle = 'rgba(190,140,50,0.8)';
  g.lineWidth = 2;
  g.strokeRect(24, 24, W - 48, H - 48);
  g.lineWidth = 1;
  g.strokeRect(29, 29, W - 58, H - 58);
  // title scribble
  g.strokeStyle = 'rgba(58,40,24,0.75)';
  g.lineWidth = 2;
  g.beginPath();
  for (let x = 70; x < W - 70; x += 6) g.lineTo(x, 50 + Math.sin(x * 0.4) * 3 + (x % 18 ? 0 : -4));
  g.stroke();
  // staves
  const ink = '#3a2818';
  g.fillStyle = ink;
  g.strokeStyle = ink;
  for (const [s, top] of [[0, 92], [1, 200]]) {
    for (let i = 0; i < 5; i++) g.fillRect(36, top + i * 11, W - 72, 1.6);
    clef(g, 52, top, 11);
    const xs = [96, 122, 152, 178, 206];
    const ys = s ? [3, 2.5, 1, 2, 0.5] : [2, 1, 1.5, 0.5, 2.5];
    xs.forEach((x, i) => {
      const y = top + ys[i] * 11 + 11;
      g.beginPath();
      g.ellipse(x, y, 6.5, 4.6, -0.45, 0, Math.PI * 2);
      g.fill();
      g.fillRect(x + 5, y - 30, 2, 30);
    });
    // beams over pairs
    for (const [a, b] of [[0, 1], [2, 3]]) {
      const ya = top + ys[a] * 11 + 11 - 30;
      const yb = top + ys[b] * 11 + 11 - 30;
      g.beginPath();
      g.moveTo(xs[a] + 5, ya);
      g.lineTo(xs[b] + 7, yb);
      g.lineTo(xs[b] + 7, yb + 5);
      g.lineTo(xs[a] + 5, ya + 5);
      g.fill();
    }
    g.fillRect(W - 40, top, 2, 44); // bar line
  }
}

/** A stylised G clef on a staff (top line at y, line gap d). */
function clef(g, x, y, d) {
  g.lineWidth = 2.4;
  g.beginPath();
  g.moveTo(x + 2, y + d * 6.2);
  g.bezierCurveTo(x - 6, y + d * 6.2, x - 6, y + d * 5, x + 1, y + d * 5); // tail curl
  g.lineTo(x + 3, y - d * 1.2); // spine up
  g.bezierCurveTo(x + 12, y - d * 0.4, x + 10, y + d * 1.2, x - 2, y + d * 2.6); // top loop
  g.bezierCurveTo(x - 10, y + d * 3.6, x - 6, y + d * 4.8, x + 3, y + d * 4.6); // belly
  g.bezierCurveTo(x + 11, y + d * 4.4, x + 10, y + d * 2.8, x + 2, y + d * 3.1);
  g.bezierCurveTo(x - 2, y + d * 3.3, x - 1, y + d * 4, x + 2, y + d * 4);
  g.stroke();
}

function additive(map, color, opacity = 1) {
  return new THREE.SpriteMaterial({ map, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
}

/** Wood planks of the chest body (box frame, 1.5 x 0.75 x 1.05). */
const PLANKS = [
  [new THREE.BoxGeometry(1.5, 0.75, 0.09), 0, 0.38, 0.48],
  [new THREE.BoxGeometry(1.5, 0.75, 0.09), 0, 0.38, -0.48],
  [new THREE.BoxGeometry(0.09, 0.75, 0.87), 0.7, 0.38, 0],
  [new THREE.BoxGeometry(0.09, 0.75, 0.87), -0.7, 0.38, 0],
  [new THREE.BoxGeometry(1.32, 0.09, 0.87), 0, 0.05, 0],
];
const pageGeo = (() => {
  const g = new THREE.PlaneGeometry(0.8, 1.05, 10, 1);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, (p.getX(i) / 0.4) ** 2 * 0.09); // curled at the sides
  g.computeVertexNormals();
  return g;
})();
const poolGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);

export function createChestReveal(scene, kit) {
  const T = revealTextures();
  const pieces = []; // { mesh, v, w, age, h }
  const shows = []; // running reveals

  /** The chest root bursts; `onCards` runs when the notes reach the kid. */
  function burst(root, at, player, onCards) {
    root.updateMatrixWorld(true);
    const box = root.children[0];
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    for (const m of [...box.children]) {
      if (!m.isMesh) continue;
      if (m.userData.part === 'base') { // the body breaks into planks
        for (const [geo, x, y, z] of PLANKS) {
          const p = new THREE.Mesh(geo, m.material);
          p.castShadow = true;
          p.position.set(x, y, z).applyMatrix4(box.matrixWorld);
          p.quaternion.copy(box.getWorldQuaternion(q));
          const out = new THREE.Vector3(x, 0, z).applyQuaternion(q).normalize();
          const sp = y < 0.1 ? 0.5 : rnd(3, 4.5);
          throwPiece(p, out.x * sp, y < 0.1 ? 1.2 : rnd(2.5, 4), out.z * sp, 0.06);
        }
        continue;
      }
      m.matrixWorld.decompose(m.position, m.quaternion, s);
      scene.add(m); // reparent, keeping its world pose
      const dx = m.position.x - at.x;
      const dz = m.position.z - at.z;
      const l = Math.hypot(dx, dz) || 1;
      const lid = m.userData.part === 'lid';
      const sp = lid ? 1.2 : rnd(2.5, 4);
      throwPiece(m, (dx / l) * sp, lid ? 6.5 : rnd(3, 5), (dz / l) * sp, lid ? 0.25 : 0.08, lid ? 9 : 14);
    }
    scene.remove(root);
    // light from inside: shaft, flash, gold shards with ink twins
    const shaft = new THREE.Sprite(additive(T.pillar, GOLD, 0.9)); // a soft pillar of light, always facing the camera
    shaft.center.set(0.5, 0);
    shaft.position.set(at.x, 0.2, at.z);
    shaft.layers.set(FX_LAYER);
    scene.add(shaft);
    kit.glow.emit({ p: { x: at.x, y: 0.9, z: at.z }, life: 0.12, w: 2.6, shape: 1, color: 0xffffff, alpha: 1 });
    kit.glow.emit({ p: { x: at.x, y: 0.9, z: at.z }, life: 0.35, w: 3.4, shape: 1, color: GOLD, alpha: 0.7 });
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + rnd(-0.2, 0.2);
      const sp = rnd(6, 11);
      kit.shard(DEEP, { x: at.x, y: 0.7, z: at.z }, { x: Math.cos(a) * sp, y: rnd(1, 6), z: Math.sin(a) * sp },
        { life: rnd(0.22, 0.4), drag: 7, w: 0.07, len: 0.3, stretch: 0.05 });
    }
    kit.embers({ x: at.x, y: 0.8, z: at.z }, GOLD, 10, 1.3);

    // the page and its light
    const page = new THREE.Mesh(pageGeo, new THREE.MeshBasicMaterial({ map: T.page, side: THREE.DoubleSide, alphaTest: 0.5, color: 0xfff6e6 }));
    page.layers.set(FX_LAYER);
    const halo = new THREE.Sprite(additive(T.glow, GOLD, 0));
    const rays = new THREE.Sprite(additive(T.rays, 0xffe2a8, 0));
    for (const o of [halo, rays]) o.layers.set(FX_LAYER);
    const pool = new THREE.Mesh(poolGeo, new THREE.MeshBasicMaterial({ map: T.glow, color: GOLD, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    pool.position.set(at.x, 0.12, at.z);
    pool.layers.set(FX_LAYER);
    const notes = Array.from({ length: 6 }, (_, i) => {
      const n = new THREE.Sprite(additive(T.notes[i % T.notes.length], 0xffffff, 0));
      n.layers.set(FX_LAYER);
      n.scale.setScalar(0.34);
      return { s: n, a: (i / 6) * Math.PI * 2, r: rnd(0.6, 0.8), dy: rnd(-0.35, 0.45), from: new THREE.Vector3() };
    });
    scene.add(page, halo, rays, pool, ...notes.map((n) => n.s));
    shows.push({ at: { x: at.x, z: at.z }, t: 0, shaft, page, halo, rays, pool, notes, player, onCards, flown: false });
  }

  function throwPiece(mesh, vx, vy, vz, h, spin = 12) {
    scene.add(mesh);
    pieces.push({
      mesh, h, age: 0, base: mesh.scale.clone(),
      v: new THREE.Vector3(vx, vy, vz),
      w: new THREE.Vector3(rnd(-spin, spin), rnd(-spin, spin) * 0.5, rnd(-spin, spin)),
    });
  }

  const e = new THREE.Euler();
  const dq = new THREE.Quaternion();
  function updatePieces(dt) {
    for (let i = pieces.length - 1; i >= 0; i--) {
      const p = pieces[i];
      p.age += dt;
      const m = p.mesh;
      p.v.y -= G * dt;
      m.position.addScaledVector(p.v, dt);
      m.quaternion.multiply(dq.setFromEuler(e.set(p.w.x * dt, p.w.y * dt, p.w.z * dt)));
      if (m.position.y < p.h) { // bounce, then slide to a stop
        m.position.y = p.h;
        p.v.y = Math.abs(p.v.y) > 1.5 ? -p.v.y * 0.3 : 0;
        p.v.x *= 0.6;
        p.v.z *= 0.6;
        p.w.multiplyScalar(0.5);
      }
      const k = Math.max(0, (p.age - 1.4) / 0.5); // then sink away
      if (k > 0) { m.scale.copy(p.base).multiplyScalar(1 - k); m.position.y -= dt * 0.3; }
      if (k >= 1) { scene.remove(m); pieces.splice(i, 1); }
    }
  }

  const camDir = new THREE.Vector3();
  function updateShow(s, dt, camera) {
    s.t += dt;
    const t = s.t;
    const R = REVEAL.rise;
    // shaft: up fast, then thins and fades
    const sk = Math.min(1, t / 0.7);
    s.shaft.scale.set(1.8 * (1 - sk * 0.55), 0.6 + easeOut(Math.min(1, t / 0.18)) * 5, 1);
    s.shaft.material.opacity = 0.9 * (1 - sk);
    s.shaft.visible = sk < 1;
    // page: rise with a paper sway, turn to the camera
    const k = Math.min(1, t / R);
    const y = 0.7 + easeOut(k) * 1.6 + Math.sin(t * 2.2) * 0.04 * k;
    const pop = Math.min(1, t / 0.22);
    camera.getWorldDirection(camDir);
    const face = Math.atan2(-camDir.x, -camDir.z);
    s.page.position.set(s.at.x, y, s.at.z);
    s.page.rotation.set(-0.12, face + (1 - easeOut(k)) * Math.PI * 1.5 + Math.sin(t * 3.1) * 0.12 * (1 - k * 0.6), Math.sin(t * 2.6) * 0.1, 'YXZ');
    s.page.scale.setScalar(0.4 + 0.6 * easeOut(pop));
    const back = new THREE.Vector3(camDir.x, camDir.y, camDir.z).multiplyScalar(0.25); // a little behind the page
    s.halo.position.set(s.at.x + back.x, y + back.y, s.at.z + back.z);
    s.rays.position.copy(s.halo.position);
    const glowIn = Math.min(1, t / 0.4);
    s.halo.material.opacity = 0.62 * glowIn * (0.85 + 0.15 * Math.sin(t * 5));
    s.halo.scale.setScalar(2.3 + 0.2 * Math.sin(t * 3));
    s.rays.material.opacity = 0.45 * glowIn;
    s.rays.material.rotation = t * 0.35;
    s.rays.scale.setScalar(3.2);
    s.pool.material.opacity = 0.45 * glowIn;
    s.pool.scale.setScalar(1.6 + k * 1.2);
    if (Math.random() < dt * 14) {
      kit.glow.emit({ p: { x: s.at.x + rnd(-0.4, 0.4), y: y - 0.4, z: s.at.z + rnd(-0.4, 0.4) }, v: { x: 0, y: rnd(0.4, 1), z: 0 },
        life: rnd(0.5, 0.9), w: rnd(0.05, 0.09), shape: 1, color: GOLD, alpha: 0.9 });
    }
    // notes circle the page while it rises
    for (const n of s.notes) {
      if (t < R) {
        const a = n.a + t * 1.6;
        n.s.position.set(s.at.x + Math.cos(a) * n.r, y + n.dy + Math.sin(t * 3 + n.a) * 0.08, s.at.z + Math.sin(a) * n.r);
        n.s.material.opacity = Math.min(1, Math.max(0, (t - 0.25) / 0.35));
        n.from.copy(n.s.position);
      }
    }
    if (t < R) return false;
    // 3. the page turns to light, shrinks and floats into the kid, wherever the kid stands (user, 18 Dec:
    // the kid may be far off); the cards open only when it arrives
    const to = s.player.position;
    if (!s.flown) {
      s.flown = true;
      s.from = { x: s.at.x, y, z: s.at.z };
      s.fly = flyTime(Math.hypot(to.x - s.at.x, to.z - s.at.z));
      kit.glow.emit({ p: s.from, life: 0.16, w: 2, shape: 1, color: 0xffffff, alpha: 0.9 });
      s.page.material.transparent = true;
      s.page.material.needsUpdate = true;
    }
    const f = Math.min(1, (t - R) / s.fly);
    const u = f * f * (3 - 2 * f); // ease in and out
    const lift = Math.sin(f * Math.PI) * Math.min(1.6, 0.5 + s.fly); // a soft arc
    const px = s.from.x + (to.x - s.from.x) * u;
    const py = s.from.y + (1.1 - s.from.y) * u + lift;
    const pz = s.from.z + (to.z - s.from.z) * u;
    // the page whitens to gold light and folds away into it over the first half
    const w = Math.min(1, f / 0.45);
    s.page.position.set(px, py, pz);
    s.page.material.color.setRGB(1 + w * 1.6, 0.96 + w * 1.1, 0.9 + w * 0.4);
    s.page.scale.setScalar(Math.max(0.001, 1 - w));
    s.page.rotation.z += dt * 6 * w;
    s.page.visible = w < 1;
    // the light ball: bright, shrinking as it nears the kid
    s.halo.position.set(px, py, pz);
    s.halo.material.opacity = 0.65 + 0.35 * w;
    s.halo.scale.setScalar(2.3 - 1.5 * u);
    s.rays.position.set(px, py, pz);
    s.rays.material.opacity = 0.45 * (1 - w);
    s.pool.material.opacity *= 1 - w;
    if (Math.random() < dt * 40) { // a trail of gold sparks behind it
      kit.glow.emit({ p: { x: px + rnd(-0.1, 0.1), y: py + rnd(-0.1, 0.1), z: pz + rnd(-0.1, 0.1) }, v: { x: 0, y: rnd(-0.2, 0.4), z: 0 },
        life: rnd(0.35, 0.6), w: rnd(0.08, 0.14) * (1 - 0.5 * u), shape: 1, color: GOLD, alpha: 0.9 });
    }
    // its notes follow, circling tighter round it
    for (const [i, n] of s.notes.entries()) {
      const a = n.a + t * (2 + 4 * u);
      const r = n.r * (1 - 0.8 * u);
      n.s.position.set(px + Math.cos(a) * r, py + n.dy * (1 - u), pz + Math.sin(a) * r);
      n.s.scale.setScalar(0.34 * (1 - 0.6 * u));
    }
    if (f < 1) return false;
    const p = { x: to.x, y: 1, z: to.z };
    kit.glow.emit({ p, life: 0.14, w: 1.8, shape: 1, color: 0xffffff, alpha: 1 });
    kit.glow.emit({ p, life: 0.45, w: 2.6, shape: 1, color: GOLD, alpha: 0.6 });
    kit.embers(p, GOLD, 10, 0.9);
    s.onCards?.(); // only now: the cards
    return true;
  }

  function removeShow(s) {
    for (const o of [s.shaft, s.page, s.halo, s.rays, s.pool, ...s.notes.map((n) => n.s)]) {
      scene.remove(o);
      o.material.dispose();
    }
  }

  return {
    burst,
    update(dt, camera) {
      updatePieces(dt);
      for (let i = shows.length - 1; i >= 0; i--) {
        if (updateShow(shows[i], dt, camera)) { removeShow(shows[i]); shows.splice(i, 1); }
      }
    },
    clear() {
      for (const p of pieces) scene.remove(p.mesh);
      pieces.length = 0;
      for (const s of shows) removeShow(s);
      shows.length = 0;
    },
  };
}
