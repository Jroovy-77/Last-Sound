import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';

// Tripo GLB models (public/models, sources in "Model 3d/"). Every file has a Mixamo rig.
// Tripo names clips after their prompt, so clips are matched by name prefix (see docs/animation-handoff.md).
// If a file fails to load, instantiate() returns null and the caller keeps its placeholder mesh.

export const MODEL_CLIPS = {
  kid: {
    idle: 'idle',
    run: 'run',
    roll: 'The character does a quick forward dodge roll',
    // Upper-body overlays (see UPPER_BODY_CLIPS): played on top of idle/run with playUpper().
    attack_guitar: 'Attack guitar:',
    attack_drum: 'Attack drum:',
    attack_flute: 'Attack flute:',
    skill_wave: 'Skill wave:',
    skill_shield: 'Skill shield:',
    skill_echo: 'Skill echo:',
    skill_finale: 'Skill finale:',
    upper_hit: 'Hit:',
    upper_switch: 'Switch:',
    // Full-body one-shots / loops.
    fall: 'Fall:',
    victory: 'Victory:',
    walk: 'Walk:',
  },
  guitar: { power: 'Power attack: the character leans back', ...SPIRIT_CLIPS() },
  drum: { power: 'Power attack: the drum character', ...SPIRIT_CLIPS() },
  flute: { power: 'Power attack: the character sways', ...SPIRIT_CLIPS() },
  muffler: {
    strikeL: 'Heavy brute swings its left arm',
    strikeR: 'Heavy brute swings its right arm',
    slam: 'Heavy brute raises both arms',
    walk: 'Heavy brute walks forward in place slowly',
    stunned: 'Heavy brute stunned',
    die: 'Heavy brute dies',
  },
  stalker: {
    run: 'Creepy small monster runs',
    bite: 'Creepy monster stops, opens its huge round mouth',
    spawn: 'Monster emerges from the ground',
    stunned: 'Stalker stunned:',
    // 'Stalker death:' is in the file but Tripo lifts the body up instead of collapsing; the game shrinks it instead.
  },
  // Sludge (file slime.glb): no death / stun clips, done in code (squash, wobble).
  slime: {
    walk: 'Slime blob moves forward in place',
    spit: 'Slime blob shrinks and squashes down',
  },
  rammer: {
    walk: 'Rammer walks',
    charge: 'Rammer charge',
  },
  // Leaker (chemical drum) and Woofer (stage speaker) have no rig: every move is code (animation-handoff.md §6).
  leaker: {},
  woofer: {},
  boss: {
    idle: 'Boss idle:',
    slam: 'Boss arm slam:',
    swallow: 'Boss swallow:',
    hurt: 'Boss hurt:',
    burst: 'Boss burst:',
    point: 'Boss point:',
    summon: 'Boss summon:',
  },
};

// Every instrument spirit file has the same four clips (animation-handoff.md §2).
function SPIRIT_CLIPS() {
  return { idle: 'Idle float:', attack: 'Attack:', switchIn: 'Switch in:', happy: 'Happy:' };
}

const loaded = {}; // name -> { scene, clips: { key: AnimationClip } }

// Clips that only drive the spine, arms and head, so the kid can attack while running.
const UPPER_BODY_CLIPS = /^(attack|skill|upper)_/;
const LOWER_BODY_BONE = /Hips|Leg|Foot|Toe/;

// Models with no legs (spirit tail / blob): the humanoid rig still has leg bones inside the tail.
// Their leg rotations and hip bob are damped to this fraction so the tail only sways a little.
const LEGLESS = { guitar: 0.15, drum: 0.15, flute: 0.15, slime: 0.15 };
const LEG_BONE = /UpLeg|Leg|Foot|Toe/;

/**
 * Tripo exports Mixamo clips in mixed units: Hips gets a 0.01 scale key and every other bone
 * gets translation keys in cm. three.js plays that literally and the mesh collapses.
 * Keep rotations only, plus a Hips height track (x/z locked to the bind pose = stays in place,
 * y clamped so a stray key can't launch the model).
 * legKeep < 1 damps leg bones toward the bind pose (legless models).
 */
function sanitizeClip(clip, scene, legKeep = 1) {
  const hips = scene.getObjectByName('mixamorigHips') || scene.getObjectByName('mixamorig:Hips');
  const bind = hips ? hips.position : new THREE.Vector3();
  const q = new THREE.Quaternion();
  clip.tracks = clip.tracks.filter((t) => {
    if (t.name.endsWith('.quaternion')) {
      const bone = legKeep < 1 && LEG_BONE.test(t.name) && scene.getObjectByName(t.name.slice(0, -11));
      if (bone) {
        const v = t.values;
        for (let i = 0; i < v.length; i += 4) {
          q.fromArray(v, i);
          q.copy(bone.quaternion.clone().slerp(q, legKeep)).toArray(v, i);
        }
      }
      return true;
    }
    if (!t.name.endsWith('.position') || !hips || !t.name.startsWith(hips.name + '.')) return false;
    const v = t.values;
    for (let i = 0; i < v.length; i += 3) {
      v[i] = bind.x;
      const y = Math.min(bind.y + 0.4, Math.max(bind.y - 0.45, v[i + 1]));
      v[i + 1] = bind.y + (y - bind.y) * legKeep;
      v[i + 2] = bind.z;
    }
    return true;
  });
  return clip;
}

/** Load every model once. Never rejects: a failed file is just left out. */
export async function loadModels(base = import.meta.env.BASE_URL + 'models/') {
  const loader = new GLTFLoader();
  await Promise.all(
    Object.keys(MODEL_CLIPS).map(async (name) => {
      try {
        const gltf = await loader.loadAsync(`${base}${name}.glb`);
        const clips = {};
        for (const [key, prefix] of Object.entries(MODEL_CLIPS[name])) {
          const clip = gltf.animations.find((c) => c.name.startsWith(prefix));
          if (clip) clips[key] = sanitizeClip(clip, gltf.scene, LEGLESS[name] ?? 1);
          else console.warn(`[models] ${name}: no clip starting with "${prefix}"`);
        }
        gltf.scene.traverse((o) => {
          if (o.isMesh) {
            o.castShadow = true;
            o.frustumCulled = false; // skinned bounds don't follow the animation
          }
        });
        loaded[name] = { scene: gltf.scene, clips };
      } catch (err) {
        console.warn(`[models] ${name}.glb failed, using placeholder`, err);
      }
    }),
  );
  return loaded;
}

export const hasModel = (name) => !!loaded[name];

/**
 * A fresh animated copy of a model, scaled so it stands `height` m tall, feet at y = 0, facing +Z.
 * Returns null if the model is not loaded.
 */
export function instantiate(name, height, { cloneMaterials = false } = {}) {
  const src = loaded[name];
  if (!src) return null;
  const model = cloneSkinned(src.scene);
  const materials = [];
  model.traverse((o) => {
    if (!o.isMesh) return;
    if (cloneMaterials) o.material = o.material.clone(); // per-instance hit flash
    materials.push(o.material);
  });

  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model, true);
  const h = box.max.y - box.min.y || 1;
  const s = height / h;
  model.scale.multiplyScalar(s);
  model.position.y = -box.min.y * s;

  const root = new THREE.Group();
  root.add(model);

  const mixer = new THREE.AnimationMixer(model);
  const actions = {};
  const upper = {}; // key -> { duration, channels: [{ bone, interp }] }
  for (const [key, clip] of Object.entries(src.clips)) {
    if (!UPPER_BODY_CLIPS.test(key)) {
      actions[key] = mixer.clipAction(clip);
      continue;
    }
    const channels = [];
    for (const track of clip.tracks) {
      if (!track.name.endsWith('.quaternion')) continue;
      const boneName = track.name.slice(0, -'.quaternion'.length);
      if (LOWER_BODY_BONE.test(boneName)) continue;
      const bone = model.getObjectByName(boneName);
      if (bone) channels.push({ bone, interp: track.createInterpolant() });
    }
    upper[key] = { duration: clip.duration, channels };
  }
  const overlay = { key: null, time: 0, length: 0 }; // length = seconds it plays in game
  const q = new THREE.Quaternion();
  const UPPER_FADE = 0.06;

  const anim = {
    root,
    model,
    mixer,
    materials,
    current: null,
    has: (key) => !!actions[key] || !!upper[key],
    clipDuration: (key) => actions[key]?.getClip().duration ?? upper[key]?.duration ?? 0,

    /** Play an upper-body clip over whatever the mixer is doing, squeezed into `length` seconds. */
    playUpper(key, length) {
      if (!upper[key]) return false;
      overlay.key = key;
      overlay.time = 0;
      overlay.length = Math.max(0.05, length);
      return true;
    },
    upperBusy: () => !!overlay.key,

    /** mixer.update plus the upper-body overlay (slerped onto the bones the mixer just posed). */
    update(dt) {
      mixer.update(dt);
      if (!overlay.key) return;
      overlay.time += dt;
      const { duration, channels } = upper[overlay.key];
      const u = Math.min(1, overlay.time / overlay.length);
      const w = Math.min(1, overlay.time / UPPER_FADE, (overlay.length - overlay.time) / UPPER_FADE + 0.0001);
      const t = u * duration;
      for (const { bone, interp } of channels) {
        const v = interp.evaluate(t);
        q.set(v[0], v[1], v[2], v[3]);
        bone.quaternion.slerp(q, Math.max(0, w));
      }
      if (u >= 1) overlay.key = null;
    },

    /**
     * Cross-fade to a clip. opts: { once, fade, timeScale, restart }.
     * once = play one time and hold the last frame (caller decides what comes next).
     */
    play(key, { once = false, fade = 0.15, timeScale = 1, restart = false } = {}) {
      const next = actions[key];
      if (!next) return false;
      const prev = anim.current && actions[anim.current];
      next.timeScale = timeScale;
      if (prev === next && !restart) return true;
      next.reset();
      next.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity);
      next.clampWhenFinished = once;
      next.enabled = true;
      next.setEffectiveWeight(1);
      next.play();
      if (prev && prev !== next) prev.crossFadeTo(next, fade, false);
      anim.current = key;
      return true;
    },

    /** Fade the current clip out to the bind pose. */
    fadeOut(duration = 0.25) {
      const a = anim.current && actions[anim.current];
      if (a) a.fadeOut(duration);
      anim.current = null;
    },

    /** Seconds left in a once clip (0 when finished or looping). */
    remaining() {
      const a = anim.current && actions[anim.current];
      if (!a || a.loop !== THREE.LoopOnce) return 0;
      return Math.max(0, (a.getClip().duration - a.time) / Math.max(1e-3, a.timeScale));
    },
  };
  return anim;
}
