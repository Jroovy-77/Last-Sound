import * as THREE from 'three';
import { SPIRIT, INSTRUMENTS, INSTRUMENT_INFO } from '../config.js';
import { instantiate } from './models.js';

// Instrument spirits: the kid's weapons float beside him instead of being held.
// The current instrument hovers at his right shoulder; the other owned ones trail small behind.
// Normal attack = code-driven lunge toward the target. Combo cast = the GLB power-attack clip.
// Visual only: no gameplay state lives here.

let glowTexture = null;
function getGlowTexture() {
  if (glowTexture) return glowTexture;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,0.9)');
  grad.addColorStop(0.4, 'rgba(255,255,255,0.35)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  glowTexture = new THREE.CanvasTexture(c);
  return glowTexture;
}

function buildSpirit(inst) {
  const color = INSTRUMENT_INFO[inst].color;
  const group = new THREE.Group();
  const anim = instantiate(inst, SPIRIT.height);
  if (anim) group.add(anim.root);
  else {
    // Placeholder orb if the GLB is missing.
    const orb = new THREE.Mesh(
      new THREE.SphereGeometry(SPIRIT.height * 0.3, 14, 10),
      new THREE.MeshStandardMaterial({ color, roughness: 0.5 }),
    );
    orb.position.y = SPIRIT.height * 0.5;
    orb.castShadow = true;
    group.add(orb);
  }
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: getGlowTexture(),
    color,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
  }));
  glow.scale.setScalar(SPIRIT.height * 1.6);
  glow.position.y = SPIRIT.height * 0.45;
  group.add(glow);
  group.visible = false;
  return {
    inst, group, anim, glow,
    phase: Math.random() * Math.PI * 2,
    yaw: 0,
    size: SPIRIT.sideHeight / SPIRIT.height,
    lunge: 0, // s left in the lunge
    lungeDir: { x: 0, z: 1 },
    casting: 0, // s left in the power clip
    placed: false,
  };
}

export function createSpirits(scene, player, combat, events) {
  const spirits = Object.fromEntries(INSTRUMENTS.map((i) => [i, buildSpirit(i)]));
  for (const s of Object.values(spirits)) scene.add(s.group);

  const target = new THREE.Vector3();

  function aimYaw(dir) {
    return dir ? Math.atan2(dir.x, dir.z) : player.state.facing;
  }

  events.on('attack', ({ instrument, dir }) => {
    const s = spirits[instrument];
    s.lunge = SPIRIT.attackTime;
    s.lungeDir = dir || { x: Math.sin(player.state.facing), z: Math.cos(player.state.facing) };
    player.react('attack');
  });

  events.on('cast', ({ instrument, dir }) => {
    const s = spirits[instrument];
    s.lungeDir = dir || { x: Math.sin(player.state.facing), z: Math.cos(player.state.facing) };
    if (s.anim?.play('power', { once: true, restart: true, fade: 0.08, timeScale: SPIRIT.powerTimeScale })) {
      s.casting = s.anim.clipDuration('power') / SPIRIT.powerTimeScale;
    } else s.casting = 0.6;
    player.react('cast');
  });

  function update(dt) {
    const { owned, current } = combat.instruments;
    const others = owned.filter((i) => i !== current);
    const kid = player.position;
    const facing = player.state.facing;
    const sin = Math.sin(facing);
    const cos = Math.cos(facing);
    const follow = 1 - Math.exp(-SPIRIT.followLerp * dt);

    for (const s of Object.values(spirits)) {
      const isCurrent = s.inst === current;
      const trailIdx = others.indexOf(s.inst);
      s.group.visible = owned.includes(s.inst);
      if (!s.group.visible) { s.placed = false; continue; }

      const off = isCurrent ? SPIRIT.offset : SPIRIT.trailOffsets[trailIdx] || SPIRIT.trailOffsets[0];
      // Local (right, up, forward) -> world. Kid faces +Z at yaw 0, so his right is -X.
      target.set(
        kid.x - off[0] * cos + off[2] * sin,
        kid.y + off[1],
        kid.z + off[0] * sin + off[2] * cos,
      );

      s.phase += dt * SPIRIT.bobSpeed;
      target.y += Math.sin(s.phase) * SPIRIT.bobHeight * (isCurrent ? 1 : 0.6);

      if (s.lunge > 0) {
        s.lunge = Math.max(0, s.lunge - dt);
        const k = Math.sin((1 - s.lunge / SPIRIT.attackTime) * Math.PI); // out and back
        target.x += s.lungeDir.x * SPIRIT.attackLunge * k;
        target.z += s.lungeDir.z * SPIRIT.attackLunge * k;
      }

      if (!s.placed) { s.group.position.copy(target); s.placed = true; }
      else s.group.position.lerp(target, s.lunge > 0 ? Math.min(1, follow * 2.5) : follow);

      // Face the attack while attacking, otherwise the kid's facing.
      const busy = s.lunge > 0 || s.casting > 0;
      const wantYaw = busy && isCurrent ? aimYaw(s.lungeDir) : facing;
      let d = wantYaw - s.yaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      s.yaw += d * Math.min(1, dt * 12);
      s.group.rotation.y = s.yaw;
      // Idle sway (spirits have no idle clip yet).
      s.group.rotation.z = Math.sin(s.phase * 0.7) * 0.08;

      const wantSize = isCurrent ? 1 : SPIRIT.sideHeight / SPIRIT.height;
      s.size += (wantSize - s.size) * Math.min(1, dt * 8);
      s.group.scale.setScalar(s.size);

      if (s.casting > 0) {
        s.casting = Math.max(0, s.casting - dt);
        if (s.casting === 0) s.anim?.fadeOut(0.25);
      }
      s.glow.material.opacity = 0.45 + (s.lunge > 0 || s.casting > 0 ? 0.4 : 0) + Math.sin(s.phase * 1.7) * 0.08;
      s.anim?.mixer.update(dt);
    }
  }

  return { spirits, update };
}
