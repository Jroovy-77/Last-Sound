import * as THREE from 'three';
import { CAMERA } from '../config.js';

const DEG = Math.PI / 180;

export function createIsoCamera(aspect) {
  const camera = new THREE.PerspectiveCamera(CAMERA.fov, aspect, 1, CAMERA.far);
  // near 1 m: the camera is 14 m away, so depth precision goes to the floor decals.
  // far = just past the fog: everything beyond is fog-colored anyway, and a short frustum
  // lets three.js cull the map chunks that are out of sight (big draw-call saving).
  const pitch = CAMERA.pitchDeg * DEG;
  const yaw = CAMERA.yawDeg * DEG;

  // Offset from the follow target to the camera (a cinematic shot can lower the pitch and turn the yaw;
  // play always comes back to the fixed iso angle).
  const offset = new THREE.Vector3();
  let pitchNow = pitch;
  let yawNow = yaw;
  const setOffset = (p, y) => offset.set(Math.sin(y) * Math.cos(p), Math.sin(p), Math.cos(y) * Math.cos(p)).multiplyScalar(CAMERA.distance);
  setOffset(pitch, yaw);

  // Ground-plane directions that match the screen, used to map WASD.
  const screenUp = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
  const screenRight = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));

  const focus = new THREE.Vector3();
  let zoom = 1; // distance multiplier (boss room pulls back to fit the boss)

  function snapTo(target, wantZoom = 1) {
    focus.copy(target);
    zoom = wantZoom;
    camera.position.copy(focus).addScaledVector(offset, zoom);
    camera.lookAt(focus);
  }

  // lerp: follow rate (cinematics pass their own, e.g. a slow pan); tiltDeg / yawDeg: pitch and yaw for a shot
  function follow(target, dt, wantZoom = 1, lerp = CAMERA.followLerp, tiltDeg = null, yawDeg = null) {
    const t = 1 - Math.exp(-lerp * dt);
    focus.lerp(target, t);
    zoom += (wantZoom - zoom) * t * 0.5;
    const wantPitch = tiltDeg == null ? pitch : tiltDeg * DEG;
    const wantYaw = yawDeg == null ? yaw : yawDeg * DEG;
    if (Math.abs(wantPitch - pitchNow) > 1e-4 || Math.abs(wantYaw - yawNow) > 1e-4) {
      pitchNow += (wantPitch - pitchNow) * t * 0.5;
      yawNow += (wantYaw - yawNow) * t * 0.5;
      if (Math.abs(wantYaw - yawNow) < 1e-4) yawNow = wantYaw;
      setOffset(pitchNow, yawNow);
    }
    camera.position.copy(focus).addScaledVector(offset, zoom);
    camera.lookAt(focus);
  }

  return { camera, screenUp, screenRight, snapTo, follow };
}
