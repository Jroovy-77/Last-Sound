import * as THREE from 'three';

// Full-screen whirlpool (boss suck-in): copies the finished frame, then redraws it twisted and
// pulled toward the screen centre. Costs nothing while amount is 0 (render() returns early).

export function createSwirl(renderer) {
  const size = new THREE.Vector2();
  let tex = null;
  const material = new THREE.ShaderMaterial({
    uniforms: { uTex: { value: null }, uAmount: { value: 0 }, uAspect: { value: 1 } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `
      uniform sampler2D uTex; uniform float uAmount; uniform float uAspect; varying vec2 vUv;
      void main() {
        vec2 p = vUv - 0.5; p.x *= uAspect;
        float r = length(p);
        float k = 1.0 - smoothstep(0.0, 0.9, r);
        float a = uAmount * 7.0 * k * k;              // twist, strongest near the centre
        float s = sin(a), c = cos(a);
        p = mat2(c, -s, s, c) * p;
        p *= 1.0 + uAmount * 1.4 * (0.4 + r);         // pull the picture in toward the centre
        p.x /= uAspect;
        vec2 uv = clamp(p + 0.5, 0.001, 0.999);
        vec3 col = texture2D(uTex, uv).rgb;
        col *= 1.0 - uAmount * 0.35 * smoothstep(0.2, 0.8, r);
        gl_FragColor = vec4(col, 1.0);
      }`,
    depthTest: false,
    depthWrite: false,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  quad.frustumCulled = false;
  const scene = new THREE.Scene();
  scene.add(quad);
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  return {
    /** amount 0..1; call right after the frame was drawn to the screen. */
    render(amount) {
      if (!(amount > 0)) return;
      renderer.getDrawingBufferSize(size);
      if (!tex || tex.image.width !== size.x || tex.image.height !== size.y) {
        tex?.dispose();
        tex = new THREE.FramebufferTexture(size.x, size.y);
      }
      renderer.copyFramebufferToTexture(tex);
      material.uniforms.uTex.value = tex;
      material.uniforms.uAmount.value = amount;
      material.uniforms.uAspect.value = size.x / size.y;
      const autoClear = renderer.autoClear;
      renderer.autoClear = false;
      renderer.render(scene, camera);
      renderer.autoClear = autoClear;
    },
  };
}
