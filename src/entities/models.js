import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';

// Tripo GLB models (public/models, sources in "Model 3d/"). Every file has a Mixamo rig.
// Tripo names clips after their prompt, so clips are matched by name prefix (see Model 3d/README.md).
// If a file fails to load, instantiate() returns null and the caller keeps its placeholder mesh.

export const MODEL_CLIPS = {
  kid: {
    idle: 'idle',
    run: 'run',
    roll: 'The character does a quick forward dodge roll',
  },
  guitar: { power: 'Power attack: the character leans back' },
  drum: { power: 'Power attack: the drum character' },
  flute: { power: 'Power attack: the character sways' },
  muffler: {
    strikeL: 'Heavy brute swings its left arm',
    strikeR: 'Heavy brute swings its right arm',
    slam: 'Heavy brute raises both arms',
  },
  stalker: {
    run: 'Creepy small monster runs',
    bite: 'Creepy monster stops, opens its huge round mouth',
    spawn: 'Monster emerges from the ground',
  },
};

const loaded = {}; // name -> { scene, clips: { key: AnimationClip } }

/**
 * Tripo exports Mixamo clips in mixed units: Hips gets a 0.01 scale key and every other bone
 * gets translation keys in cm. three.js plays that literally and the mesh collapses.
 * Keep rotations only, plus a Hips height track (x/z locked to the bind pose = stays in place,
 * y clamped so a stray key can't launch the model).
 */
function sanitizeClip(clip, scene) {
  const hips = scene.getObjectByName('mixamorigHips') || scene.getObjectByName('mixamorig:Hips');
  const bind = hips ? hips.position : new THREE.Vector3();
  clip.tracks = clip.tracks.filter((t) => {
    if (t.name.endsWith('.quaternion')) return true;
    if (!t.name.endsWith('.position') || !hips || !t.name.startsWith(hips.name + '.')) return false;
    const v = t.values;
    for (let i = 0; i < v.length; i += 3) {
      v[i] = bind.x;
      v[i + 1] = Math.min(bind.y + 0.4, Math.max(bind.y - 0.45, v[i + 1]));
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
          if (clip) clips[key] = sanitizeClip(clip, gltf.scene);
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
  for (const [key, clip] of Object.entries(src.clips)) actions[key] = mixer.clipAction(clip);

  const anim = {
    root,
    model,
    mixer,
    materials,
    current: null,
    has: (key) => !!actions[key],
    clipDuration: (key) => actions[key]?.getClip().duration ?? 0,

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
