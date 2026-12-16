// Every tunable value lives here, so balance changes are one-file [MANUAL] commits.

export const PLAYER = {
  walkSpeed: 4, // m/s, 8 directions, kid always faces move direction
  radius: 0.35, // collision radius (m)
  turnRate: 18, // how fast the kid turns to face movement (rad/s-ish lerp factor)
  dashDistance: 3, // Shift dash (m)
  dashDuration: 0.18, // seconds the dash movement takes
  dashInvuln: 0.3, // seconds of no damage from dash start
  dashCooldown: 2,
  maxHearts: 5,
  hitInvuln: 1, // seconds of no damage after losing a heart
  color: 0xe8b34a, // mustard hoodie: the kid is the only colored thing
  modelHeight: 1.3, // m, kid.glb is scaled to this
  rollAnimTime: 0.45, // s the roll clip is squeezed into (dash movement itself is dashDuration)
  calmSpeedMul: 0.5, // practice room (untimed zones): timid walk at this fraction of walkSpeed
  walkCycle: 1.0, // s per loop of the Walk clip
  fallTime: 1.2, // s the Fall clip plays when the last heart is lost
  downHold: 0.6, // s the kid stays lying down after the fall before control returns
  victoryTime: 2.0, // s the Victory clip plays
};

// Instrument spirits float beside the kid (the "weapon"). Offsets are in the kid's local space.
export const SPIRIT = {
  height: 0.6, // m, current instrument
  sideHeight: 0.34, // m, the other owned instruments trailing behind
  offset: [0.7, 0.7, -0.1], // x = kid's right, y = up, z = forward
  trailOffsets: [[-0.5, 0.95, -0.5], [0.15, 1.15, -0.7]],
  followLerp: 10, // higher = snappier follow
  bobHeight: 0.08,
  bobSpeed: 2.4, // rad/s
  attackLunge: 0.6, // m toward the attack direction on a normal attack
  attackTime: 0.22, // s the lunge takes (out and back)
  powerTimeScale: 2, // power-attack clip (3 s) is played this much faster on a combo cast
  idleCycle: 2.0, // s per loop of the Idle float clip
  attackClipTime: 0.3, // s the Attack clip is squeezed into
  switchInTime: 0.35, // s the Switch in clip is squeezed into
  happyTime: 1.5, // s the Happy clip is squeezed into
};

export const CAMERA = {
  // isometric-ish: fixed 45° yaw, looking down from high up, never rotates
  distance: 14,
  pitchDeg: 48, // elevation angle above the ground (higher = buildings hide less street)
  yawDeg: 45,
  fov: 35,
  followLerp: 8, // higher = snappier follow
  far: 60, // m; keep > camera distance + the largest stage fogFar (42)
};

export const WORLD = {
  background: 0x8a8a8c,
  fogNear: 12,
  fogFar: 38,
  grayBuilding: 0x7d7d80,
  grayGround: 0x6e6e70,
  stageSize: 120, // open map, 120 x 120 m
  // Real stage maps (src/world/maps): world shader + render chunking
  saturation: 0.12, // 0 = pure gray, 1 = full color (the color-return effect raises it)
  chunkSize: 30, // m; static geometry is merged per chunk (1 draw call each)
  // Occlusion fade: buildings between the camera and the kid (or the ring around the kid)
  // fade to a dithered ghost, whole building at once.
  fadeMinY: 0.6, // never fade below this height: the base stays as a readable footprint
  fadeMax: 0.8, // fraction of pixels removed when fully faded (0.8 = 20% ghost left)
  fadeSpeed: 5, // 1/s, fade in/out rate (~0.2 s)
  fadeRing: 5, // m, radius of the ring of sample points around the kid
  fadeRange: 30, // m, only buildings this close to the kid are tested
};

export const SIM = {
  fixedDt: 1 / 60,
  maxFrameDt: 0.25,
};

// ---------------------------------------------------------------------------
// Combat: arrows are beats. One arrow = that chord's normal attack.
// 3 arrows in a row (each <= COMBO_WINDOW s apart) = a combo skill (unlocked by level-up cards).
// Shapes: 'line' | 'cone' | 'ring' | 'projectile' | 'ringAt' (rings on N targets) | 'shield'.
// Effects: stun (s), knockback (m), slow (0-1) + slowTime (s), pierce, piercesDome, homing, maxHits.
// Target modes: 'nearest' | 'farthest' | 'densest' | 'self'. Distances in m, angles in degrees.
// ---------------------------------------------------------------------------

export const INSTRUMENTS = ['guitar', 'drum', 'flute'];

export const INSTRUMENT_INFO = {
  guitar: { name: 'กีตาร์', color: 0xff9a3c },
  drum: { name: 'กลอง', color: 0xe0413a },
  flute: { name: 'ขลุ่ย', color: 0x5cc8ff },
};

/** Arrow key → chord. Same on every instrument. */
export const CHORD_KEYS = { ArrowUp: 'C', ArrowRight: 'G', ArrowDown: 'Am', ArrowLeft: 'F' };
export const CHORDS = ['C', 'G', 'Am', 'F'];

/** All arrows share one attack timer: hold = repeat every interval, mashing faster does nothing. */
export const ATTACK_INTERVAL = 0.4;

export const NORMAL_ATTACKS = {
  C: {
    role: 'ตีเป้าเดียว แรงสุด',
    target: 'nearest',
    guitar: { shape: 'line', range: 5, width: 0.9, damage: 1, maxHits: 1 },
    drum: { shape: 'line', range: 3, width: 1.4, damage: 1.3, maxHits: 1, stun: 0.5 },
    flute: { shape: 'line', range: 12, width: 0.7, damage: 0.9, pierce: true, piercesDome: true },
  },
  G: {
    role: 'โดนหลายตัวด้านหน้า',
    target: 'densest',
    guitar: { shape: 'cone', range: 4, angle: 90, damage: 0.6 },
    drum: { shape: 'cone', range: 3, angle: 180, damage: 0.7, stun: 0.5 },
    flute: { shape: 'line', range: 8, width: 0.5, damage: 0.5, count: 3, spread: 30, pierce: true },
  },
  Am: {
    role: 'ป้องกันตัว ผลัก/หน่วง',
    target: 'self',
    guitar: { shape: 'ring', radius: 2, damage: 0.5, knockback: 3 },
    drum: { shape: 'ring', radius: 3.5, damage: 0.6, knockback: 4, stun: 1 },
    flute: { shape: 'ring', radius: 3, damage: 0.3, knockback: 2, slow: 0.5, slowTime: 2 },
  },
  F: {
    role: 'ตีไกล',
    target: 'farthest',
    guitar: { shape: 'projectile', range: 10, damage: 0.8, speed: 14, radius: 0.35 },
    drum: { shape: 'line', range: 7, width: 1.2, damage: 0.8, maxHits: 1, stun: 1 },
    flute: { shape: 'projectile', range: 15, damage: 0.8, speed: 12, radius: 0.35, homing: true, piercesDome: true },
  },
};

/** Max seconds between beats for them to count as one combo. */
export const COMBO_WINDOW = 1.5;
/** Band bonus: the 3 beats of a combo played on 3 different instruments. */
export const BAND_BONUS = 1.5;

/**
 * Combo skills. The instrument held on the 3rd beat decides the version.
 * The 3rd beat fires the skill instead of a normal attack (if unlocked and off cooldown).
 */
export const COMBOS = {
  wave: {
    name: 'คลื่นผลัก',
    keys: ['C', 'G', 'C'],
    cooldown: 4,
    target: 'nearest',
    guitar: { shape: 'cone', range: 6, angle: 120, damage: 2, knockback: 5 },
    drum: { shape: 'ring', radius: 5, damage: 1.8, knockback: 6, stun: 2 },
    flute: { shape: 'line', range: 14, width: 3, damage: 1.5, knockback: 8, pierce: true },
  },
  shield: {
    name: 'โล่เพลงกล่อม',
    keys: ['Am', 'F', 'Am'],
    cooldown: 8,
    target: 'self',
    guitar: { shape: 'shield', duration: 6, blocks: 1 },
    drum: { shape: 'shield', duration: 6, blocks: 1, stunAttacker: 2 },
    flute: { shape: 'shield', duration: 6, blocks: 1, speedBoost: 0.5, speedTime: 3 },
  },
  echo: {
    name: 'เสียงสะท้อน',
    keys: ['C', 'Am', 'F'],
    cooldown: 6,
    target: 'nearest',
    guitar: { shape: 'projectile', count: 5, spread: 100, range: 12, damage: 1.5, speed: 13, radius: 0.3, homing: true },
    drum: { shape: 'ringAt', count: 3, range: 9, radius: 2, damage: 2, stun: 1 },
    flute: {
      shape: 'projectile', count: 8, spread: 360, range: 15, damage: 1, speed: 11, radius: 0.3,
      homing: true, pierce: true, slow: 0.5, slowTime: 1.5,
    },
  },
  finale: {
    name: 'ท่าไม้ตาย',
    keys: ['F', 'G', 'C'],
    cooldown: 15,
    target: 'densest',
    guitar: { shape: 'cone', range: 7, angle: 150, damage: 4 },
    drum: { shape: 'ring', radius: 6, damage: 3.5, stun: 3 },
    flute: { shape: 'line', range: 20, width: 2.5, damage: 4, pierce: true, piercesDome: true },
  },
};
export const COMBO_ORDER = ['wave', 'shield', 'echo', 'finale'];

export const SKILL_LEVELS = {
  max: 5,
  damageMult: 1.3, // Lv2+
  cooldownMult: 0.75, // Lv3+
  sizeMult: 1.3, // Lv4+ (range, radius, width)
  doubleCastDelay: 0.25, // Lv5: cast twice (combo skill levels come from level-up cards)
};

export const TARGETING = {
  clusterRadius: 2.5, // 'densest' counts neighbours within this radius
  densestSearchRange: 10,
};

// Prototype enemies (Phase 5 adds spawn table, telegraphs, Muffler dome).
export const ENEMIES = {
  // modelHeight: GLB height (m) when the Tripo model is used (scale applies to the placeholder only).
  // spawnTime: s the enemy crawls out of the ground (no moving, no damage) before it chases.
  stalker: { hp: 2, speed: 3.2, radius: 0.35, scale: 0.6, color: 0x3a3a3e, song: 1, modelHeight: 0.5, spawnTime: 0.9 },
  muffler: { hp: 12, speed: 1.4, radius: 0.9, scale: 2, color: 0x6b5f78, song: 5, domeRadius: 3, modelHeight: 2.6 },
  dummy: { hp: 3, speed: 1.5, radius: 0.4, scale: 1, color: 0x9b8f7a, song: 1 },
};

export const PROTO_SPAWNER = {
  // Temporary trickle until Phase 5's spawn table.
  keepAlive: 14,
  minDist: 14,
  maxDist: 18,
  despawnDist: 30,
  maxOnScreen: 60,
};
