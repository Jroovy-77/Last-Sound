import { BOSS } from '../config.js';

// Boss intro (spec goal 2): camera pans from the kid to the boss on the stage, the boss crouches,
// jumps in an arc down onto the arena, lands (smoke + shake + name, via onLand), camera pans back.
// introPose is a pure timeline (tests/bossIntro.test.js); createBossIntro drives it and the skip key.

const STEPS = ['panTo', 'crouch', 'jump', 'hold', 'panBack'];
const smooth = (u) => u * u * (3 - 2 * u);
const soft = (u) => u * u * u * (u * (u * 6 - 15) + 10); // smootherstep for the camera moves (no jolt)

/**
 * Pose at time t. cam: 0 = fight framing, 1 = aimed at the boss. squash: body height scale.
 * @returns {{ step: string, boss: {x:number,y:number,z:number}, squash: number, cam: number }}
 */
export function introPose(t, { stage, land, cfg = BOSS.intro }) {
  let start = 0;
  for (const step of STEPS) {
    const len = cfg[step];
    if (t < start + len) return at(step, Math.max(0, (t - start) / len), stage, land, cfg);
    start += len;
  }
  return { step: 'done', boss: { x: land.x, y: 0, z: land.z }, squash: 1, cam: 0 };
}

function at(step, u, stage, land, cfg) {
  const onStage = { x: stage.x, y: stage.y, z: stage.z };
  const onFloor = { x: land.x, y: 0, z: land.z };
  if (step === 'panTo') return { step, boss: onStage, squash: 1, cam: soft(u) };
  if (step === 'crouch') return { step, boss: onStage, squash: 1 - 0.28 * smooth(Math.min(1, u * 1.4)), cam: 1 };
  if (step === 'jump') {
    // parabola from the deck to the floor; mid-flight is jumpPeak m over the deck
    const h = cfg.jumpPeak + stage.y / 2;
    return {
      step,
      boss: {
        x: stage.x + (land.x - stage.x) * u,
        y: stage.y * (1 - u) + 4 * h * u * (1 - u),
        z: stage.z + (land.z - stage.z) * u,
      },
      squash: 1 + 0.12 * Math.sin(Math.PI * u), // stretched in the air
      cam: 1,
    };
  }
  if (step === 'hold') {
    const k = Math.min(1, (u * cfg.hold) / 0.35); // landing squash springs back in 0.35 s
    return { step, boss: onFloor, squash: 1 - 0.3 * (1 - k) * (1 - k), cam: 1 };
  }
  return { step, boss: onFloor, squash: 1, cam: 1 - soft(u) }; // panBack
}

/** Runs the intro: update(dt, input) -> true once finished (Space skips). onLand fires exactly once. */
export function createBossIntro({ stage, land, onLand, cfg = BOSS.intro }) {
  const landAt = cfg.panTo + cfg.crouch + cfg.jump;
  const total = landAt + cfg.hold + cfg.panBack;
  let t = 0;
  let landed = false;
  let pose = introPose(0, { stage, land, cfg });

  function land_() {
    if (landed) return;
    landed = true;
    onLand?.();
  }

  function skip() {
    t = total;
    land_();
    pose = introPose(t, { stage, land, cfg });
  }

  return {
    update(dt, input) {
      if (t >= total) return true;
      if (input?.wasPressed('Space')) { skip(); return true; }
      t += dt;
      if (t >= landAt) land_();
      pose = introPose(t, { stage, land, cfg });
      return t >= total;
    },
    get pose() { return pose; },
    skip,
  };
}
