import * as THREE from 'three';
import { LANDMARK, CAMERA } from '../config.js';

// The boss's Theater as a landmark (plan keepdetail-4-8/04, user chose "direction + things in the
// world"). The game camera looks steeply down, so nothing on the horizon can be seen while playing;
// instead:
//  - a giant dark Theater silhouette with a slow black vortex over its roof stands off the map in
//    the same world direction on every stage (closer each stage); the stage-entry camera pulls back
//    to show it. fog: false so it reads as a black shape against the haze.
//  - all over the stage, faint streaks of coloured sound drift one way: toward the Theater. Seen
//    from anywhere, they say where the sound is being swallowed.
//  - ui/edgeMarkers.js points at it from the screen edge.
// Stage 3 has the real Theater in the map: only the vortex (over it) and the streaks.

/** Unit vector (x, z), the same on every stage: from the map centre toward the boss. */
export function landmarkDir(cfg = LANDMARK) {
  const l = Math.hypot(cfg.dir.x, cfg.dir.z);
  return { x: cfg.dir.x / l, z: cfg.dir.z / l };
}

/** Where the Theater stands for a zone: { x, z, scale, silhouette } or null (no landmark). */
export function landmarkSpot(zoneId, bounds, cfg = LANDMARK) {
  const s = cfg.stages[zoneId];
  if (!s) return null;
  if (s.at) return { x: s.at.x, z: s.at.z, scale: s.scale, silhouette: false, vortexY: s.vortexY };
  const d = landmarkDir(cfg);
  const half = Math.max(bounds.maxX - bounds.minX, bounds.maxZ - bounds.minZ) / 2;
  return { x: d.x * (half + s.dist), z: d.z * (half + s.dist), scale: s.scale, silhouette: true, vortexY: s.vortexY };
}

const INK = 0x0d0b10;

function basic(color, opts = {}) {
  return new THREE.MeshBasicMaterial({ color, fog: false, ...opts });
}

/** A soft round smudge (canvas texture) for the vortex discs. */
function smudgeTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 8, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.55, 'rgba(255,255,255,0.55)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  // a few spiral arms so the spin is visible
  g.globalCompositeOperation = 'destination-out';
  g.strokeStyle = 'rgba(0,0,0,0.55)';
  g.lineWidth = 7;
  for (let k = 0; k < 3; k++) {
    g.beginPath();
    for (let t = 0; t < 1; t += 0.02) {
      const a = k * (Math.PI * 2 / 3) + t * 4;
      const r = 10 + t * 54;
      g.lineTo(64 + Math.cos(a) * r, 64 + Math.sin(a) * r);
    }
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function theater(group) {
  const ink = basic(INK);
  const body = new THREE.Mesh(new THREE.BoxGeometry(30, 22, 20), ink);
  body.position.y = 11;
  group.add(body);
  // gabled roof
  const roof = new THREE.Mesh(new THREE.CylinderGeometry(11, 11, 30, 3, 1), ink);
  roof.rotation.z = Math.PI / 2;
  roof.rotation.x = Math.PI / 2;
  roof.scale.set(1, 1, 0.55);
  roof.position.set(0, 22 + 4, 0);
  group.add(roof);
  // two towers and a row of columns on the front (+z faces the city)
  for (const x of [-17, 17]) {
    const t = new THREE.Mesh(new THREE.BoxGeometry(6, 34, 6), ink);
    t.position.set(x, 17, 6);
    group.add(t);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(4.4, 8, 4), ink);
    cap.position.set(x, 38, 6);
    cap.rotation.y = Math.PI / 4;
    group.add(cap);
  }
  for (let i = 0; i < 6; i++) {
    const col = new THREE.Mesh(new THREE.BoxGeometry(1.4, 16, 1.4), ink);
    col.position.set(-11 + i * 4.4, 8, 11);
    group.add(col);
  }
  // the marquee: the one warm thing left, dim gold (the colour nothing else in the grey city has)
  const gold = basic(0xc9a24a, { transparent: true, opacity: 0.85 });
  const marquee = new THREE.Mesh(new THREE.BoxGeometry(22, 1.6, 0.6), gold);
  marquee.position.set(0, 17, 11.6);
  group.add(marquee);
  for (let i = 0; i < 9; i++) { // bulbs
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.45, 6, 4), basic(0xf3d27a));
    b.position.set(-10 + i * 2.5, 18.4, 11.8);
    group.add(b);
  }
}

/** The vortex over the roof: dark discs spinning, gold rings shrinking into the eye. */
function vortex(group, y, tex) {
  const parts = [];
  const discs = [[26, 0.8, 0.35], [18, 0.85, -0.55], [10, 0.95, 0.9]];
  discs.forEach(([r, o, spin], i) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(r * 2, r * 2),
      basic(INK, { map: tex, transparent: true, opacity: o, depthWrite: false, side: THREE.DoubleSide }),
    );
    m.rotation.x = -Math.PI / 2;
    m.position.y = y + i * 1.5;
    group.add(m);
    parts.push({ mesh: m, spin, kind: 'disc' });
  });
  for (let k = 0; k < 3; k++) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.96, 1, 48),
      basic(0xd9a35b, { transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = y + 2;
    group.add(ring);
    parts.push({ mesh: ring, phase: k / 3, kind: 'ring' });
  }
  return (time) => {
    for (const p of parts) {
      if (p.kind === 'disc') p.mesh.rotation.z = time * p.spin;
      else { // rings fall inward to the eye, over and over
        const u = (time * 0.25 + p.phase) % 1;
        const r = 24 * (1 - u) + 1;
        p.mesh.scale.setScalar(r);
        p.mesh.material.opacity = 0.5 * Math.sin(u * Math.PI);
      }
    }
  };
}

/**
 * Streaks of sound drifting toward the Theater around the camera focus: thin flat ribbons (one
 * InstancedMesh draw) in the instrument colours, growing in and shrinking out as they fly.
 */
function streams(cfg) {
  const n = cfg.streams.count;
  const geo = new THREE.PlaneGeometry(1, 1);
  geo.rotateX(-Math.PI / 2); // lie flat: the camera looks down on them
  geo.translate(0, 0, 0.5); // origin at the head; the body trails behind it along +z (scaled by length)
  const mat = new THREE.MeshBasicMaterial({ transparent: true, opacity: cfg.streams.opacity, depthWrite: false, fog: false });
  const mesh = new THREE.InstancedMesh(geo, mat, n);
  mesh.frustumCulled = false;
  const tints = cfg.streams.colors.map((c) => new THREE.Color(c));
  const s = Array.from({ length: n }, () => ({ x: 0, y: 0, z: 0, age: 0, life: 1, ready: false }));
  const R = cfg.streams.radius;
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const at = new THREE.Vector3();
  const size = new THREE.Vector3();

  function respawn(p, i, fx, fz, d, fresh) {
    const side = (Math.random() * 2 - 1) * R;
    const back = (fresh ? Math.random() * 2 - 1 : -1) * R; // start upstream, flow across the view
    p.x = fx + d.x * back - d.z * side;
    p.z = fz + d.z * back + d.x * side;
    p.y = 0.6 + Math.random() * 2.6;
    p.age = 0;
    p.life = 1.6 + Math.random() * 1.8;
    p.ready = true;
    mesh.setColorAt(i, tints[(Math.random() * tints.length) | 0]);
    mesh.instanceColor.needsUpdate = true;
  }

  return {
    mesh,
    update(dt, focus, toward, surge = 0) {
      const { length, width } = cfg.streams;
      const speed = cfg.streams.speed * (1 + cfg.pull.speedMul * surge); // the boss pulls harder
      mat.opacity = cfg.streams.opacity * (1 + 0.5 * surge);
      for (let i = 0; i < n; i++) {
        const p = s[i];
        let dx = toward.x - p.x;
        let dz = toward.z - p.z;
        const l = Math.hypot(dx, dz) || 1;
        dx /= l; dz /= l;
        if (!p.ready || (p.age += dt) > p.life) respawn(p, i, focus.x, focus.z, { x: dx, z: dz }, !p.ready);
        p.x += dx * speed * dt;
        p.z += dz * speed * dt;
        const k = Math.sin(Math.min(1, p.age / p.life) * Math.PI); // grow in, shrink out
        q.setFromAxisAngle(up, Math.atan2(-dx, -dz)); // local -z (head) points along the flow
        m4.compose(at.set(p.x, p.y, p.z), q, size.set(width * k, 1, length * k));
        mesh.setMatrixAt(i, m4);
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}

/** Builds the landmark for a zone (null where there is none). dispose() on zone change. */
export function createLandmark(scene, zoneId, bounds, cfg = LANDMARK) {
  const spot = landmarkSpot(zoneId, bounds, cfg);
  if (!spot) return null;
  const group = new THREE.Group();
  group.position.set(spot.x, 0, spot.z);
  group.scale.setScalar(spot.scale);
  const d = landmarkDir(cfg);
  group.rotation.y = CAMERA.yawDeg * Math.PI / 180; // front (+z) faces the camera, so the shot sees its face
  const tex = smudgeTexture();
  if (spot.silhouette) theater(group);
  const spin = vortex(group, spot.vortexY ?? 40, tex);
  scene.add(group);
  const flow = cfg.streams.count ? streams(cfg) : null; // user: no colour streaks in the world (count 0)
  if (flow) scene.add(flow.mesh);
  let time = 0;
  let spinT = 0;
  let surge = 0; // 0..1: the boss pulling the sound in (pull())
  let surgeLeft = 0;

  return {
    /** Where the camera aims to show it: in front of it (city side), so it stands up-screen. */
    focus: new THREE.Vector3(spot.x - d.x * (cfg.shot.before ?? 0), 0, spot.z - d.z * (cfg.shot.before ?? 0)),
    /** For the edge marker. */
    at: { x: spot.x, z: spot.z },
    update(dt, focus) {
      time += dt;
      surgeLeft = Math.max(0, surgeLeft - dt);
      const want = surgeLeft > 0 ? 1 : 0;
      surge += (want - surge) * Math.min(1, dt * (want ? 4 : 1.5)); // rises fast, lets go slowly
      spinT += dt * (1 + 2.5 * surge);
      spin(spinT);
      flow?.update(dt, focus, spot, surge);
    },
    /** The boss draws a breath: every streak rushes to the Theater for `time` s. */
    pull(t = cfg.pull.time) { surgeLeft = t; },
    get surge() { return surge; },
    dispose() {
      scene.remove(group);
      if (flow) scene.remove(flow.mesh);
      group.traverse((o) => {
        o.geometry?.dispose();
        o.material?.map?.dispose();
        o.material?.dispose();
      });
      flow?.mesh.geometry.dispose();
      flow?.mesh.material.dispose();
      flow?.mesh.dispose();
      tex.dispose();
    },
  };
}
