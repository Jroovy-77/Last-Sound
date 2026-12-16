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

  // Offset from the follow target to the camera.
  const offset = new THREE.Vector3(
    Math.sin(yaw) * Math.cos(pitch),
    Math.sin(pitch),
    Math.cos(yaw) * Math.cos(pitch),
  ).multiplyScalar(CAMERA.distance);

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

  // lerp: follow rate (cinematics pass their own, e.g. a slow pan)
  function follow(target, dt, wantZoom = 1, lerp = CAMERA.followLerp) {
    const t = 1 - Math.exp(-lerp * dt);
    focus.lerp(target, t);
    zoom += (wantZoom - zoom) * t * 0.5;
    camera.position.copy(focus).addScaledVector(offset, zoom);
    camera.lookAt(focus);
  }

  return { camera, screenUp, screenRight, snapTo, follow };
}
