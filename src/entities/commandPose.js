import * as THREE from 'three';

// Code-driven "command" gesture for the kid's normal attacks: the arm on the target's side snaps
// up toward it with the palm pushed out, like a conductor sending the spirit. Only the spine and
// that arm are touched, after the mixer has posed the body, so the legs keep running or standing.

const TUNE = {
  riseRate: 1 / 0.06, // weight per s going in (snap)
  fallTime: 0.22, // s to relax after the last attack (also the cross-fade when switching arms)
  hold: 0.42, // s the arm stays up after each attack (> attack interval, so holding fire keeps it up)
  elevation: 0.62, // rad the arm points above horizontal (high, reads from the top-down camera)
  thrustElevation: 0.2, // extra rad on each shot
  thrustTime: 0.14, // s the per-shot push lasts
  spineTwist: 0.45, // share of the aim yaw taken by the chest
  spineLean: 0.12, // rad forward lean of the chest on each shot
  wristBack: 1.05, // rad the hand bends back so the palm faces the target
  maxOut: 1.75, // rad the aim may swing toward the raised arm's own side
  maxIn: 0.15, // rad toward the other side (across the body looks cramped)
  outward: 0.55, // rad the arm always swings out toward its own side, so it never covers the face
  switchAngle: 0.3, // rad off-center before the other arm takes over (hysteresis for targets straight ahead)
};

const SIDES = ['Right', 'Left'];

function findBone(model, name) {
  return model.getObjectByName(`mixamorig${name}`) || model.getObjectByName(`mixamorig:${name}`);
}

export function createCommandPose(model) {
  const spine = findBone(model, 'Spine2');
  const arms = SIDES.map((s) => ({
    upper: findBone(model, `${s}Arm`),
    fore: findBone(model, `${s}ForeArm`),
    hand: findBone(model, `${s}Hand`),
    finger: findBone(model, `${s}HandMiddle1`),
    weight: 0,
  }));
  if (!spine || arms.some((a) => !a.upper || !a.fore || !a.hand || !a.finger)) return null;

  const st = { hold: 0, thrust: 0, yaw: null, side: 0 }; // side: index into arms
  const v1 = new THREE.Vector3();
  const v2 = new THREE.Vector3();
  const dir = new THREE.Vector3();
  const qWorld = new THREE.Quaternion();
  const qParent = new THREE.Quaternion();
  const qDelta = new THREE.Quaternion();
  const qTarget = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);

  /** Rotate `bone` (by `w`) so the direction bone -> child points along world `target`. */
  function aimBone(bone, child, target, w) {
    bone.getWorldPosition(v1);
    child.getWorldPosition(v2);
    v2.sub(v1);
    if (v2.lengthSq() < 1e-10) return;
    qDelta.setFromUnitVectors(v2.normalize(), target);
    bone.getWorldQuaternion(qWorld);
    bone.parent.getWorldQuaternion(qParent);
    qTarget.copy(qParent).invert().multiply(qDelta).multiply(qWorld);
    bone.quaternion.slerp(qTarget, w);
    bone.updateMatrixWorld(true);
  }

  /** +1 if the arm's shoulder is counter-clockwise of facing (positive yaw), -1 if clockwise. */
  function sideSign(arm, facing) {
    arm.upper.getWorldPosition(v1);
    spine.getWorldPosition(v2);
    return Math.sign(Math.cos(facing) * (v1.x - v2.x) - Math.sin(facing) * (v1.z - v2.z)) || 1;
  }

  /** Aim yaw relative to facing for the target (0 = straight ahead). */
  function relYaw(facing) {
    return st.yaw == null ? 0 : Math.atan2(Math.sin(st.yaw - facing), Math.cos(st.yaw - facing));
  }

  function poseArm(arm, sign, facing, rel, push, w) {
    const toOut = Math.max(-TUNE.maxIn, Math.min(TUNE.maxOut, rel * sign)); // > 0 = toward this arm's side
    const yaw = facing + (toOut + TUNE.outward) * sign;
    const elev = TUNE.elevation + TUNE.thrustElevation * push;
    dir.set(Math.sin(yaw) * Math.cos(elev), Math.sin(elev), Math.cos(yaw) * Math.cos(elev)).normalize();
    aimBone(arm.upper, arm.fore, dir, w);
    aimBone(arm.fore, arm.hand, dir, w);
    // Hand bent back so the open palm faces the target ("stop!" / "go!").
    v2.copy(up).addScaledVector(dir, -up.dot(dir)).normalize(); // up, perpendicular to the arm
    v1.copy(dir).multiplyScalar(Math.cos(TUNE.wristBack)).addScaledVector(v2, Math.sin(TUNE.wristBack)).normalize();
    aimBone(arm.hand, arm.finger, v1, w);
  }

  return {
    /** An attack fired. aimDir: world {x,z} toward the target (null = straight ahead). */
    fire(aimDir) {
      st.hold = TUNE.hold;
      st.thrust = TUNE.thrustTime;
      st.yaw = aimDir ? Math.atan2(aimDir.x, aimDir.z) : null;
      st.pickSide = true; // decided in apply(), where the facing and bone positions are known
    },

    /** Call after the mixer / overlays have posed the bones. facing = root yaw; blocked = another upper clip owns the arms. */
    apply(dt, facing, blocked) {
      st.hold = Math.max(0, st.hold - dt);
      st.thrust = Math.max(0, st.thrust - dt);
      if (st.hold === 0 && arms.every((a) => a.weight === 0)) return;

      model.updateMatrixWorld(true);
      const signs = arms.map((a) => sideSign(a, facing));
      const rel = relYaw(facing);

      // Raise the arm on the target's side; near straight ahead keep whichever arm is already up.
      if (st.pickSide) {
        st.pickSide = false;
        const other = 1 - st.side;
        if (rel * signs[other] > TUNE.switchAngle) st.side = other;
        else if (arms.every((a) => a.weight === 0)) st.side = rel * signs[1] > rel * signs[0] ? 1 : 0;
      }

      let total = 0;
      arms.forEach((a, i) => {
        const goal = st.hold > 0 && !blocked && i === st.side ? 1 : 0;
        a.weight = goal > a.weight ? Math.min(1, a.weight + TUNE.riseRate * dt) : Math.max(0, a.weight - dt / TUNE.fallTime);
        total = Math.max(total, a.weight);
      });
      if (total === 0) return;
      const ease = (x) => x * x * (3 - 2 * x); // smoothstep
      const push = st.thrust > 0 ? Math.sin((1 - st.thrust / TUNE.thrustTime) * Math.PI) : 0;

      // Chest: twist toward the aim, lean into each shot.
      const ws = ease(total);
      const aimYaw = facing + rel;
      qDelta.setFromAxisAngle(up, rel * TUNE.spineTwist);
      spine.getWorldQuaternion(qWorld);
      spine.parent.getWorldQuaternion(qParent);
      v1.set(Math.cos(aimYaw), 0, -Math.sin(aimYaw)); // horizontal axis perpendicular to the aim
      qTarget.setFromAxisAngle(v1, TUNE.spineLean * push);
      qDelta.premultiply(qTarget);
      qTarget.copy(qParent).invert().multiply(qDelta).multiply(qWorld);
      spine.quaternion.slerp(qTarget, ws);
      spine.updateMatrixWorld(true);

      arms.forEach((a, i) => {
        if (a.weight > 0) poseArm(a, signs[i], facing, rel, i === st.side ? push : 0, ease(a.weight));
      });
    },
  };
}
