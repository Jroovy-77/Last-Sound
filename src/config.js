// Every tunable value lives here, so balance changes are one-file [MANUAL] commits.

export const PLAYER = {
  walkSpeed: 4, // m/s, 8 directions, kid always faces move direction
  radius: 0.35, // collision radius (m)
  turnRate: 18, // how fast the kid turns to face movement (rad/s-ish lerp factor)
  dashDistance: 3, // Shift dash (m)
  dashDuration: 0.18, // seconds the dash movement takes
  dashInvuln: 0.45, // s of no damage from dash start: the whole roll (= rollAnimTime) is i-frames
  dashCooldown: 2,
  maxHearts: 5,
  hitDamage: 0.5, // hearts lost per hit (the HUD shows half hearts)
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
  wallAO: 0.38, // walls this much darker at their foot (stage env.wallAO overrides; worldMaterial.js)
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

/** Chord → the action that plays it (core/bindings.js; arrow keys by default). Same on every instrument. */
export const CHORD_ACTION = { C: 'atkUp', G: 'atkRight', Am: 'atkDown', F: 'atkLeft' };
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
    guitar: { shape: 'line', range: 5, width: 0.9, damage: 10, maxHits: 1 },
    drum: { shape: 'quake', range: 6, radius: 1.3, delay: 0.15, damage: 14, stun: 0.5 },
    flute: { shape: 'line', range: 14, width: 0.6, damage: 9, pierce: true, piercesDome: true },
  },
  G: {
    role: 'hits a crowd',
    target: 'densest',
    guitar: { shape: 'cone', range: 4, angle: 90, damage: 6 },
    drum: { shape: 'quake', range: 8, radius: 2.6, delay: 0.25, damage: 8, stun: 0.6 },
    flute: { shape: 'line', range: 10, width: 0.5, damage: 5, count: 3, spread: 30, pierce: true },
  },
  Am: {
    role: 'self-defense, push / slow',
    target: 'self',
    guitar: { shape: 'ring', radius: 2, damage: 5, knockback: 3 },
    drum: { shape: 'ring', radius: 3.5, damage: 6, knockback: 4, stun: 1 },
    flute: {
      shape: 'line', range: 4, width: 0.7, damage: 3, count: 4, spread: 360, pierce: true,
      knockback: 2, slow: 0.5, slowTime: 2,
    },
  },
  F: {
    role: 'long range',
    target: 'farthest',
    guitar: { shape: 'projectile', range: 10, damage: 8, speed: 14, radius: 0.35 },
    drum: { shape: 'quakeLine', range: 9, count: 4, radius: 1.1, interval: 0.08, delay: 0.1, damage: 7, stun: 0.8 },
    flute: { shape: 'line', range: 18, width: 0.5, damage: 8, pierce: true, piercesDome: true, slow: 0.4, slowTime: 1 },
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
 * Heavy attack (combat/charge.js): hold Space to charge, release to fire. Full charge takes 2 beats of
 * the music; then the kid flashes for `flash` s and a release inside it is PERFECT (x perfectMult).
 * Per instrument: spec = fixed fields of the attack row, grow = [at 0, at full] fields, target mode.
 */
export const CHARGE = {
  enabled: false, // shelved 2026-12-17: the user wants the hold-to-charge redesigned (code kept)
  time: (2 * 60) / GROOVE.bpm, // s to full (2 beats)
  flash: 0.3, // s PERFECT window once full
  minDamage: 8, // ×10 with the rest of the game (DamageScale, 17 Dec)
  maxDamage: 40,
  perfectMult: 1.5,
  cooldown: 0.5, // s after a release
  moveMul: 0.45, // walk speed while charging
  guitar: { // a long sustained string: a wave that cuts straight through the line
    target: 'nearest', damageMul: 1,
    spec: { shape: 'line', pierce: true },
    grow: { range: [7, 14], width: [0.8, 1.7] },
  },
  drum: { // a roll: slam the ground around the kid, throw everyone back
    target: 'self', damageMul: 1.1,
    spec: { shape: 'ring' },
    grow: { radius: [2.5, 5.5], knockback: [3, 7], stun: [0.4, 1.4] },
  },
  flute: { // one long breath: a narrow far beam that slows what it touches
    target: 'densest', damageMul: 0.85,
    spec: { shape: 'line', pierce: true, piercesDome: true },
    grow: { range: [12, 24], width: [0.5, 0.85], slow: [0.3, 0.7], slowTime: [1.5, 3.5] },
  },
};

/**
 * Starting quest's forced steps (world/tutorial.js): the world holds still (black and white) until the shown
 * key is pressed. The bar teaches the 4 chords, each on a group placed in reach of its attack (formSpeed m/s;
 * crawlLeft: s of a group's crawl out of the ground still to go when the world stops). zoom: camera on the bar's first
 * stop (zoom < 1 = closer, world/camera.js) · gateZoom: camera on later forced steps · releaseTime: real s back
 * to full speed · foeHp: the quest's monsters' hp (any hit kills) · colorRadius: m of colour left around the kid
 * while the world is black and white · startDelay: real s of play before the first step · barGap / barMax: real s
 * between one chord's kills and the next chord's stop (at least / at most, longer while deaths or VFX still play)
 * · stepGap / stepMax: the same for a new step (hint, card) · barEnemies: tutorialQuest.js default only.
 */
export const TUTORIAL_OPENING = {
  barEnemies: 4, formSpeed: 1.2, crawlLeft: 0.3, foeHp: 1, colorRadius: 1, zoom: 0.55, gateZoom: 0.85, releaseTime: 0.25,
  startDelay: 0.3, barGap: 0.6, barMax: 1, stepGap: 1.5, stepMax: 3,
};

/**
 * Sound (entities/soundDrops.js, ui/levelUp.js): killed enemies drop Sound (ENEMIES[kind].song);
 * the kid pulls it in from magnet m. A full bar (need(level) Sound) opens 3 upgrade cards.
 */
// Heart drops: muffler / rammer leave a heart pickup (+1 heart, capped at maxHearts).
export const HEART_DROP = { kinds: ['muffler', 'rammer'], normal: 1, miniboss: 2 };

export const SOUND = {
  levelFxLead: 0.8, // s the level-up light plays on the kid before the cards open (fx/levelUpVfx.js LEVEL_FX.lead)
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
    guitar: { shape: 'cone', range: 6, angle: 120, damage: 20, knockback: 5 },
    // drum: 3 shockwaves rolling out from the kid (each enemy is hit once per cast)
    drum: { shape: 'pulse', count: 3, radius: 5.5, interval: 0.22, damage: 18, knockback: 3, stun: 1.5 },
    // flute: one wide gust beam
    flute: { shape: 'line', range: 14, width: 3, damage: 15, knockback: 8, pierce: true, slow: 0.5, slowTime: 1.5 },
  },
  shield: {
    name: 'Lullaby Shield',
    keys: ['Am', 'F', 'Am'],
    cooldown: 8,
    target: 'self',
    // guitar: lightning shield: a bolt arcs from the shell to the nearest monster every `tick` s, and a
    // blocked hit is struck back at the attacker (stuns it)
    guitar: {
      shape: 'shield', duration: 6, blocks: 1,
      zap: { radius: 3.2, tick: 0.55, damage: 4, stun: 0.25 },
      retaliate: { damage: 12, stun: 1.2 },
    },
    // drum: war-drum aura pulses around the kid while the shield lasts
    drum: {
      shape: 'shield', duration: 6, blocks: 1, stunAttacker: 2,
      aura: { radius: 2.8, tick: 1, damage: 6, stun: 0.6 },
    },
    // flute: ice shield: a cold wave rolls out from the dome every `tick` s (its combo hits chill:
    // a few waves freeze a monster); a blocked hit freezes the attacker
    flute: {
      shape: 'shield', duration: 6, blocks: 1, blockFreeze: true,
      coldWave: { radius: 3.6, tick: 0.7, damage: 4.5, knockback: 1.2 },
    },
  },
  echo: {
    name: 'Echo',
    keys: ['C', 'Am', 'F'],
    cooldown: 6,
    target: 'nearest',
    guitar: { shape: 'projectile', count: 5, spread: 100, range: 12, damage: 15, speed: 13, radius: 0.3, homing: true },
    // drum: a drum roll of quakes on random enemies around the kid
    drum: { shape: 'quakeRain', count: 6, range: 10, radius: 2, interval: 0.2, delay: 0.15, damage: 18, stun: 1 },
    // flute: an 8-beam star, echoed 0.3 s later rotated half a step
    flute: {
      shape: 'line', count: 8, spread: 360, range: 12, width: 0.5, damage: 10, pierce: true,
      slow: 0.5, slowTime: 1.5, echo: 0.3,
    },
  },
  finale: {
    name: 'Finale',
    keys: ['F', 'G', 'C'],
    cooldown: 15,
    target: 'densest',
    guitar: { shape: 'cone', range: 7, angle: 150, damage: 40 },
    // drum: suck the crowd into one spot, then one huge slam
    drum: { shape: 'quake', range: 10, radius: 6, delay: 0.6, pullRadius: 8, pull: 4, damage: 50, stun: 3 },
    // flute: one long held note: a huge beam for 2 s that turns to follow the crowd
    flute: {
      shape: 'beam', range: 20, width: 2.5, duration: 2, tick: 0.25, turn: 2.5, damage: 7,
      pierce: true, piercesDome: true,
    },
  },
};
export const COMBO_ORDER = ['wave', 'shield', 'echo', 'finale'];

/**
 * Instrument specials (21): usable only while holding that instrument, unlocked at musician cages.
 * All 25 key sequences (with COMBOS) are unique. Behaviour per id: combat/specials.js.
 * Levels scale damage / cooldown / range, radius, width like COMBOS. `sound` = which combo
 * sound and kid pose it borrows. `shake`: camera kick from Lv2 up.
 */
const special = (instrument, name, keys, cooldown, sound, cfg) =>
  ({ instrument, name, keys, cooldown, sound, [instrument]: { shape: 'special', ...cfg } });

export const SPECIALS = {
  // guitar
  chain: special('guitar', 'Chain Strum', ['C', 'G', 'Am'], 6, 'echo', { damage: 24, range: 8, jumps: 5, jumpRange: 4.5, falloff: 0.8 }),
  sustain: special('guitar', 'Sustain', ['C', 'C', 'G'], 10, 'wave', { damage: 8, range: 7, duration: 4, tick: 0.5 }),
  snare: special('guitar', 'String Snare', ['G', 'Am', 'C'], 9, 'wave', { damage: 10, radius: 2.4, duration: 5, rootTime: 2 }),
  power: special('guitar', 'Power Chord', ['G', 'G', 'C'], 8, 'finale', { damage: 70, range: 12, width: 1.4, shake: true }),
  feedback: special('guitar', 'Feedback Loop', ['C', 'F', 'C'], 10, 'shield', { damage: 6, radius: 2, duration: 6, tick: 0.5, maxStacks: 3, stackTime: 1.1, stackRadius: 0.8 }),
  serenade: special('guitar', 'Serenade', ['Am', 'C', 'G'], 12, 'echo', { damage: 12, radius: 5.5, duration: 3 }),
  encore: special('guitar', 'Encore Riff', ['F', 'C', 'G'], 14, 'echo', { damage: 0, duration: 5 }),
  // drum
  pound: special('drum', 'Ground Pound', ['G', 'G', 'G'], 7, 'finale', { damage: 22, radius: 3.6, stun: 2.5, shake: true }),
  march: special('drum', 'Marching Beat', ['C', 'C', 'C'], 10, 'wave', { damage: 10, radius: 1.9, duration: 5, speed: 0.35, stepLength: 0.8 }),
  tremor: special('drum', 'Tremor Line', ['F', 'F', 'C'], 7, 'wave', { damage: 22, range: 9, width: 1.8, stun: 1.2 }),
  heartbeat: special('drum', 'Heartbeat', ['Am', 'Am', 'F'], 12, 'shield', { damage: 3, radius: 3.2, duration: 4, stun: 0.8, slow: 0.5, slowTime: 2 }),
  totem: special('drum', 'War Drum Totem', ['F', 'F', 'F'], 14, 'echo', { damage: 10, radius: 2.4, tauntRadius: 7, duration: 6, tick: 1 }),
  thunder: special('drum', 'Thunder Roll', ['G', 'F', 'G'], 10, 'echo', { damage: 12, range: 8, duration: 2, tick: 0.22 }),
  crescendo: special('drum', 'Crescendo Slam', ['C', 'G', 'F'], 12, 'finale', { damage: 22, radius: 2.6, charge: 1.5, stun: 1.2, knockback: 2, shake: true }),
  // flute
  gale: special('flute', 'Gale Dash', ['Am', 'G', 'F'], 6, 'wave', { damage: 10, range: 6, width: 1.8, knockback: 3.5 }),
  frost: special('flute', 'Frost Note', ['Am', 'Am', 'Am'], 10, 'shield', { damage: 5, radius: 4.5, slow: 0.7, slowTime: 3 }),
  whirl: special('flute', 'Whirlwind', ['F', 'Am', 'C'], 10, 'echo', { damage: 6, radius: 3, range: 9, duration: 4, tick: 0.5, pull: 1.1 }),
  trill: special('flute', 'Piercing Trill', ['G', 'Am', 'G'], 7, 'finale', { damage: 40, range: 25, width: 0.4, pierce: true, piercesDome: true }),
  fog: special('flute', 'Fog Veil', ['F', 'C', 'Am'], 14, 'shield', { damage: 0, radius: 4.5, duration: 4 }),
  pied: special('flute', 'Pied Melody', ['Am', 'F', 'G'], 10, 'echo', { damage: 0, radius: 6.5, range: 8, duration: 3.5 }),
  clear: special('flute', 'Clear Air', ['G', 'F', 'Am'], 12, 'wave', { damage: 0, radius: 6, duration: 6, rangeBuff: 1.25 }),
};
/** Central combos + specials: everything the skill state, tracker and HUD can name. */
export const SKILLS = { ...COMBOS, ...SPECIALS };
/**
 * Glow round the brightest pixels (fx/bloom.js, Settings > Glow). threshold: screen brightness 0..1 that
 * starts to glow (the pale crosswalk paint stays below it); scale: size of the bloom input vs the screen.
 */
export const BLOOM = { strength: 0.28, radius: 0.35, threshold: 0.93, scale: 0.5 }; // user, 18 Dec: 0.55 / 0.5 / 0.88 glowed too much
/** Muted instrument tints for the special VFX and UI (docs/ui-design.md §2). */
export const TINT = { guitar: 0xd9a35b, drum: 0xc0645a, flute: 0x8fb4c4 };

/** Mini-boss "ผู้คุมเงียบ" (one per stage, two in stage 3). Kill them all to open the exit (entities/miniboss.js). */
// Enemy health bars (ui/enemyBars.js): the `max` nearest unhurt small enemies within `near` m of the kid
// show a quiet bar (keep: m more before it goes, no flicker); a hit shows the full bar.
export const HP_BARS = { near: 4, keep: 1, max: 3 };

export const MINIBOSS = {
  viewClear: 9, // m of open ground toward the camera at its spawn spot (entities/miniboss.js inView)
  // never spawn here, per stage: [minX, maxX, minZ, maxZ]. stage3: the Theater and the 3 courts at its doors
  // (forecourt, side court, back alley; maps/stage3Plaza.js LAYOUT) belong to the boss
  avoid: { stage3: [[-21, 13, -51, -5], [7, 27, -39, -21]] },
  charge: { trigger: 14, length: 14, width: 2.6, cooldown: 2.5 },
  // The Hush: wide front sweep (wipes toward dir rotated +90deg)
  sweep: { range: 5.5, angle: 160, tell: 0.9, flash: 0.25, recover: 0.6, cooldown: 4, trigger: 1.2, push: 1.5 },
  // Iron Bellow: rolls a storm ring round the kid (trail forms behind it), then dashes
  storm: {
    radius: 6, minRadius: 3.5, shrink: 0.5, samples: 24, tellMin: 1.0, tellSpeedMult: 3, laps: 1.5,
    rollTime: 3.5, trailThick: 0.8, pushBack: 1.2, dashTell: 0.6, dashOver: 3, daze: 1.5, cooldown: 9, trigger: 10,
  },
  name: 'ผู้คุมเงียบ',
  hp: 400, roamSpeed: 1.4, chaseSpeed: 2, scale: 2.8, radius: 1.2, dome: 4.5,
  ccResist: 0.35, // stun / knockback that gets through
  slam: { every: 5, windup: 1, radius: 4, slow: 0.45, slowTime: 2.5 },
  summon: { count: 4 }, // once, at half hp; kind = the stage's common monster (STAGE_ROSTER[0])
  // body per stage; the exhaust-pipe brute (rammer) rams instead of slamming
  kinds: { stage1: ['muffler'], stage2: ['rammer'], stage3: ['muffler', 'rammer'] },
  // display names, distinct from the common kinds (quest text + name over the HP bar)
  names: { muffler: 'The Hush', rammer: 'Iron Bellow' },
  minSpawnDist: 28,
  minGap: 30, // metres between two mini-bosses at spawn, so they are met one at a time
};

/** Musician cages (entities/cages.js): clear the guards, break the cage, pick a special. */
export const CAGES = {
  count: 3,
  minSpawnDist: 28, // from the kid's start
  minGap: 38, // between cages (two rings should not overlap)
  guardRadius: 7,
  // maps without the timed hunt: one unguarded chest at a set spot [x, z]
  freeSpots: { tutorial: [[-6, 0]], theater: [[-10, 1]] },
  arena: 18, // ring that closes around the fight
  trigger: 7.5, // it closes when the kid gets this close
  clearTime: 60, // s to clear the ring once it shuts; out of time: the ring drops, the guards vanish, retry
  rearm: 5, // m past `trigger` the kid must walk away before a failed chest shuts its ring again
  guards: [8, 12],
  reinforce: { every: 6, count: 2, max: 8 }, // while the kid fights here, until this many extra came
  aggro: 13, // guards wake when the kid is this close
  hp: 100,
  hearRange: 30, // faint music
};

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
  stalker: { hp: 20, speed: 3.2, radius: 0.35, scale: 0.6, color: 0x3a3a3e, song: 1, modelHeight: 0.5, spawnTime: 0.9 },
  muffler: { hp: 120, speed: 1.4, radius: 0.9, scale: 2, color: 0x6b5f78, song: 5, domeRadius: 3, modelHeight: 2.6 },
  // attack: ranged / special moves (spawn → chase → windup telegraph → act → recover).
  //   spit:   stop at `keep` m, lob a glob that lands where the kid stood (`radius` circle)
  //   charge: lane telegraph, then charge `length` m; hitting a wall stuns it `wallStun` s
  //   burst:  walk up, swell, poison ring of `radius` around itself
  //   cone:   stop at `keep` m, blow a cone (`angle`, `range`)
  // Enemies without `attack` hurt by contact (stalker, muffler).
  sludge: {
    hp: 50, speed: 1.8, radius: 0.5, scale: 1, color: 0x4f5a3a, song: 2, model: 'slime', modelHeight: 0.95,
    attack: { type: 'spit', keep: 8, trigger: 10, windup: 0.6, flight: 0.9, radius: 1.6, cooldown: 3 },
  },
  rammer: {
    hp: 100, speed: 1.6, radius: 0.9, scale: 2, color: 0x5a4a3a, song: 4, modelHeight: 1.9,
    attack: { type: 'charge', trigger: 9, min: 1.5, windup: 1, length: 10, width: 1.4, speed: 14, wallStun: 1.5, cooldown: 3 },
  },
  leaker: {
    hp: 40, speed: 2.2, radius: 0.5, scale: 1, color: 0x6a7a3a, song: 2, modelHeight: 0.95,
    attack: { type: 'burst', trigger: 2.2, windup: 0.6, radius: 2.5, cooldown: 2.5 },
  },
  woofer: {
    hp: 40, speed: 1.6, radius: 0.55, scale: 1.2, color: 0x2e2e34, song: 3, modelHeight: 1.15,
    attack: { type: 'cone', keep: 6, trigger: 7, windup: 0.8, angle: 60, range: 6.5, cooldown: 3 },
  },
  dummy: { hp: 30, speed: 1.5, radius: 0.4, scale: 1, color: 0x9b8f7a, song: 1 },
};

/**
 * Who spawns where (by stage time t, seconds). Stalkers are the base swarm of every timed stage:
 * `trickle` = one every N s (eased over time), `pack` = 5 at once every N s (0 = none yet).
 * `special` = extra kinds: from `after` s, one every `every` s, at most `max` alive.
 * The boss room has no swarm: the boss summons its own (BOSS.summon).
 */
/**
 * Which monsters each zone may have; nothing else spawns there (swarm, cage guards, miniboss, summons).
 * [0] = the common one (swarm / guards / summons), [1] = every 4th cage guard.
 */
export const STAGE_ROSTER = {
  stage1: ['stalker', 'muffler'],
  stage2: ['sludge', 'rammer'],
  stage3: ['stalker', 'muffler', 'sludge', 'rammer'],
  theater: ['leaker', 'woofer'],
};

export const SPAWN_TABLE = {
  // Ramps ease linearly between points (entities/spawner.js bandAt); the last point is the stage's
  // ceiling. `cap` = most alive at once, never above PROTO_SPAWNER.maxOnScreen.
  // Stage 1 is the gentlest, stage 3 the harshest.
  stage1: {
    trickle: [[0, 3.5], [180, 2]],
    pack: [[0, 0], [90, 45], [180, 36]],
    cap: [[0, 10], [180, 20]],
    special: [{ kind: 'muffler', after: 45, every: 45, max: 1 }],
  },
  stage2: {
    swarm: 'sludge', // no Stalkers in the subway
    trickle: [[0, 3.2], [180, 1.9]],
    pack: [[0, 0], [75, 42], [180, 34]],
    cap: [[0, 12], [180, 26]],
    special: [{ kind: 'rammer', after: 40, every: 40, max: 1 }],
  },
  stage3: {
    trickle: [[0, 2.8], [150, 1.4]],
    pack: [[0, 0], [50, 40], [150, 28]],
    cap: [[0, 16], [150, 32]],
    special: [
      { kind: 'sludge', after: 15, every: 18, max: 2 },
      { kind: 'muffler', after: 30, every: 40, max: 1 },
      { kind: 'rammer', after: 45, every: 32, max: 2 },
    ],
  },
};


/**
 * Boss: ผู้กลืนเสียง (design-doc "บอส"). Half-body giant on the theater stage, never walks.
 * Phase 1-2: a heart in its belly opens and closes; break it to pass the phase. Attacks lock onto
 * an open heart first, combos deal comboMult x. Phase 3: it swallows the kid, press the shown arrows.
 */
/** In-game camera shots (world/cinematic.js): stage entry visits each mini-boss with a name card. */
export const CINEMATIC = {
  lead: 0.5, // s on the kid first (the stage title is up)
  pan: 1.0, // s per move between shots (shortest)
  panSpeed: 22, // m/s: longer moves take dist / panSpeed s ...
  panMax: 2.6, // ... up to this
  arcFrom: 15, arcMax: 0.3, // moves longer than arcFrom m pull back up to +arcMax zoom mid-way
  hold: 1.6, // s on each shot (name card)
  roarTime: 1.6, // s a mini-boss shot holds after its name is said (the roar)
  // a chest breaking (fx/chestReveal.js): the camera darts in low on it (pan), eases round it while the
  // page rises (REVEAL.rise), and rides back to the kid with the light (flyTime); ends just before the cards
  chest: { pan: 0.35, zoom: 0.62, push: 0.88, orbit: 14, lift: 1.4, tilts: [34, 42], height: 2.6 },
  voiceFade: 1.2, // s: a narrator line already playing when a shot starts (the instrument story) fades out over this, and stops
  exitDelay: 1.2, // s after the last mini-boss dies before the camera shows the open exit
  exitHold: 1.6, // s on the exit
  exitZoom: 1.1,
  back: 1.0, // s back to the kid
  zoom: 0.9, // distance multiplier on a shot (play framing = 1; mini-bosses are big already)
  lerp: 9, // camera follow rate while a shot runs (a touch of lag rounds off the corners)
  // mini-boss shots (user, 18 Dec: the zoom looked flat from straight above): a lower camera aimed at
  // its chest, turned (yaws: offsets from the play yaw, smallest turn first) to a side no building
  // hides, creeping in (push) and round (orbit, deg) while it holds. world/cinematic.js clearView.
  boss: { tilts: [32, 40], yaws: [0, -25, 25, -50, 50, -80, 80, 180, -130, 130], zoom: 0.8, lift: 1.3, push: 0.9, orbit: 12, height: 2.8 },
  fadeRing: 1.5, // m: during a shot only buildings hiding this close round the subject fade (play: WORLD.fadeRing)
  // while a shot holds a mini-boss: the stage light steps down by `dim`, the screen edges darken
  // (style.css #vignette::after). No glow on its body (user, 18 Dec: removed the rim glow).
  rim: { dim: 0.3, ease: 3 },
};

/**
 * The boss's Theater as a landmark (world/landmark.js): off the map in the same direction on every
 * stage (dir: toward stage 3's real Theater), closer each stage; stage 3 has the real one (at).
 * streams: faint streaks of sound drifting toward it around the kid. shot: the stage-entry camera
 * pulls back (zoom) to show it, only on the stages listed in `shotOn`.
 */
export const LANDMARK = {
  dir: { x: -0.13, z: -1 },
  stages: {
    stage1: { dist: 55, scale: 0.5, vortexY: 44 },
    stage2: { dist: 32, scale: 0.6, vortexY: 46 },
    stage3: { at: { x: -4, z: -30 }, scale: 0.4, vortexY: 40 },
  },
  streams: { count: 0, // off (user: no colour streaks in the normal world); 60 to bring them back
     radius: 15, speed: 4, length: 2.2, width: 0.09, opacity: 0.7, colors: [0xe0a850, 0xd0604f, 0x7fb6d0] },
  shot: { zoom: 6, hold: 2.4, far: 280, before: 0, push: 0.88, tilt: 16, lift: 14 }, // aim at it, `lift` m up (the roof and vortex), camera tilted down only `tilt` deg
  shotOn: [], // user (17 Dec): stages 1-2 zoom only to the mini-bosses; stage 3: both mini-bosses, then the Theater doors
  doorShot: { zoom: 2.4, hold: 3.4, behind: 0, push: 0.85, tilt: 26, lift: 5 }, // stage 3 last shot: pulled back; aim `behind` m past the doors (minus: in front, so the tall boss on the roof fits)
  // Stages 2-3: now and then the boss draws a breath and every streak rushes to the Theater, with a
  // far-off roar from that side and the edge marker flaring red. Seconds: first after `first`, then
  // every `every` ± `jitter`.
  pull: { on: ['stage2', 'stage3'], first: 20, every: 45, jitter: 10, time: 3.2, speedMul: 2.5 },
};

export const BOSS = {
  modelHeight: 7,
  heartHp: [380, 480], // phase 1, phase 2
  heartRadius: 1.4,
  comboMult: 3,
  heartOpen: 6, // s the heart stays open
  heartClosed: 2.5, // s closed (untargetable) between openings
  // Skill runner (entities/bossSkills.js). [a, b] = per phase. flash = s before the hit moment,
  // recover then rest[phase] between skills. Every tell >= 1 s (wave 0.9 + its travel time).
  skills: {
    flash: 0.25,
    recover: 0.45,
    rest: [1.1, 0.7],
    slam: { tell: [1.0, 0.9], radius: 3 }, // Golden Mic Slam on the kid's spot
    wave: { tell: [1.0, 0.9], charge: 2.5, speed: 9.5, thick: 1, maxRadius: 24 }, // Sound Wave ring
    suction: { tell: 1.0, pull: 2, pullSpeed: 2.6, radius: 3.5 }, // Mic Suction, phase 2 only
  },
  walk: { speed: 0.9, minDist: 3 }, // slow walk toward the kid, stops this close
  zoom: 1.6, // camera distance multiplier in the boss room (the 7 m boss and the arena fit)
  camBias: 0.15, // fight camera: 0 = on the kid, 0.5 = halfway to the boss (user: come back to the kid)
  // Intro (entities/bossIntro.js), s per step (4.0 total): camera pans to the boss on the stage,
  // it crouches, jumps (peak jumpPeak m over the stage) and lands at (spot.x, landZ), then pans back.
  intro: { panTo: 1.4, crouch: 0.4, jump: 0.8, hold: 1.0, panBack: 1.2, jumpPeak: 4, landZ: -6 },
  // Minions per phase: count at once every `every` s, at most `max` alive (no Stalkers in here).
  summon: [
    [{ kind: 'leaker', count: 3, every: 10, max: 6 }],
    [{ kind: 'leaker', count: 3, every: 8, max: 6 }, { kind: 'woofer', count: 2, every: 12, max: 4 }],
  ],
  // Phase 2 -> 3: the kid is sucked into the mouth over `time` s; the last `close` s the screen irises shut.
  suck: { time: 1.5, close: 0.6, mouthY: 5, zoomTo: 0.9 },
  // Phase 3 inside the belly: press these in order (wrong = that one comes back, darkness closes in).
  qte: ['C', 'Am', 'G', 'Am', 'C', 'F', 'G', 'C'], // ends on the F -> G -> C cadence
};

/**
 * Instrument elements (Hades-boon style, docs/superpowers/plans/keepdetail-4-8/03-instrument-traits.md).
 * Only combo hits (spec.combo) trigger them, never normal attacks. Code: combat/elements.js.
 * `cooldown`: one enemy procs an element at most once per this many s (ticking specials don't spam).
 */
export const ELEMENTS = {
  cooldown: 0.35,
  // guitar Feedback: lightning jumps from the hit enemy on to the nearest others, one after another
  // maxPerCast: chains one cast may start (the rest of its hits only crackle); startDelay: after the
  // combo's own hit flash, so the bolt is seen
  feedback: { jumps: 2, range: 4.5, ratio: 0.4, minDamage: 4, maxPerCast: 2, startDelay: 0.3, jumpDelay: 0.12 },
  // drum Beat Ripple: a crack under the hit enemy pulses on the next `beats` music beats (radius m,
  // damage + stun per pulse). Cracks closer than mergeRadius refresh one crack; at most `max` live,
  // `maxPerCast` new per combo cast; a beat closer than minGap s is skipped (see the crack first).
  ripple: { beats: 3, radius: 1.8, damage: 5, stun: 0.2, mergeRadius: 1.5, max: 8, maxPerCast: 3, minGap: 0.2 },
  // flute Frostbite: each combo hit adds a chill stack (slow per stack); at `stacks` the enemy freezes
  // for `freeze` s; a combo hit on a frozen enemy shatters it (+shatter dmg, splash around). Stacks
  // drop after `decay` s without a new one. Mini-bosses (ccResist < 1) never freeze: they shatter.
  chill: { stacks: 3, slowPer: 0.15, decay: 4, freeze: 2, shatter: 1.5, splash: 0.5, splashRadius: 2 },
};

export const PROTO_SPAWNER = {
  // Temporary trickle until Phase 5's spawn table.
  keepAlive: 14,
  minDist: 14,
  maxDist: 18,
  despawnDist: 30,
  maxOnScreen: 32,
};
