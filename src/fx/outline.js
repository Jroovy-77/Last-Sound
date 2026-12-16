import * as THREE from 'three';

// Thin black ink outline over the whole world (screen-space, one extra full-screen pass).
//
// 1. The world (layer 0) renders into an MSAA target with a depth texture.
// 2. A full-screen pass copies the color, darkens pixels where depth breaks (silhouettes)
//    or bends (creases), and writes the original depth back with gl_FragDepth.
// 3. VFX (FX_LAYER) render on top with normal depth testing, so effects stay un-outlined
//    but are still hidden behind walls.
//
// Edge test: a perspective depth-buffer value is affine in 1/z, so it changes linearly
// across any flat surface on screen. Its second difference (Laplacian) is ~0 on floors and
// walls at every angle and spikes only at depth jumps and folds: no false lines on slanted ground.

export const FX_LAYER = 1;

const VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const FRAG = /* glsl */ `
  uniform sampler2D tColor;
  uniform sampler2D tDepth;
  uniform vec2 uTexel;      // one pixel step, already scaled by thickness
  uniform float uNear;
  uniform float uFar;
  uniform vec3 uInk;
  uniform float uStrength;
  uniform float uSilhouette; // relative 1/z jump that counts as a full line
  uniform float uCrease;     // weaker line for folds on the same object
  uniform vec2 uFade;        // view distance where lines fade out (fog)
  varying vec2 vUv;

  float invZ(float d) {
    // 1/viewZ from a perspective depth value (linear in screen space on planes)
    float z = uNear * uFar / (uFar - d * (uFar - uNear));
    return 1.0 / z;
  }

  void main() {
    float dc = texture2D(tDepth, vUv).r;
    vec4 col = texture2D(tColor, vUv);
    gl_FragDepth = dc;
    if (dc >= 1.0) { // sky / background
      gl_FragColor = col;
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      return;
    }

    float c = invZ(dc);
    float l = invZ(texture2D(tDepth, vUv - vec2(uTexel.x, 0.0)).r);
    float r = invZ(texture2D(tDepth, vUv + vec2(uTexel.x, 0.0)).r);
    float d = invZ(texture2D(tDepth, vUv - vec2(0.0, uTexel.y)).r);
    float u = invZ(texture2D(tDepth, vUv + vec2(0.0, uTexel.y)).r);

    // Second difference, relative to this pixel's 1/z (scale-free across distance).
    float lap = (abs(l + r - 2.0 * c) + abs(d + u - 2.0 * c)) / c;
    // Only the nearer side of a jump draws the line (a neighbor is farther = smaller 1/z),
    // so outlines hug the front object and stay one pixel thin.
    float jump = max(max(c - l, c - r), max(c - d, c - u)) / c;

    float sil = smoothstep(uSilhouette * 0.5, uSilhouette, jump);
    float crease = smoothstep(uCrease * 0.5, uCrease, lap) * 0.6;
    float edge = max(sil, crease);

    float viewZ = 1.0 / c;
    edge *= 1.0 - smoothstep(uFade.x, uFade.y, viewZ);

    gl_FragColor = vec4(mix(col.rgb, uInk, edge * uStrength), col.a);
    // The target holds linear color; apply the renderer's tone mapping and sRGB output here.
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createOutline(renderer, {
  thickness = 1, // CSS px
  color = 0x0b0910,
  strength = 0.9,
  silhouette = 0.06,
  crease = 0.012,
} = {}) {
  const size = new THREE.Vector2();
  renderer.getDrawingBufferSize(size);

  const depthTexture = new THREE.DepthTexture(size.x, size.y);
  depthTexture.type = THREE.UnsignedIntType;
  const target = new THREE.WebGLRenderTarget(size.x, size.y, {
    samples: 4,
    type: THREE.HalfFloatType,
    depthTexture,
  });
  target.texture.colorSpace = THREE.LinearSRGBColorSpace;

  const material = new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms: {
      tColor: { value: target.texture },
      tDepth: { value: depthTexture },
      uTexel: { value: new THREE.Vector2() },
      uNear: { value: 1 },
      uFar: { value: 100 },
      uInk: { value: new THREE.Color(color) },
      uStrength: { value: strength },
      uSilhouette: { value: silhouette },
      uCrease: { value: crease },
      uFade: { value: new THREE.Vector2(30, 45) },
    },
    depthTest: true,
    depthWrite: true,
    depthFunc: THREE.AlwaysDepth,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  quad.frustumCulled = false;
  const postScene = new THREE.Scene();
  postScene.add(quad);
  const postCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  const params = { thickness, enabled: true };

  function resize() {
    renderer.getDrawingBufferSize(size);
    if (target.width !== size.x || target.height !== size.y) target.setSize(size.x, size.y);
    const px = params.thickness * renderer.getPixelRatio();
    material.uniforms.uTexel.value.set(px / size.x, px / size.y);
  }

  return {
    params,
    uniforms: material.uniforms,

    render(scene, camera) {
      if (!params.enabled) {
        const m = camera.layers.mask; // plain path: one render of world + VFX
        camera.layers.enable(FX_LAYER);
        renderer.render(scene, camera);
        camera.layers.mask = m;
        return;
      }
      resize();
      const u = material.uniforms;
      u.uNear.value = camera.near;
      u.uFar.value = camera.far;
      if (scene.fog?.isFog) u.uFade.value.set(scene.fog.near + (scene.fog.far - scene.fog.near) * 0.35, scene.fog.far);

      const mask = camera.layers.mask;
      const autoClear = renderer.autoClear;

      // 1. world
      camera.layers.set(0);
      renderer.setRenderTarget(target);
      renderer.clear();
      renderer.render(scene, camera);

      // 2. outline + depth copy to the screen
      renderer.setRenderTarget(null);
      renderer.clear();
      renderer.render(postScene, postCamera);

      // 3. VFX on top, depth-tested against the copied depth
      renderer.autoClear = false;
      camera.layers.set(FX_LAYER);
      const bg = scene.background;
      scene.background = null;
      renderer.render(scene, camera);
      scene.background = bg;

      renderer.autoClear = autoClear;
      camera.layers.mask = mask;
    },
  };
}
