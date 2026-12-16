import * as THREE from 'three';
import { PLAYER } from '../config.js';
import { resolveCircleVsBoxes } from '../world/level.js';
import { instantiate } from './models.js';

// Placeholder kid built from primitives (used only if kid.glb fails to load).
// Silhouette cues from the design: oversized mustard hoodie, big head, red sneakers, white headphones.
function buildPlaceholderKid() {
  const root = new THREE.Group();
  const body = new THREE.Group(); // bobs/leans; root only moves/rotates
  root.add(body);

  const hoodie = new THREE.MeshStandardMaterial({ color: PLAYER.color, roughness: 0.8 });
  const jeans = new THREE.MeshStandardMaterial({ color: 0x8fb1cf, roughness: 0.9 });
  const skin = new THREE.MeshStandardMaterial({ color: 0xf1c9a5, roughness: 0.8 });
  const shoes = new THREE.MeshStandardMaterial({ color: 0xc8372d, roughness: 0.7 });
  const white = new THREE.MeshStandardMaterial({ color: 0xf4f4f4, roughness: 0.5 });

  const legs = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.35, 0.22), jeans);
  legs.position.y = 0.25;
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.26, 0.28, 4, 10), hoodie);
  torso.position.y = 0.62;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 12), skin);
  head.position.y = 1.08;
  const phones = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.035, 6, 16), white);
  phones.position.y = 0.88;
  phones.rotation.x = Math.PI / 2;
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.32, 0.14), hoodie);
  pack.position.set(0, 0.66, -0.26);
  const shoeL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.09, 0.26), shoes);
  shoeL.position.set(-0.1, 0.045, 0.03);
  const shoeR = shoeL.clone();
  shoeR.position.x = 0.1;
  // Nose marker so facing is readable from the iso camera.
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), skin);
  nose.position.set(0, 1.06, 0.23);

  for (const m of [legs, torso, head, phones, pack, shoeL, shoeR, nose]) {
    m.castShadow = true;
    body.add(m);
  }
  return { root, body };
}

/** kid.glb with its rig; root moves/rotates, body holds the animated model. */
function buildModelKid() {
  const anim = instantiate('kid', PLAYER.modelHeight);
  if (!anim) return null;
  const root = new THREE.Group();
  root.add(anim.root);
  anim.play('idle');
  return { root, body: anim.root, anim };
}

export function createPlayer(scene, spawn) {
  const { root, body, anim } = buildModelKid() || buildPlaceholderKid();
  root.position.copy(spawn);
  scene.add(root);

  // Shield bubble (combo skill "shield"), tinted by the instrument that cast it.
  const bubble = new THREE.Mesh(
    new THREE.SphereGeometry(0.85, 20, 14),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.28, depthWrite: false, fog: false }),
  );
  bubble.position.y = 0.65;
  bubble.visible = false;
  root.add(bubble);

  const state = {
    hearts: PLAYER.maxHearts,
    facing: 0, // yaw (rad), 0 = +Z
    moving: false,
    dashTime: 0, // > 0 while dashing
    dashCooldown: 0,
    dashInvuln: 0, // > 0 = dash i-frames
    hitInvuln: 0, // > 0 = post-hit i-frames (kid blinks)
    dashDir: new THREE.Vector3(),
    walkPhase: 0,
    shield: null, // { blocks, time, stunAttacker }
    speedBoost: 0, // extra speed fraction (flute shield)
    speedTime: 0,
    rollTime: 0, // > 0 while the roll clip plays (outlasts the dash movement)
    flinch: 0, // > 0 after a hit: code-driven recoil until a hit clip exists
    pose: 0, // > 0 after an attack/cast: code-driven lean until attack clips exist
    poseKind: null, // 'attack' | 'cast'
  };

  const move = new THREE.Vector3();

  /** True while the kid cannot take damage (dash or post-hit i-frames). */
  const isInvulnerable = () => state.dashInvuln > 0 || state.hitInvuln > 0;

  /**
   * @param {number} dt
   * @param {{x:number,y:number}} axis screen-space input
   * @param {boolean} dashPressed
   * @param {{screenUp:THREE.Vector3, screenRight:THREE.Vector3}} cam
   * @param {Array} colliders
   */
  function update(dt, axis, dashPressed, cam, colliders) {
    state.dashCooldown = Math.max(0, state.dashCooldown - dt);
    state.dashInvuln = Math.max(0, state.dashInvuln - dt);
    state.hitInvuln = Math.max(0, state.hitInvuln - dt);
    state.speedTime = Math.max(0, state.speedTime - dt);
    if (state.shield) {
      state.shield.time -= dt;
      if (state.shield.time <= 0 || state.shield.blocks <= 0) state.shield = null;
    }
    bubble.visible = !!state.shield;

    move.set(0, 0, 0)
      .addScaledVector(cam.screenRight, axis.x)
      .addScaledVector(cam.screenUp, axis.y);
    const hasInput = move.lengthSq() > 0;
    if (hasInput) move.normalize();

    if (dashPressed && state.dashCooldown === 0 && state.dashTime === 0) {
      // Dash toward input, or forward if standing still.
      if (hasInput) state.dashDir.copy(move);
      else state.dashDir.set(Math.sin(state.facing), 0, Math.cos(state.facing));
      state.dashTime = PLAYER.dashDuration;
      state.dashCooldown = PLAYER.dashCooldown;
      state.dashInvuln = PLAYER.dashInvuln;
      state.rollTime = PLAYER.rollAnimTime;
      anim?.play('roll', { once: true, fade: 0.05, restart: true, timeScale: anim.clipDuration('roll') / PLAYER.rollAnimTime });
    }

    if (state.dashTime > 0) {
      const step = Math.min(dt, state.dashTime);
      state.dashTime = state.dashTime - step < 1e-6 ? 0 : state.dashTime - step;
      root.position.addScaledVector(state.dashDir, (PLAYER.dashDistance / PLAYER.dashDuration) * step);
      faceToward(state.dashDir, dt);
    } else if (hasInput) {
      const boost = state.speedTime > 0 ? 1 + state.speedBoost : 1;
      root.position.addScaledVector(move, PLAYER.walkSpeed * boost * dt);
      faceToward(move, dt);
    }
    state.moving = hasInput || state.dashTime > 0;

    resolveCircleVsBoxes(root.position, PLAYER.radius, colliders);
    animate(dt);
  }

  /**
   * Called when something hits the kid. Returns:
   *   null (invulnerable), { blocked:true, stunAttacker } (shield ate it), { hit:true } (lost a heart).
   */
  function takeHit() {
    if (isInvulnerable() || state.hearts <= 0) return null;
    if (state.shield && state.shield.blocks > 0) {
      state.shield.blocks -= 1;
      state.hitInvuln = 0.5; // short grace so a pack can't pop shield + heart in one frame
      return { blocked: true, stunAttacker: state.shield.stunAttacker || 0 };
    }
    state.hearts -= 1;
    state.hitInvuln = PLAYER.hitInvuln;
    state.flinch = 0.25;
    return { hit: true };
  }

  /** Combo skill shield. spec: { duration, blocks, stunAttacker, speedBoost, speedTime }. */
  function addShield(spec, color) {
    const blocks = Math.min(2, (state.shield?.blocks || 0) + spec.blocks); // Lv5 double cast = 2 blocks
    state.shield = { blocks, time: spec.duration, stunAttacker: spec.stunAttacker || 0 };
    bubble.material.color.setHex(color);
    if (spec.speedBoost) {
      state.speedBoost = spec.speedBoost;
      state.speedTime = spec.speedTime;
    }
  }

  /** Body language for attacks: 'attack' (normal beat) or 'cast' (combo skill). */
  function react(kind) {
    state.poseKind = kind;
    state.pose = kind === 'cast' ? 0.4 : 0.18;
  }

  function faceToward(dir, dt) {
    const target = Math.atan2(dir.x, dir.z);
    let diff = target - state.facing;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    state.facing += diff * Math.min(1, PLAYER.turnRate * dt);
    root.rotation.y = state.facing;
  }

  function animate(dt) {
    state.rollTime = Math.max(0, state.rollTime - dt);
    state.flinch = Math.max(0, state.flinch - dt);
    state.pose = Math.max(0, state.pose - dt);
    if (anim) animateModel(dt);
    else animatePlaceholder(dt);
    body.visible = state.hitInvuln === 0 || Math.floor(state.hitInvuln * 20) % 2 === 0;
  }

  // Rigged kid: idle / run / roll clips. Attack and hit have no clips yet, so they are
  // code-driven tilts layered on the body (see docs/animation-handoff.md).
  function animateModel(dt) {
    if (state.rollTime === 0) {
      if (state.moving) {
        const boost = state.speedTime > 0 ? 1 + state.speedBoost : 1;
        anim.play('run', { fade: 0.12, timeScale: boost });
      } else anim.play('idle', { fade: 0.2 });
    }
    anim.mixer.update(dt);

    let lean = 0;
    let lift = 0;
    if (state.flinch > 0) lean = -0.35 * (state.flinch / 0.25); // recoil backward
    else if (state.pose > 0) {
      const max = state.poseKind === 'cast' ? 0.4 : 0.18;
      const t = 1 - state.pose / max; // 0 -> 1
      const k = Math.sin(t * Math.PI);
      if (state.poseKind === 'cast') { lean = -0.18 * k; lift = 0.12 * k; } // arch back, rise
      else lean = 0.2 * k; // quick forward jab
    }
    body.rotation.x += (lean - body.rotation.x) * Math.min(1, dt * 30);
    body.position.y += (lift - body.position.y) * Math.min(1, dt * 30);
  }

  // Code-driven animation (design fallback if the Tripo rig fails): bob while walking, lean in dash.
  function animatePlaceholder(dt) {
    if (state.dashTime > 0) {
      body.rotation.x = 0.45;
      body.position.y = 0.05;
    } else if (state.moving) {
      state.walkPhase += dt * 12;
      body.position.y = Math.abs(Math.sin(state.walkPhase)) * 0.06;
      body.rotation.x = 0.08;
      body.rotation.z = Math.sin(state.walkPhase) * 0.05;
      body.scale.y = 1;
    } else {
      state.walkPhase += dt * 2.2; // idle breathing
      body.position.y = 0;
      body.rotation.x *= 0.8;
      body.rotation.z *= 0.8;
      body.scale.y = 1 + Math.sin(state.walkPhase) * 0.015;
    }
  }

  return { object: root, state, position: root.position, update, takeHit, addShield, isInvulnerable, react };
}
