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

  // Offset from the follow target to the camera (pitch can be lowered by a cinematic shot).
  const offset = new THREE.Vector3();
  let pitchNow = pitch;
  const setOffset = (p) => offset.set(Math.sin(yaw) * Math.cos(p), Math.sin(p), Math.cos(yaw) * Math.cos(p)).multiplyScalar(CAMERA.distance);
  setOffset(pitch);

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

  // lerp: follow rate (cinematics pass their own, e.g. a slow pan); tiltDeg: pitch for a shot
  function follow(target, dt, wantZoom = 1, lerp = CAMERA.followLerp, tiltDeg = null) {
    const t = 1 - Math.exp(-lerp * dt);
    focus.lerp(target, t);
    zoom += (wantZoom - zoom) * t * 0.5;
    const wantPitch = tiltDeg == null ? pitch : tiltDeg * DEG;
    if (Math.abs(wantPitch - pitchNow) > 1e-4) setOffset(pitchNow += (wantPitch - pitchNow) * t * 0.5);
    camera.position.copy(focus).addScaledVector(offset, zoom);
    camera.lookAt(focus);
  }

  return { camera, screenUp, screenRight, snapTo, follow };
}
