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
  guitar: { name: 'Guitar', color: 0xff9a3c },
  drum: { name: 'Drum', color: 0xe0413a },
  flute: { name: 'Flute', color: 0x5cc8ff },
};

/** Arrow key → chord. Same on every instrument. */
export const CHORD_KEYS = { ArrowUp: 'C', ArrowRight: 'G', ArrowDown: 'Am', ArrowLeft: 'F' };
export const CHORDS = ['C', 'G', 'Am', 'F'];

/** All arrows share one attack timer: hold = repeat every interval, mashing faster does nothing. */
export const ATTACK_INTERVAL = 0.4;

/**
 * Each instrument has its own mechanic family so they never feel alike:
 *   guitar = strikes from the kid: line / cone / ring / projectile
 *   drum   = ground quakes that land ON the target spot after a short telegraph ring, stun-heavy:
 *            quake (one spot), quakeLine (a row walking out), quakeRain (random enemies), pulse
 *            (rings rolling out from the kid), shield.aura (pulses while shielded)
 *   flute  = long piercing sound beams (lines): line (count/spread fans, 360 = star), echo
 *            (a 2nd burst rotated half a step), beam (a held beam that ticks and turns to
 *            follow the crowd), shield.sweep (beams spinning around the kid)
 * `pull` drags enemies toward the hit point by N metres (negative knockback).
 */
export const NORMAL_ATTACKS = {
  C: {
    role: 'single target, hardest hit',
    target: 'nearest',
    guitar: { shape: 'line', range: 5, width: 0.9, damage: 1, maxHits: 1 },
    drum: { shape: 'quake', range: 6, radius: 1.3, delay: 0.15, damage: 1.4, stun: 0.5 },
    flute: { shape: 'line', range: 14, width: 0.6, damage: 0.9, pierce: true, piercesDome: true },
  },
  G: {
    role: 'hits a crowd',
    target: 'densest',
    guitar: { shape: 'cone', range: 4, angle: 90, damage: 0.6 },
    drum: { shape: 'quake', range: 8, radius: 2.6, delay: 0.25, damage: 0.8, stun: 0.6 },
    flute: { shape: 'line', range: 10, width: 0.5, damage: 0.5, count: 3, spread: 30, pierce: true },
  },
  Am: {
    role: 'self-defense, push / slow',
    target: 'self',
    guitar: { shape: 'ring', radius: 2, damage: 0.5, knockback: 3 },
    drum: { shape: 'ring', radius: 3.5, damage: 0.6, knockback: 4, stun: 1 },
    flute: {
      shape: 'line', range: 4, width: 0.7, damage: 0.3, count: 4, spread: 360, pierce: true,
      knockback: 2, slow: 0.5, slowTime: 2,
    },
  },
  F: {
    role: 'long range',
    target: 'farthest',
    guitar: { shape: 'projectile', range: 10, damage: 0.8, speed: 14, radius: 0.35 },
    drum: { shape: 'quakeLine', range: 9, count: 4, radius: 1.1, interval: 0.08, delay: 0.1, damage: 0.7, stun: 0.8 },
    flute: { shape: 'line', range: 18, width: 0.5, damage: 0.8, pierce: true, piercesDome: true, slow: 0.4, slowTime: 1 },
  },
};

/** Max seconds between beats for them to count as one combo. */
export const COMBO_WINDOW = 1.5;
/**
 * Hits (combat/groove.js): +1 per combo skill cast. Tier = how many hits; each tier adds a music
 * layer (audio/music.js): 0 pulse · 1 bass · 2 drums · 3 chords · 4 lead. damage = multiplier per tier.
 * No cast for idleTime s → the streak drops.
 */
export const GROOVE = {
  bpm: 100,
  idleTime: 10,
  tiers: [0, 3, 6, 10, 15],
  damage: [1, 1.15, 1.3, 1.5, 1.8],
};

/**
 * Sound (entities/soundDrops.js, ui/levelUp.js): killed enemies drop Sound (ENEMIES[kind].song);
 * the kid pulls it in from magnet m. A full bar (need(level) Sound) opens 3 upgrade cards.
 */
export const SOUND = {
  magnet: 3.5,
  pickup: 0.7,
  pullSpeed: 12,
  life: 25,
  need: (level) => 8 + level * 6,
  damageCard: 0.15, // "เสียงดังขึ้น": +15% all damage per pick
};

/** Band bonus: the 3 beats of a combo played on 3 different instruments. */
export const BAND_BONUS = 1.5;

/**
 * Combo skills. The instrument held on the 3rd beat decides the version.
 * The 3rd beat fires the skill instead of a normal attack (if unlocked and off cooldown).
 */
export const COMBOS = {
  wave: {
    name: 'Push Wave',
    keys: ['C', 'G', 'C'],
    cooldown: 4,
    target: 'nearest',
    guitar: { shape: 'cone', range: 6, angle: 120, damage: 2, knockback: 5 },
    // drum: 3 shockwaves rolling out from the kid (each enemy is hit once per cast)
    drum: { shape: 'pulse', count: 3, radius: 5.5, interval: 0.22, damage: 1.8, knockback: 3, stun: 1.5 },
    // flute: one wide gust beam
    flute: { shape: 'line', range: 14, width: 3, damage: 1.5, knockback: 8, pierce: true, slow: 0.5, slowTime: 1.5 },
  },
  shield: {
    name: 'Lullaby Shield',
    keys: ['Am', 'F', 'Am'],
    cooldown: 8,
    target: 'self',
    guitar: { shape: 'shield', duration: 6, blocks: 1 },
    // drum: war-drum aura pulses around the kid while the shield lasts
    drum: {
      shape: 'shield', duration: 6, blocks: 1, stunAttacker: 2,
      aura: { radius: 2.8, tick: 1, damage: 0.6, stun: 0.6 },
    },
    // flute: 2 short beams spin around the kid like a fan
    flute: {
      shape: 'shield', duration: 6, blocks: 1,
      sweep: { count: 2, range: 4, width: 0.6, spin: 4, tick: 0.1, damage: 0.5, knockback: 2, hitCooldown: 0.4 },
    },
  },
  echo: {
    name: 'Echo',
    keys: ['C', 'Am', 'F'],
    cooldown: 6,
    target: 'nearest',
    guitar: { shape: 'projectile', count: 5, spread: 100, range: 12, damage: 1.5, speed: 13, radius: 0.3, homing: true },
    // drum: a drum roll of quakes on random enemies around the kid
    drum: { shape: 'quakeRain', count: 6, range: 10, radius: 2, interval: 0.2, delay: 0.15, damage: 1.8, stun: 1 },
    // flute: an 8-beam star, echoed 0.3 s later rotated half a step
    flute: {
      shape: 'line', count: 8, spread: 360, range: 12, width: 0.5, damage: 1, pierce: true,
      slow: 0.5, slowTime: 1.5, echo: 0.3,
    },
  },
  finale: {
    name: 'Finale',
    keys: ['F', 'G', 'C'],
    cooldown: 15,
    target: 'densest',
    guitar: { shape: 'cone', range: 7, angle: 150, damage: 4 },
    // drum: suck the crowd into one spot, then one huge slam
    drum: { shape: 'quake', range: 10, radius: 6, delay: 0.6, pullRadius: 8, pull: 4, damage: 5, stun: 3 },
    // flute: one long held note: a huge beam for 2 s that turns to follow the crowd
    flute: {
      shape: 'beam', range: 20, width: 2.5, duration: 2, tick: 0.25, turn: 2.5, damage: 0.7,
      pierce: true, piercesDome: true,
    },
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
  // attack: ranged / special moves (spawn → chase → windup telegraph → act → recover).
  //   spit:   stop at `keep` m, lob a glob that lands where the kid stood (`radius` circle)
  //   charge: lane telegraph, then charge `length` m; hitting a wall stuns it `wallStun` s
  //   burst:  walk up, swell, poison ring of `radius` around itself
  //   cone:   stop at `keep` m, blow a cone (`angle`, `range`)
  // Enemies without `attack` hurt by contact (stalker, muffler).
  sludge: {
    hp: 5, speed: 1.8, radius: 0.5, scale: 1, color: 0x4f5a3a, song: 2, model: 'slime', modelHeight: 0.95,
    attack: { type: 'spit', keep: 8, trigger: 10, windup: 0.6, flight: 0.9, radius: 1.6, cooldown: 3 },
  },
  rammer: {
    hp: 10, speed: 1.6, radius: 0.9, scale: 2, color: 0x5a4a3a, song: 4, modelHeight: 1.9,
    attack: { type: 'charge', trigger: 9, windup: 1, length: 10, width: 1.4, speed: 14, wallStun: 1.5, cooldown: 3 },
  },
  leaker: {
    hp: 4, speed: 2.2, radius: 0.5, scale: 1, color: 0x6a7a3a, song: 2, modelHeight: 0.95,
    attack: { type: 'burst', trigger: 2.2, windup: 0.6, radius: 2.5, cooldown: 2.5 },
  },
  woofer: {
    hp: 4, speed: 1.6, radius: 0.55, scale: 1.2, color: 0x2e2e34, song: 3, modelHeight: 1.15,
    attack: { type: 'cone', keep: 6, trigger: 7, windup: 0.8, angle: 60, range: 6.5, cooldown: 3 },
  },
  dummy: { hp: 3, speed: 1.5, radius: 0.4, scale: 1, color: 0x9b8f7a, song: 1 },
};

/**
 * Who spawns where (by stage time t, seconds). Stalkers are the base swarm of every timed stage:
 * `trickle` = one every N s by time band, `pack` = 5 at once every N s (0 = none).
 * `special` = extra kinds: from `after` s, one every `every` s, at most `max` alive.
 * The boss room has no swarm: the boss summons its own (BOSS.summon).
 */
export const SPAWN_TABLE = {
  stage1: {
    trickle: [[0, 1.5], [60, 1], [120, 0.6]],
    pack: [[0, 0], [60, 20], [120, 15]],
    special: [{ kind: 'muffler', after: 45, every: 30, max: 2 }],
  },
  stage2: {
    trickle: [[0, 1.6], [60, 1.1], [120, 0.7]],
    pack: [[0, 0], [60, 22], [120, 16]],
    special: [
      { kind: 'sludge', after: 20, every: 12, max: 4 },
      { kind: 'rammer', after: 40, every: 25, max: 2 },
    ],
  },
  stage3: {
    trickle: [[0, 1.4], [60, 0.9], [120, 0.55]],
    pack: [[0, 0], [60, 20], [120, 14]],
    special: [
      { kind: 'sludge', after: 15, every: 10, max: 4 },
      { kind: 'muffler', after: 30, every: 25, max: 2 },
      { kind: 'rammer', after: 45, every: 20, max: 3 },
    ],
  },
};


/**
 * Boss: ผู้กลืนเสียง (design-doc "บอส"). Half-body giant on the theater stage, never walks.
 * Phase 1-2: a heart in its belly opens and closes; break it to pass the phase. Attacks lock onto
 * an open heart first, combos deal comboMult x. Phase 3: it swallows the kid, press the shown arrows.
 */
export const BOSS = {
  modelHeight: 7,
  heartHp: [24, 30], // phase 1, phase 2
  heartRadius: 1.4,
  comboMult: 3,
  heartOpen: 6, // s the heart stays open
  heartClosed: 2.5, // s closed (untargetable) between openings
  // Golden-mic slam on a spotlight circle where the kid stands. every = s between slams per phase.
  slam: { every: [6, 4], windup: 1.2, radius: 3 },
  // Minions per phase: count at once every `every` s, at most `max` alive (no Stalkers in here).
  summon: [
    [{ kind: 'leaker', count: 3, every: 12, max: 6 }],
    [{ kind: 'leaker', count: 3, every: 10, max: 6 }, { kind: 'woofer', count: 2, every: 15, max: 4 }],
  ],
  // Phase 3 inside the belly: press these in order (wrong = that one comes back, darkness closes in).
  qte: ['C', 'Am', 'G', 'Am', 'C', 'F', 'G', 'C'], // ends on the F -> G -> C cadence
};

export const PROTO_SPAWNER = {
  // Temporary trickle until Phase 5's spawn table.
  keepAlive: 14,
  minDist: 14,
  maxDist: 18,
  despawnDist: 30,
  maxOnScreen: 60,
};
