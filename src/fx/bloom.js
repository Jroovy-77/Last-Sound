import * as THREE from 'three';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { BLOOM } from '../config.js';

// Soft glow round the brightest things on screen: lamp cores, skill shards' white cores, sparks, the
// open exit (user, 18 Dec, map atmosphere round 3). Runs on the finished frame, after the ink outline
// (fx/outline.js stays as it is): the frame is copied into a texture, UnrealBloomPass keeps only what
// is brighter than BLOOM.threshold, blurs it at a reduced size and adds it back over the screen.
// Settings > Glow switches it off (one copy + a few small blurs a frame).

export function createBloom(renderer) {
  const size = new THREE.Vector2();
  let frame = null; // FramebufferTexture the size of the drawing buffer
  const src = { texture: null }; // UnrealBloomPass reads readBuffer.texture only
  const pass = new UnrealBloomPass(new THREE.Vector2(256, 256), BLOOM.strength, BLOOM.radius, BLOOM.threshold);
  pass.renderToScreen = true;
  const params = { enabled: true };

  function resize() {
    renderer.getDrawingBufferSize(size);
    if (frame && frame.image.width === size.x && frame.image.height === size.y) return;
    frame?.dispose();
    frame = new THREE.FramebufferTexture(size.x, size.y);
    src.texture = frame;
    pass.setSize(Math.max(2, Math.round(size.x * BLOOM.scale)), Math.max(2, Math.round(size.y * BLOOM.scale))); // blurs at half of this
  }

  return {
    params,
    pass,
    /** After the frame is on the screen: add the glow over it. */
    render() {
      if (!params.enabled) return;
      resize();
      renderer.copyFramebufferToTexture(frame); // the screen's bytes, already sRGB (an sRGB texture cannot take the copy)
      const out = renderer.outputColorSpace;
      renderer.outputColorSpace = THREE.LinearSRGBColorSpace; // so the pass's redraw of the frame does not encode it again (greys it)
      pass.render(renderer, null, src, 0, false);
      renderer.outputColorSpace = out;
    },
    dispose() { frame?.dispose(); pass.dispose(); },
  };
}
