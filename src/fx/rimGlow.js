// Rim glow for a camera shot (user, 18 Dec: the mini-boss zoom looked flat): a warm edge of light
// round the silhouette, stronger on the upper side, as if a lamp stood behind it. Painted into the
// enemy's own (cloned) materials with onBeforeCompile, so only that enemy lights up, not the walls
// round it. uRim 0 = off (the shader skips it).

const FRAG_HEAD = /* glsl */ `
uniform float uRim;
uniform vec3 uRimColor;
`;

// after #include <emissivemap_fragment>: `normal` (view space) and vViewPosition are set by then
const FRAG_RIM = /* glsl */ `
if (uRim > 0.001) {
  float facing = clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0);
  float edge = pow(1.0 - facing, 2.6);
  float up = 0.55 + 0.45 * clamp(normal.y, -1.0, 1.0); // the lamp is above and behind
  totalEmissiveRadiance += uRimColor * edge * up * uRim;
}
`;

/** Patch an enemy's materials; returns the shared uniforms ({ uRim, uRimColor }). */
export function addRimGlow(materials, color) {
  const u = { uRim: { value: 0 }, uRimColor: { value: color } };
  for (const m of materials) {
    const prev = m.onBeforeCompile;
    const prevKey = m.customProgramCacheKey;
    m.onBeforeCompile = (s, r) => {
      prev?.call(m, s, r);
      Object.assign(s.uniforms, u);
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>\n${FRAG_HEAD}`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${FRAG_RIM}`);
    };
    m.customProgramCacheKey = () => `${prevKey?.call(m) ?? ''}|rim`;
    m.needsUpdate = true;
  }
  return u;
}
