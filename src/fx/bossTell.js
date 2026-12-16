import * as THREE from 'three';
import { FX_LAYER } from './outline.js';

// Boss ground telegraphs: the only red warnings in the game (monsters use white airTell).
//   circle - crisp red rim from the first frame, faint red fill growing from the centre to the
//            rim over `life`, bright pulsing flash in the last `flash` s; `arrowsIn` adds
//            chevrons running toward the centre (suction).
//   band   - the travelling Sound Wave ring, brightest at its outer edge.
// Depth: lifted to Y, no depth write, negative polygonOffset (docs/visual-plan.md §8.1).
// Meshes are pooled; nothing is allocated per tell once the pool is warm.

const Y = 0.1; // above the arena floor decals (tops up to ~0.0905), below light pools (0.12+)
const RED = 0xff2a2a;
const RIM_M = 0.18; // rim width in metres

const VERT = /* glsl */ `
  varying vec2 vP;
  void main() {
    vP = position.xz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const CIRCLE_FRAG = /* glsl */ `
  uniform vec3 uColor;
  uniform float uFill;   // 0 -> 1 over life: radius fraction the fill has reached
  uniform float uFlash;  // 0 -> 1 over the last flash seconds
  uniform float uRim;    // rim width, fraction of radius
  uniform float uArrows; // 1 = inward chevrons
  uniform float uTime;
  varying vec2 vP;
  void main() {
    float r = length(vP);
    if (r > 1.0) discard;
    float rim = 1.0 - smoothstep(uRim * 0.6, uRim, 1.0 - r);
    float fill = (1.0 - smoothstep(uFill - 0.02, uFill, r)) * step(0.001, uFill);
    float front = fill * smoothstep(uFill - 0.12, uFill, r);
    float a = 0.07 + fill * 0.22 + front * 0.22;
    // chevrons: phase constant along r = (k - 1.6 t) / 3, so they run inward; the side
    // offset puts each V's tip toward the centre
    float ang = atan(vP.x, vP.y);
    float v = abs(fract(ang / 6.28318 * 12.0) - 0.5) * 2.0;
    float ph = fract(r * 3.0 - v * 0.15 + uTime * 1.6);
    float chev = (1.0 - smoothstep(0.0, 0.12, ph)) * (1.0 - smoothstep(0.55, 0.9, v))
               * smoothstep(0.1, 0.3, r) * (1.0 - smoothstep(0.85, 0.95, r));
    a += uArrows * chev * 0.45;
    a = max(a, rim * 0.95);
    float pulse = 0.6 + 0.4 * sin(uTime * 38.0);
    a = mix(a, max(a, 0.6), uFlash);
    vec3 hot = vec3(1.0, 0.6, 0.55);
    vec3 col = mix(uColor, hot, rim * 0.25 + uFlash * pulse * 0.7);
    gl_FragColor = vec4(col, a);
  }
`;

const BAND_FRAG = /* glsl */ `
  uniform vec3 uColor;
  uniform float uInner; // inner edge, fraction of the outer radius
  varying vec2 vP;
  void main() {
    float r = length(vP);
    if (r > 1.0 || r < uInner) discard;
    float t = (r - uInner) / max(1.0 - uInner, 0.001);
    float a = mix(0.3, 1.0, t * t) * smoothstep(0.0, 0.15, t);
    vec3 col = mix(uColor, vec3(1.0, 0.75, 0.7), pow(t, 4.0) * 0.8);
    gl_FragColor = vec4(col, a);
  }
`;

function tellMaterial(frag, uniforms) {
  return new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: frag,
    uniforms: { uColor: { value: new THREE.Color(RED) }, ...uniforms },
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    fog: false,
    side: THREE.DoubleSide,
  });
}

export function createBossTell(scene) {
  const geo = new THREE.CircleGeometry(1, 72).rotateX(-Math.PI / 2);
  const circles = []; // { mesh, t, life, flash, on }
  let time = 0;

  function addMesh(mat) {
    const m = new THREE.Mesh(geo, mat);
    m.frustumCulled = false;
    m.layers.set(FX_LAYER);
    m.renderOrder = 4; // under the particle layers (5, 6)
    m.visible = false;
    scene.add(m);
    return m;
  }

  const bandMesh = addMesh(tellMaterial(BAND_FRAG, { uInner: { value: 0 } }));

  function acquire() {
    let c = circles.find((x) => !x.on);
    if (!c) {
      c = {
        mesh: addMesh(tellMaterial(CIRCLE_FRAG, {
          uFill: { value: 0 }, uFlash: { value: 0 }, uRim: { value: 0.06 },
          uArrows: { value: 0 }, uTime: { value: 0 },
        })),
      };
      circles.push(c);
    }
    return c;
  }

  return {
    /** Accepts a skill-runner 'tell' event as is; extra fields are ignored. The returned { mesh } is pooled: invalid once its life ends. */
    circle({ at, radius, life, flash = 0.25, arrowsIn = false }) {
      const c = acquire();
      c.on = true;
      c.t = 0;
      c.life = Math.max(life, 0.001);
      c.flash = flash;
      const m = c.mesh;
      m.position.set(at.x, Y, at.z);
      m.scale.setScalar(radius);
      m.visible = true;
      const u = m.material.uniforms;
      u.uFill.value = 0;
      u.uFlash.value = 0;
      u.uRim.value = THREE.MathUtils.clamp(RIM_M / radius, 0.02, 0.12);
      u.uArrows.value = arrowsIn ? 1 : 0;
      u.uTime.value = time;
      return { mesh: m };
    },

    /** wave = { at, r, thick } (r = band centre line) or null to hide. */
    band(wave) {
      if (!wave) { bandMesh.visible = false; return; }
      const outer = Math.max(wave.r + wave.thick / 2, 0.01);
      bandMesh.position.set(wave.at.x, Y, wave.at.z);
      bandMesh.scale.setScalar(outer);
      bandMesh.material.uniforms.uInner.value = Math.max(0, wave.r - wave.thick / 2) / outer;
      bandMesh.visible = true;
    },

    update(dt) {
      time += dt;
      for (const c of circles) {
        if (!c.on) continue;
        c.t += dt;
        const u = c.mesh.material.uniforms;
        u.uTime.value = time;
        u.uFill.value = Math.min(1, c.t / c.life);
        u.uFlash.value = c.flash > 0 ? THREE.MathUtils.clamp((c.t - (c.life - c.flash)) / c.flash, 0, 1) : 0;
        if (c.t >= c.life) {
          c.on = false;
          c.mesh.visible = false;
        }
      }
    },

    clear() {
      for (const c of circles) {
        c.on = false;
        c.mesh.visible = false;
      }
      bandMesh.visible = false;
    },

    dispose() {
      for (const m of [bandMesh, ...circles.map((c) => c.mesh)]) {
        scene.remove(m);
        m.material.dispose();
      }
      circles.length = 0;
      geo.dispose();
    },
  };
}
