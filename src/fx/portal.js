import * as THREE from 'three';

// Stage exit: an arch of light on the exit point, with sound-wave rings turning inside and notes
// drifting in. Locked = cold dim gray; open = warm, lit with a flash (ignite). One per zone.

const WARM = new THREE.Color(0xffc987);
const COLD = new THREE.Color(0x565660);
const R = 1.5; // arch radius (m)
const H = 2.4; // pillar height (m)
const NOTES = 18;

const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const FRAG = `
uniform float uTime; uniform float uOpen; uniform vec3 uColor; varying vec2 vUv;
void main() {
  vec2 p = (vUv - 0.5) * vec2(2.0, 2.6);      // taller than wide
  p.y += 0.15;
  float d = length(vec2(p.x, max(p.y, 0.0))); // arch-shaped distance
  float inside = smoothstep(1.0, 0.9, d) * smoothstep(-1.15, -0.8, p.y);
  float a = atan(p.y, p.x);
  float wave = 0.5 + 0.5 * sin(length(p) * 14.0 - uTime * 4.0 + a * 2.0); // rings pulled inward
  float core = smoothstep(1.0, 0.0, length(p * vec2(1.4, 1.0)));
  float lit = (0.18 + 0.3 * wave * wave + core * 0.45) * mix(0.3, 1.0, uOpen);
  vec3 col = mix(uColor, vec3(1.0, 0.97, 0.9), core * core * uOpen);
  gl_FragColor = vec4(col, inside * lit);
}`;

function dotTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d');
  const r = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  r.addColorStop(0, 'rgba(255,255,255,1)');
  r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(c);
}

export function createPortal(scene) {
  const root = new THREE.Group();
  root.visible = false;
  scene.add(root);
  const add = (o) => (root.add(o), o);
  const glow = (opacity) => new THREE.MeshBasicMaterial({ color: COLD, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });

  const frameMats = [];
  const mesh = (geo, opacity, x = 0, y = 0) => {
    const m = add(new THREE.Mesh(geo, glow(opacity)));
    m.position.set(x, y, 0);
    frameMats.push({ mat: m.material, opacity });
    return m;
  };
  for (const [tube, opacity] of [[0.09, 1], [0.28, 0.22]]) { // hot edge + soft halo
    mesh(new THREE.TorusGeometry(R, tube, 8, 40, Math.PI), opacity, 0, H);
    for (const x of [-R, R]) mesh(new THREE.CylinderGeometry(tube, tube, H, 8), opacity, x, H / 2);
  }

  const uniforms = { uTime: { value: 0 }, uOpen: { value: 0 }, uColor: { value: COLD.clone() } };
  const veil = add(new THREE.Mesh(
    new THREE.PlaneGeometry(R * 2, H + R),
    new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }),
  ));
  veil.position.y = (H + R) / 2;

  const ring = add(new THREE.Mesh(new THREE.RingGeometry(1.7, 2.0, 48).rotateX(-Math.PI / 2), glow(0.5)));
  ring.position.y = 0.16;
  const burst = add(new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 48).rotateX(-Math.PI / 2), glow(0)));
  burst.position.y = 0.2;

  const tex = dotTexture();
  const noteMat = new THREE.SpriteMaterial({ map: tex, color: 0xffe2b0, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const notes = Array.from({ length: NOTES }, (_, i) => {
    const s = add(new THREE.Sprite(noteMat));
    s.userData = { phase: i / NOTES, a: (i * 2.4) % (Math.PI * 2), y: 0.4 + (i % 5) * 0.55 };
    return s;
  });

  const dir = new THREE.Vector3();
  let open = false;
  let k = 0; // 0 = locked look, 1 = open look
  let flash = 0; // ignite, 1 -> 0
  let time = 0;

  return {
    /** at = exit point, or null to hide. Returns true when this call opened it. */
    set(at, isOpen) {
      const opened = !!at && isOpen && !open;
      root.visible = !!at;
      if (at) root.position.set(at.x, 0, at.z);
      open = !!at && isOpen;
      if (!open) { k = 0; flash = 0; }
      return opened;
    },
    ignite() { flash = 1; },
    update(dt, camera) {
      if (!root.visible) return;
      time += dt;
      camera.getWorldDirection(dir);
      root.rotation.y = Math.atan2(-dir.x, -dir.z); // always face the camera
      k += ((open ? 1 : 0) - k) * Math.min(1, dt * 3);
      flash = Math.max(0, flash - dt * 1.2);
      uniforms.uTime.value = time * (0.3 + 0.7 * k);
      uniforms.uOpen.value = Math.min(1, k + flash * 0.3);
      uniforms.uColor.value.copy(COLD).lerp(WARM, k);
      const pulse = 1 + Math.sin(time * 2.4) * 0.12 * k + flash * 0.4;
      for (const f of frameMats) {
        f.mat.color.copy(uniforms.uColor.value);
        f.mat.opacity = Math.min(1, f.opacity * pulse);
      }
      ring.material.color.copy(uniforms.uColor.value);
      ring.material.opacity = 0.15 + 0.3 * k + flash * 0.2;
      ring.scale.setScalar(1 + Math.sin(time * 2) * 0.05 * k);
      burst.material.color.copy(WARM);
      burst.material.opacity = flash * 0.6;
      burst.scale.setScalar(1 + (1 - flash) * 3);
      for (const s of notes) {
        const u = s.userData;
        const t = (time * 0.35 + u.phase) % 1;
        const r = (1 - t) * 3.2;
        s.position.set(Math.cos(u.a + t * 2) * r, u.y * (1 - t) + 1.8 * t, Math.sin(u.a + t * 2) * r * 0.6 + 0.2);
        s.scale.setScalar(0.28 * Math.sin(Math.PI * t) * k);
      }
    },
  };
}
