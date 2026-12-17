// Flute Frostbite frost coat: a white, grainy crust of frost painted onto an enemy's own skin.
// It creeps up from the feet (`uFrost` 0 = none, 1 = covered to the head) with a ragged, patchy edge,
// like frost building up on something very cold. Driven by fx/elementVfx.js through enemy.frost.
// Patched into the enemy's (per-enemy, cloned) materials with onBeforeCompile; no new meshes.

const VERT_HEAD = /* glsl */ `
varying vec3 vFrostP;
`;
const VERT_BODY = /* glsl */ `
vFrostP = (modelMatrix * vec4(transformed, 1.0)).xyz;
`;

const FRAG_HEAD = /* glsl */ `
uniform float uFrost;
uniform float uFrostBase;
uniform float uFrostH;
varying vec3 vFrostP;
float frostHash(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float frostNoise(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(frostHash(i), frostHash(i + vec3(1, 0, 0)), f.x), mix(frostHash(i + vec3(0, 1, 0)), frostHash(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(frostHash(i + vec3(0, 0, 1)), frostHash(i + vec3(1, 0, 1)), f.x), mix(frostHash(i + vec3(0, 1, 1)), frostHash(i + vec3(1, 1, 1)), f.x), f.y),
    f.z);
}
float frostCover = 0.0;
vec3 frostCol = vec3(0.0);
float frostGlint = 0.0;
`;

// after #include <color_fragment>: diffuseColor is the surface colour
const FRAG_COLOR = /* glsl */ `
if (uFrost > 0.001) {
  float fh = (vFrostP.y - uFrostBase) / uFrostH;          // 0 at the feet, 1 at the head
  float big = frostNoise(vFrostP * 4.5);
  float clump = frostNoise(vFrostP * 16.0);
  float edge = uFrost * 1.1 - fh + (big - 0.5) * 0.25;    // ragged line creeping upward
  frostCover = smoothstep(0.0, 0.14, edge + (clump - 0.5) * 0.14); // patchy where it is thin
  float grain = frostHash(floor(vFrostP * 60.0));          // snow-crust granules
  frostCol = mix(vec3(0.58, 0.78, 0.94), vec3(0.97, 0.99, 1.0), smoothstep(0.3, 0.95, grain * 0.55 + clump * 0.6));
  frostGlint = step(0.975, grain) * frostCover;            // a few hard sparkling grains
  diffuseColor.rgb = mix(diffuseColor.rgb, frostCol, frostCover * 0.95);
}
`;

// after #include <emissivemap_fragment>: the frost glows a little so it reads at night
const FRAG_EMISSIVE = /* glsl */ `
totalEmissiveRadiance = mix(totalEmissiveRadiance, frostCol * 0.42, frostCover) + vec3(0.8, 0.9, 1.0) * frostGlint;
`;

/** Patch an enemy's materials; returns the shared uniforms ({ uFrost, uFrostBase, uFrostH }). */
export function addFrostCoat(materials) {
  const u = { uFrost: { value: 0 }, uFrostBase: { value: 0 }, uFrostH: { value: 1 } };
  for (const m of materials) {
    const prev = m.onBeforeCompile;
    m.onBeforeCompile = (s, r) => {
      prev?.call(m, s, r);
      Object.assign(s.uniforms, u);
      s.vertexShader = s.vertexShader
        .replace('#include <common>', `#include <common>\n${VERT_HEAD}`)
        .replace('#include <project_vertex>', `#include <project_vertex>\n${VERT_BODY}`);
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>\n${FRAG_HEAD}`)
        .replace('#include <color_fragment>', `#include <color_fragment>\n${FRAG_COLOR}`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${FRAG_EMISSIVE}`);
    };
    m.customProgramCacheKey = () => 'frostCoat';
    m.needsUpdate = true;
  }
  return u;
}
