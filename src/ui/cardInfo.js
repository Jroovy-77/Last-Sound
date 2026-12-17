import { SKILLS, SPECIALS, SKILL_LEVELS } from '../config.js';
import { scaleSpec, skillCooldown, castCount } from '../combat/attacks.js';

// What a skill does, in words and numbers, for the level-up cards and the Combo Book
// (docs/superpowers/plans/keepdetail-4-8/02-cards-combo-book.md). Like a Hades boon: one sentence,
// a pattern, keyword tags and real numbers ("before → after"). Pure: no DOM.

export const ARROW = { C: '↑', G: '→', Am: '↓', F: '←' };

/** One sentence per combo, per instrument held on the 3rd beat. */
const COMBO_TEXT = {
  wave: {
    guitar: 'A wide fan of sound in front of you.',
    drum: 'Three shockwaves roll out around you.',
    flute: 'One wide gust that blows through the line.',
  },
  shield: {
    guitar: 'A shield that blocks the next hit.',
    drum: 'A shield that blocks a hit; war-drum pulses beat around you.',
    flute: 'A shield that blocks a hit; two beams spin around you.',
  },
  echo: {
    guitar: 'Five notes that home in on foes.',
    drum: 'A drum roll of slams falls on nearby foes.',
    flute: 'An eight-beam star, echoed a moment later.',
  },
  finale: {
    guitar: 'A huge fan of sound in front of you.',
    drum: 'Pulls the crowd together, then one huge slam.',
    flute: 'A huge beam held for 2 s that follows the crowd.',
  },
};

const SPECIAL_TEXT = {
  chain: 'A strum that jumps from foe to foe.',
  sustain: 'Leaves a ringing string that shoots the nearest foe.',
  snare: 'Strings a triangle trap; foes that touch it are rooted.',
  power: 'One heavy chord blasts a long straight line.',
  feedback: 'Pulses around you; stand still and they grow.',
  serenade: 'Charms nearby foes into fighting each other.',
  encore: 'Your next combo plays twice.',
  pound: 'Slam the ground around you.',
  march: 'Walk faster; every 4th step stomps around you.',
  tremor: 'A crack runs through the ground and launches foes.',
  heartbeat: 'A shield, and two heartbeats that stun and slow around you.',
  totem: 'Plants a drum that calls foes in and beats on them.',
  thunder: 'Drumsticks strike foes around you for 2 s.',
  crescendo: 'Hold still to charge, then slam; move to let go.',
  gale: 'Dash forward on a gust that knocks foes aside.',
  frost: 'A cold note around you that slows foes a lot.',
  whirl: 'A whirlwind that pulls foes in and keeps hitting.',
  trill: 'A thin, very long note that pierces everything.',
  fog: 'Vanish in fog; foes lose track of you.',
  pied: 'A tune that leads foes to one spot.',
  clear: 'Clears the fog: your attacks reach further.',
};

const SPECIAL_PATTERN = {
  chain: 'chain', sustain: 'zone', snare: 'zone', power: 'line', feedback: 'ring', serenade: 'ring',
  encore: 'buff', pound: 'slam', march: 'ring', tremor: 'line', heartbeat: 'shield', totem: 'zone',
  thunder: 'slam', crescendo: 'slam', gale: 'line', frost: 'ring', whirl: 'zone', trill: 'line',
  fog: 'buff', pied: 'zone', clear: 'buff',
};

/** Short names of the patterns (ui/icons.js patternIcon draws them). */
export const PATTERN_NAME = {
  fan: 'Fan', ring: 'Around you', line: 'Line', spread: 'Spread', missile: 'Homing', slam: 'Slam',
  shield: 'Shield', chain: 'Chain', zone: 'Area', buff: 'Buff',
};

/** Words a new player may not know, shown as tags and explained in the Combo Book. */
export const KEYWORDS = {
  Stun: 'The foe stops for a moment.',
  Slow: 'The foe moves slower for a while.',
  Push: 'Knocks foes back.',
  Pierce: 'Goes through foes and hits every one in the way.',
  'Through dome': "Reaches foes inside the Muffler's dome.",
  'Full band': 'Play the 3 beats of a combo on 3 different instruments: x1.5 damage.',
};

/** The version of a skill that fires for `instrument` (a special only has its own). */
export function specOf(id, instrument) {
  const s = SKILLS[id];
  const inst = SPECIALS[id]?.instrument ?? instrument;
  return s[inst] ?? s.guitar;
}

export function patternOf(id, instrument) {
  if (SPECIAL_PATTERN[id]) return SPECIAL_PATTERN[id];
  const s = specOf(id, instrument);
  switch (s.shape) {
    case 'cone': return 'fan';
    case 'ring': case 'pulse': return 'ring';
    case 'line': return (s.count ?? 1) > 1 ? 'spread' : 'line';
    case 'beam': return 'line';
    case 'projectile': return 'missile';
    case 'quake': case 'quakeRain': case 'quakeLine': return 'slam';
    case 'shield': return 'shield';
    default: return 'zone';
  }
}

export function describe(id, instrument) {
  return SPECIAL_TEXT[id] ?? COMBO_TEXT[id]?.[SPECIALS[id]?.instrument ?? instrument] ?? '';
}

/** Keyword tags for what the hit does besides damage. */
export function tagsOf(id, instrument) {
  const s = specOf(id, instrument);
  const parts = [s, s.aura, s.sweep].filter(Boolean);
  const has = (k) => parts.some((p) => p[k]);
  const out = [];
  const stun = Math.max(...parts.map((p) => p.stun ?? p.stunAttacker ?? 0));
  if (stun) out.push(`Stun ${fmt(stun)}s`);
  if (has('slow')) out.push('Slow');
  if (has('knockback') || has('pull')) out.push(has('pull') ? 'Pull' : 'Push');
  if (has('pierce')) out.push('Pierce');
  if (has('piercesDome')) out.push('Through dome');
  return out;
}

const fmt = (v) => String(Math.round(v * 10) / 10);

/** The numbers of a skill at `level`: [{ key, label, value, text }], value for comparing. */
export function skillStats(id, level, instrument, L = SKILL_LEVELS) {
  const base = specOf(id, instrument);
  const s = scaleSpec(base, level, L);
  const rows = [];
  if (base.damage) rows.push({ key: 'damage', label: 'Damage', value: s.damage, text: fmt(s.damage) });
  const cd = skillCooldown(SKILLS[id].cooldown, level, L);
  rows.push({ key: 'cooldown', label: 'Cooldown', value: cd, text: `${fmt(cd)}s` });
  const reachKey = ['range', 'radius', 'width'].find((k) => k in s);
  if (reachKey) rows.push({ key: 'size', label: 'Size', value: s[reachKey], text: `${fmt(s[reachKey])}m` });
  const casts = castCount(level);
  rows.push({ key: 'casts', label: 'Casts', value: casts, text: casts > 1 ? 'x2' : 'x1' });
  return rows;
}

/** What a level-up card changes: the rows that differ from `level` to `level + 1`. */
export function cardStats(id, level, instrument, L = SKILL_LEVELS) {
  const before = skillStats(id, level, instrument, L);
  const after = skillStats(id, level + 1, instrument, L);
  return after
    .map((a) => ({ ...a, from: before.find((b) => b.key === a.key) }))
    .filter((a) => a.from && a.from.value !== a.value)
    .map((a) => ({ key: a.key, label: a.label, from: a.from.text, to: a.text }));
}
