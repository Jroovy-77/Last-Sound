import * as THREE from 'three';
import { WORLD } from '../config.js';

// One shared material for ALL static world geometry (one shader program, no state switches).
// Patched with onBeforeCompile for cheap effects:
//  1. Desaturation: vertex colors hold the "true" colors; uSaturation washes them to the
//     gray world of the design. The color-return effect later raises it locally.
//  2. Occlusion fade: every building has a fade group id baked into its vertices (aGid).
//     A tiny texture holds one fade value per group (written each frame by the stage's
//     occlusion test); faded buildings are dithered down to a faint ghost, whole building
//     at once, while their base (< uFadeMinY) stays as a footprint. No extra draw calls,
//     no transparency sorting, shadows unchanged (the shadow pass doesn't use this patch).
//  3. Painted grain: world-space value noise (2 scales) breaks up flat vertex colors, so
//     walls, cars and decals look hand-painted without UVs or textures.
//  4. Tint: per-stage color grade (warm ash for stage 1, cold teal for the subway...).
//  5. Height fog: extra fog that is thick near the ground and thin up high, broken into
//     slowly drifting patches by noise. Far streets sink into mist, roofs stay readable.
//  6. Cloud shadows (outdoor stages): big soft patches where the sun is cut off drift across
//     the ground and the buildings (direct light only; the sky light stays).
//  7. Wall foot: walls darken toward the ground, so buildings and cars sit on the street.
//  (user, 18 Dec: the map looked flat and lifeless)
// All values come from the stage's env (see applyWorldEnv), tunable per stage.

function emptyFadeTexture() {
  const t = new THREE.DataTexture(new Uint8Array(1), 1, 1, THREE.RedFormat);
  t.needsUpdate = true;
  return t;
}

/** One R8 texel per fade group; the stage writes `data` and flags needsUpdate. */
export function createFadeTexture(groupCount) {
  const w = Math.max(1, Math.min(groupCount, 1024));
  const h = Math.max(1, Math.ceil(groupCount / w));
  const data = new Uint8Array(w * h);
  const tex = new THREE.DataTexture(data, w, h, THREE.RedFormat);
  tex.needsUpdate = true;
  worldUniforms.uFadeTex.value = tex;
  worldUniforms.uFadeSize.value.set(w, h);
  return { tex, data };
}

export const worldUniforms = {
  uSaturation: { value: WORLD.saturation },
  uFadeTex: { value: emptyFadeTexture() },
  uFadeSize: { value: new THREE.Vector2(1, 1) }, // texture width, height (in groups)
  uFadeMinY: { value: WORLD.fadeMinY },
  uFadeMax: { value: WORLD.fadeMax },
  uTime: { value: 0 },
  uTint: { value: new THREE.Color(1, 1, 1) },
  uGrain: { value: 0 },
  // x = density (0 = off), y = falloff height (m), z = patch noise scale (1/m), w = start depth (m from camera)
  uHFog: { value: new THREE.Vector4(0, 1, 0.08, 10) },
  uGlowSat: { value: 0.7 }, // lamps and tail lights keep some color in the gray world
  // Color burst (vfx.colorBurst): uBurst = x, z center, radius, strength of a spreading patch of
  // color (above 1 = richer than true).
  uBurst: { value: new THREE.Vector4(0, 0, 1, 0) },
  // x = noise scale (1/m), y = drift speed (m/s), z = strength (0 = off, 1 = no sun under a cloud)
  uCloud: { value: new THREE.Vector4(0, 0, 0, 0) },
  uWallAO: { value: 0 }, // how dark a wall gets at its foot (0 = off)
};

/** Push a stage env's look values into the shared uniforms. Call when a stage loads. */
export function applyWorldEnv(env) {
  const t = env.tint ?? [1, 1, 1];
  worldUniforms.uTint.value.setRGB(t[0], t[1], t[2]);
  worldUniforms.uGrain.value = env.grain ?? 0;
  const h = env.heightFog;
  worldUniforms.uHFog.value.set(h?.density ?? 0, h?.height ?? 1, h?.scale ?? 0.08, h?.start ?? 10);
  worldUniforms.uGlowSat.value = env.glowSaturation ?? 0.7;
  const c = env.clouds;
  worldUniforms.uCloud.value.set(c?.scale ?? 0.03, c?.speed ?? 1, c?.strength ?? 0, 0);
  worldUniforms.uWallAO.value = env.wallAO ?? WORLD.wallAO;
  // Per-stage color amount: the world gets less gray as the kid nears the boss (stage 3, theater).
  worldUniforms.uSaturation.value = env.saturation ?? WORLD.saturation;
}

const NOISE = /* glsl */ `
float wHash(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float wNoise(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(wHash(i), wHash(i + vec3(1, 0, 0)), f.x), mix(wHash(i + vec3(0, 1, 0)), wHash(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(wHash(i + vec3(0, 0, 1)), wHash(i + vec3(1, 0, 1)), f.x), mix(wHash(i + vec3(0, 1, 1)), wHash(i + vec3(1, 1, 1)), f.x), f.y),
    f.z);
}`;

const PARS = /* glsl */ `
uniform float uSaturation;
uniform float uTime;
uniform vec3 uTint;
uniform float uGrain;
uniform vec4 uHFog;
uniform float uGlowSat;
uniform vec4 uBurst;
uniform vec4 uCloud;
uniform float uWallAO;
varying vec3 vWorldPos;
${NOISE}`;

// after #include <lights_fragment_end> (lit parts): cloud shadows on the sun's light, walls dark at their foot
const LIGHT_SHAPE = (walls) => /* glsl */ `
#include <lights_fragment_end>
if (uCloud.z > 0.0) {
  vec2 cq = vWorldPos.xz * uCloud.x + vec2(uTime, uTime * 0.6) * uCloud.y * uCloud.x;
  float cn = wNoise(vec3(cq, 0.0)) * 0.65 + wNoise(vec3(cq * 2.3, 1.7)) * 0.35;
  float ck = 1.0 - uCloud.z * smoothstep(0.42, 0.68, cn);
  reflectedLight.directDiffuse *= ck;
  reflectedLight.directSpecular *= ck;
}
${walls ? `if (uWallAO > 0.0) {
  vec3 wn = normalize((vec4(normal, 0.0) * viewMatrix).xyz); // view -> world (rotation only)
  float wall = 1.0 - smoothstep(0.35, 0.75, abs(wn.y));
  float foot = mix(1.0 - uWallAO, 1.0, smoothstep(0.0, 1.6, vWorldPos.y));
  float k = mix(1.0, foot, wall);
  reflectedLight.directDiffuse *= k;
  reflectedLight.indirectDiffuse *= k;
}` : ''}`;

const desat = (glow) => /* glsl */ `
#include <color_fragment>
{
  float lum = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
  float burstR = max(uBurst.z, 0.001);
  float burst = uBurst.w * (1.0 - smoothstep(burstR * 0.55, burstR, distance(vWorldPos.xz, uBurst.xy)));
  float sat = max(uSaturation, burst);
  diffuseColor.rgb = max(mix(vec3(lum), diffuseColor.rgb, ${glow ? 'max(sat, uGlowSat)' : 'sat'}), vec3(0.0));
  ${glow ? '' : `float g = (wNoise(vWorldPos * 0.45) - 0.5) + (wNoise(vWorldPos * 2.3) - 0.5) * 0.5;
  diffuseColor.rgb *= 1.0 + g * uGrain;`}
  diffuseColor.rgb *= uTint;
}`;

const HEIGHT_FOG = /* glsl */ `
#ifdef USE_FOG
  float fogFactor = smoothstep(fogNear, fogFar, vFogDepth);
  if (uHFog.x > 0.0) {
    vec3 q = vec3(vWorldPos.x * uHFog.z + uTime * 0.035, uTime * 0.02, vWorldPos.z * uHFog.z + uTime * 0.022);
    float patches = wNoise(q) * 0.65 + wNoise(q * 2.7) * 0.35;
    float hf = uHFog.x * exp(-max(vWorldPos.y, 0.0) / uHFog.y) * mix(0.25, 1.35, patches)
      * smoothstep(uHFog.w, uHFog.w + 14.0, vFogDepth);
    fogFactor = 1.0 - (1.0 - fogFactor) * (1.0 - clamp(hf, 0.0, 1.0));
  }
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, fogFactor);
#endif`;

const FADE_VERTEX = /* glsl */ `
#include <project_vertex>
vWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
vFade = 0.0;
if (aGid > 0.5) {
  float id = aGid - 1.0;
  vec2 uv = vec2(mod(id, uFadeSize.x) + 0.5, floor(id / uFadeSize.x) + 0.5) / uFadeSize;
  vFade = texture2D(uFadeTex, uv).r;
}`;

const FADE_FRAGMENT = /* glsl */ `
#include <clipping_planes_fragment>
if (vFade > 0.004 && vWorldPos.y > uFadeMinY) {
  float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  if (ign < vFade * uFadeMax) discard;
}`;

/** opts.fade: per-building occlusion fade. opts.glow: unlit parts (no grain, keep color). opts.walls: wall-foot shade. */
export function patchWorldShader(shader, { fade = false, glow = false, walls = false } = {}) {
  Object.assign(shader.uniforms, worldUniforms); // same uniform objects shared by every material
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vWorldPos;')
    .replace('#include <project_vertex>', '#include <project_vertex>\nvWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\n${PARS}`)
    .replace('#include <color_fragment>', desat(glow))
    .replace('#include <fog_fragment>', HEIGHT_FOG);
  if (!glow) shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_end>', LIGHT_SHAPE(walls));
  if (!fade) return;
  shader.vertexShader = shader.vertexShader
    .replace(
      '#include <common>',
      '#include <common>\nattribute float aGid;\nuniform sampler2D uFadeTex;\nuniform vec2 uFadeSize;\nvarying float vFade;',
    )
    .replace('#include <project_vertex>\nvWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;', FADE_VERTEX);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nuniform float uFadeMinY;\nuniform float uFadeMax;\nvarying float vFade;')
    .replace('#include <clipping_planes_fragment>', FADE_FRAGMENT);
}

/** Lit, flat-shaded, vertex-colored: the hand-painted low-poly look. */
export const worldMaterial = new THREE.MeshStandardMaterial({
  vertexColors: true,
  flatShading: true,
  roughness: 0.95,
  metalness: 0,
});
worldMaterial.onBeforeCompile = (s) => patchWorldShader(s, { fade: true, walls: true });
worldMaterial.customProgramCacheKey = () => 'world-lit';

/** Unlit glow parts (lamps, signs, daylight at the top of stairs). Fog still applies. */
export const glowMaterial = new THREE.MeshBasicMaterial({ vertexColors: true });
glowMaterial.onBeforeCompile = (s) => patchWorldShader(s, { glow: true, fade: true });
glowMaterial.customProgramCacheKey = () => 'world-glow';
