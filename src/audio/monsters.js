// Monster voices and the tension bed's one-shots, as sfx-skill layers that synth.js renders
// (docs/sfx-plan.md section 4.8). The demons swallowed the city's sound, so their voices are made of
// it: throats built from saw/pulse tones through formant band-passes, wet noise, and now and then a
// stolen pentatonic note warbling inside a cry.
//
// Ids: `${prefix}_${act}` with prefix stk (Stalker), muf (Muffler), slg (Sludge), lkr (Leaker),
// wfr (Woofer) and act hurt / call / spawn / die. amb_heart is the heartbeat of the tension bed.

export const MONSTER_PREFIX = { stalker: 'stk', muffler: 'muf', sludge: 'slg', leaker: 'lkr', woofer: 'wfr' };

const curve = (...pts) => pts;

/** A throat: one oscillator per formant, all on the same pitch curve, each through its band-pass. */
function throat({ wave = 'saw', pitch, len, start = 0, env, formants, vibrato, tremolo, gain = 0 }) {
  return formants.map(([hz, q, db]) => ({
    source: { type: 'osc', wave },
    pitch,
    start,
    length: len,
    env,
    filter: { type: 'bandpass', cutoff: hz, q },
    gain_db: gain + db,
    ...(vibrato && { vibrato }),
    ...(tremolo && { tremolo }),
  }));
}

function noise({ color = 'white', len, start = 0, env, type = 'bandpass', cutoff, q = 1, gain = 0, tremolo }) {
  return {
    source: { type: 'noise', color },
    start,
    length: len,
    env,
    filter: { type, cutoff, q },
    gain_db: gain,
    ...(tremolo && { tremolo }),
  };
}

function tone({ wave = 'sine', pitch, len, start = 0, env, gain = 0, filter, vibrato }) {
  return {
    source: { type: 'osc', wave },
    pitch,
    start,
    length: len,
    env,
    gain_db: gain,
    ...(filter && { filter }),
    ...(vibrato && { vibrato }),
  };
}

/** A bubble: a short sine whose pitch rises as it closes (Minnaert, then the neck shrinks). */
const bubble = (start, hz, len = 0.05, gain = 0) =>
  tone({ pitch: curve([0, hz], [len, hz * 1.9, 'exp']), len, start, env: { attack: 0.002, decay: len }, gain });

const decay = (attack, d, hold = 0) => ({ attack, hold, decay: d });

// ------------------------------------------------------------------- Stalker: small, eyeless, all mouth
function stalker() {
  return [
    {
      // hurt: a short squeal that chokes, pitch up then falling, rough at 38 Hz
      id: 'stk_hurt',
      layers: [
        ...throat({
          pitch: curve([0, 620], [0.04, 1150, 'exp'], [0.2, 420, 'exp']),
          len: 0.22,
          env: curve([0, 0], [0.008, 1], [0.08, 0.7], [0.22, 0]),
          formants: [[1300, 5, 0], [2700, 7, -3], [3900, 9, -9]],
          tremolo: { rate_hz: 38, depth: 0.55 },
        }),
        noise({ len: 0.03, env: decay(0.001, 0.03), cutoff: 3500, q: 1.5, gain: -4 }),
      ],
      chain: { saturation: { drive: 0.35, mix: 0.4 } },
      vary: { pitch_cents: 180, time_pct: 10 },
      trim_db: -8,
    },
    {
      // call: wet chitter from the round mouth, a breath in, and a stolen note warbling far inside it
      id: 'stk_call',
      layers: [
        ...throat({
          wave: 'square',
          pitch: curve([0, 380], [0.18, 520, 'exp'], [0.42, 300, 'exp']),
          len: 0.42,
          start: 0.08,
          env: curve([0, 0], [0.03, 1], [0.3, 0.6], [0.42, 0]),
          formants: [[1900, 6, 0], [3100, 8, -5]],
          tremolo: { rate_hz: 26, depth: 0.9 },
        }),
        noise({ len: 0.16, env: curve([0, 0], [0.12, 1, 'cos'], [0.16, 0]), cutoff: curve([0, 700], [0.16, 2600, 'exp']), q: 2.5, gain: -6 }),
        tone({ wave: 'triangle', pitch: 392, start: 0.12, len: 0.38, env: curve([0, 0], [0.1, 1], [0.38, 0]),
          gain: -16, vibrato: { rate_hz: 9, depth_cents: 70 } }),
      ],
      vary: { pitch_cents: 220, time_pct: 14 },
      trim_db: -13,
    },
    {
      // spawn: crawling out of the ground, a gasp up then a gulp
      id: 'stk_spawn',
      layers: [
        noise({ color: 'pink', len: 0.3, env: curve([0, 0], [0.26, 1, 'cos'], [0.3, 0]), cutoff: curve([0, 400], [0.3, 2200, 'exp']), q: 3 }),
        tone({ pitch: curve([0, 240], [0.08, 90, 'exp']), start: 0.29, len: 0.09, env: decay(0.002, 0.08), gain: -2 }),
      ],
      vary: { pitch_cents: 150, time_pct: 12 },
      trim_db: -15,
    },
    {
      // die: the squeal cut off as the stolen notes spill out (enemy_burst plays over it)
      id: 'stk_die',
      layers: [
        ...throat({
          pitch: curve([0, 1000], [0.12, 260, 'exp']),
          len: 0.13,
          env: curve([0, 0], [0.005, 1], [0.13, 0]),
          formants: [[1200, 5, 0], [2500, 7, -4]],
        }),
      ],
      vary: { pitch_cents: 160 },
      trim_db: -12,
    },
  ];
}

// ------------------------------------------------------------------- Muffler: a giant felt cocoon
function muffler() {
  const felt = (hz) => ({ type: 'lowpass', cutoff: hz, q: 0.7 });
  return [
    {
      // hurt: a grunt through layers of felt, chest first
      id: 'muf_hurt',
      layers: [
        ...throat({
          pitch: curve([0, 95], [0.06, 110, 'exp'], [0.38, 72, 'exp']),
          len: 0.4,
          env: curve([0, 0], [0.02, 1], [0.12, 0.8], [0.4, 0]),
          formants: [[320, 4, 0], [720, 5, -5]],
          tremolo: { rate_hz: 11, depth: 0.3 },
        }),
        noise({ color: 'brown', len: 0.3, env: decay(0.01, 0.28), type: 'lowpass', cutoff: 500, gain: -6 }),
        tone({ pitch: curve([0, 70], [0.3, 50, 'exp']), len: 0.3, env: decay(0.01, 0.28), gain: -4, filter: felt(200) }),
      ],
      chain: { saturation: { drive: 0.4, mix: 0.45 } },
      vary: { pitch_cents: 120, time_pct: 10 },
      trim_db: -6,
    },
    {
      // call: a long groan that never opens its mouth, the formant crawling "oo" to "ah" and back
      id: 'muf_call',
      layers: [
        ...throat({
          pitch: curve([0, 58], [0.5, 74, 'exp'], [1.6, 52, 'exp']),
          len: 1.6,
          env: curve([0, 0], [0.35, 1, 'cos'], [1.1, 0.8], [1.6, 0, 'cos']),
          formants: [
            [curve([0, 260], [0.7, 520, 'exp'], [1.6, 280, 'exp']), 4, 0],
            [curve([0, 600], [0.7, 950, 'exp'], [1.6, 620, 'exp']), 5, -6],
          ],
          vibrato: { rate_hz: 3.2, depth_cents: 35 },
          tremolo: { rate_hz: 6.5, depth: 0.35 },
        }),
        tone({ pitch: curve([0, 58], [0.5, 74, 'exp'], [1.6, 52, 'exp']), len: 1.6,
          env: curve([0, 0], [0.4, 1, 'cos'], [1.6, 0, 'cos']), gain: -6 }),
        noise({ color: 'brown', len: 1.4, start: 0.1, env: curve([0, 0], [0.6, 1, 'cos'], [1.4, 0, 'cos']), type: 'lowpass', cutoff: 380, gain: -10 }),
      ],
      vary: { pitch_cents: 140, time_pct: 15 },
      trim_db: -10,
    },
    {
      // spawn: a deep breath swelling as it rises
      id: 'muf_spawn',
      layers: [
        noise({ color: 'brown', len: 0.9, env: curve([0, 0], [0.8, 1, 'cos'], [0.9, 0]), type: 'lowpass', cutoff: curve([0, 150], [0.9, 600, 'exp']) }),
        ...throat({ pitch: curve([0, 50], [0.9, 66, 'exp']), len: 0.9, env: curve([0, 0], [0.7, 1], [0.9, 0]), formants: [[300, 4, -4]] }),
      ],
      vary: { pitch_cents: 100 },
      trim_db: -10,
    },
    {
      // die: the groan collapses, a long out-breath, the felt sagging
      id: 'muf_die',
      layers: [
        ...throat({
          pitch: curve([0, 90], [1.1, 38, 'exp']),
          len: 1.1,
          env: curve([0, 0], [0.04, 1], [0.5, 0.6], [1.1, 0, 'cos']),
          formants: [[curve([0, 520], [1.1, 240, 'exp']), 4, 0], [800, 5, -7]],
          tremolo: { rate_hz: 5, depth: 0.4 },
        }),
        noise({ color: 'pink', len: 1.2, env: curve([0, 0], [0.1, 1], [1.2, 0, 'cos']), type: 'lowpass', cutoff: curve([0, 1200], [1.2, 250, 'exp']), gain: -6 }),
      ],
      vary: { pitch_cents: 100 },
      trim_db: -7,
    },
  ];
}

// ------------------------------------------------------------------- Sludge: sewer mud that lives
function sludge() {
  return [
    {
      // hurt: a squelch, a slap of mud, bubbles bursting out of the wound
      id: 'slg_hurt',
      layers: [
        noise({ color: 'pink', len: 0.16, env: decay(0.002, 0.15), cutoff: curve([0, 1800], [0.16, 260, 'exp']), q: 2.5 }),
        tone({ pitch: curve([0, 160], [0.1, 70, 'exp']), len: 0.12, env: decay(0.002, 0.1), gain: -3 }),
        bubble(0.03, 420), bubble(0.07, 610, 0.04, -3), bubble(0.11, 350, 0.06, -5),
      ],
      vary: { pitch_cents: 200, time_pct: 15 },
      trim_db: -8,
    },
    {
      // call: a gurgle from deep inside, a throat drowning in mud
      id: 'slg_call',
      layers: [
        ...throat({
          pitch: curve([0, 72], [0.8, 60, 'exp']),
          len: 0.8,
          env: curve([0, 0], [0.15, 1, 'cos'], [0.8, 0, 'cos']),
          formants: [[240, 3, 0], [520, 4, -6]],
          tremolo: { rate_hz: 13, depth: 0.7 },
        }),
        bubble(0.1, 300, 0.06, -2), bubble(0.22, 470, 0.05, -4), bubble(0.31, 380, 0.05, -3),
        bubble(0.45, 560, 0.04, -6), bubble(0.58, 330, 0.07, -3), bubble(0.7, 420, 0.05, -6),
      ],
      vary: { pitch_cents: 180, time_pct: 20 },
      trim_db: -12,
    },
    {
      // spawn: crawling out of a drain
      id: 'slg_spawn',
      layers: [
        noise({ color: 'brown', len: 0.6, env: curve([0, 0], [0.4, 1, 'cos'], [0.6, 0]), type: 'lowpass', cutoff: 700 }),
        bubble(0.15, 260, 0.08), bubble(0.32, 340, 0.06, -3), bubble(0.47, 300, 0.07, -2),
      ],
      vary: { pitch_cents: 150 },
      trim_db: -12,
    },
    {
      // die: the blob gives way, a wet slump
      id: 'slg_die',
      layers: [
        noise({ color: 'pink', len: 0.45, env: decay(0.003, 0.42), cutoff: curve([0, 1400], [0.45, 180, 'exp']), q: 1.5 }),
        tone({ pitch: curve([0, 120], [0.35, 45, 'exp']), len: 0.38, env: decay(0.003, 0.35), gain: -2 }),
        bubble(0.05, 500, 0.04, -4), bubble(0.12, 380, 0.05, -5), bubble(0.2, 290, 0.07, -6),
      ],
      vary: { pitch_cents: 150 },
      trim_db: -9,
    },
    {
      // spit: a wad of mud thrown (for Sludge's ranged attack)
      id: 'slg_spit',
      layers: [
        noise({ len: 0.09, env: decay(0.001, 0.08), cutoff: curve([0, 900], [0.09, 2600, 'exp']), q: 2 }),
        tone({ pitch: curve([0, 200], [0.06, 420, 'exp']), len: 0.07, env: decay(0.001, 0.06), gain: -3 }),
      ],
      vary: { pitch_cents: 150 },
      trim_db: -10,
    },
  ];
}

// ------------------------------------------------------------------- Leaker: a toxic chemical barrel
function leaker() {
  const steel = (hz, len, gain = 0, start = 0) => ({
    source: { type: 'modal', shape: 'bar', modes: 6, t_d: 40, hardness: 0.7 },
    pitch: hz,
    start,
    length: len,
    gain_db: gain,
  });
  return [
    {
      // hurt: the barrel dents, chemical hisses out of the hole
      id: 'lkr_hurt',
      layers: [
        steel(180, 0.5),
        steel(263, 0.4, -6, 0.004),
        noise({ len: 0.35, start: 0.01, env: decay(0.005, 0.33), type: 'highpass', cutoff: 3500, gain: -6 }),
      ],
      vary: { pitch_cents: 120 },
      trim_db: -8,
    },
    {
      // call: a hissing leak, a drip, the barrel sloshing
      id: 'lkr_call',
      layers: [
        noise({ len: 0.9, env: curve([0, 0], [0.1, 1], [0.7, 0.7], [0.9, 0]), cutoff: 5000, q: 3, gain: -2,
          tremolo: { rate_hz: 5, depth: 0.4 } }),
        bubble(0.55, 900, 0.03, -2),
        tone({ pitch: curve([0, 110], [0.5, 95, 'exp']), start: 0.2, len: 0.5, env: curve([0, 0], [0.2, 1, 'cos'], [0.5, 0, 'cos']), gain: -8 }),
      ],
      vary: { pitch_cents: 150, time_pct: 15 },
      trim_db: -14,
    },
    {
      id: 'lkr_spawn',
      layers: [steel(150, 0.6), noise({ len: 0.5, start: 0.05, env: decay(0.02, 0.45), type: 'highpass', cutoff: 4000, gain: -8 })],
      vary: { pitch_cents: 100 },
      trim_db: -12,
    },
    {
      // die: the barrel bursts and empties
      id: 'lkr_die',
      layers: [
        steel(140, 0.8), steel(203, 0.6, -5, 0.1),
        noise({ len: 1.0, env: curve([0, 0], [0.02, 1], [1.0, 0, 'cos']), type: 'highpass', cutoff: curve([0, 2500], [1, 6000, 'exp']), gain: -4 }),
      ],
      vary: { pitch_cents: 100 },
      trim_db: -8,
    },
  ];
}

// ------------------------------------------------------------------- Woofer: a stage speaker of toxic smoke
function woofer() {
  const blown = { saturation: { drive: 0.9, mix: 0.8 } };
  return [
    {
      // hurt: the cone bottoms out, a blown-speaker cough
      id: 'wfr_hurt',
      layers: [
        tone({ wave: 'square', pitch: curve([0, 70], [0.2, 38, 'exp']), len: 0.22, env: decay(0.003, 0.2), filter: { type: 'lowpass', cutoff: 900, q: 1 } }),
        noise({ len: 0.18, env: decay(0.001, 0.16), cutoff: 1800, q: 1, gain: -6, tremolo: { rate_hz: 45, depth: 0.9 } }),
      ],
      chain: blown,
      vary: { pitch_cents: 120 },
      trim_db: -8,
    },
    {
      // call: the city's last radio voice, a distorted bass syllable with no words in it
      id: 'wfr_call',
      layers: [
        ...throat({
          pitch: curve([0, 55], [0.3, 82, 'exp'], [0.9, 49, 'exp']),
          len: 0.9,
          env: curve([0, 0], [0.05, 1], [0.7, 0.8], [0.9, 0]),
          formants: [[curve([0, 400], [0.4, 750, 'exp'], [0.9, 380, 'exp']), 4, 0], [1200, 6, -6]],
          tremolo: { rate_hz: 9, depth: 0.5 },
        }),
      ],
      chain: blown,
      vary: { pitch_cents: 140, time_pct: 12 },
      trim_db: -12,
    },
    {
      id: 'wfr_spawn',
      layers: [
        tone({ wave: 'square', pitch: 50, len: 0.5, env: curve([0, 0], [0.02, 1], [0.5, 0]), filter: { type: 'lowpass', cutoff: 400 } }),
        noise({ len: 0.6, env: curve([0, 0], [0.1, 1], [0.6, 0]), type: 'highpass', cutoff: 2500, gain: -10 }),
      ],
      chain: blown,
      trim_db: -12,
    },
    {
      id: 'wfr_die',
      layers: [
        tone({ wave: 'square', pitch: curve([0, 90], [0.9, 25, 'exp']), len: 0.9, env: curve([0, 0], [0.01, 1], [0.9, 0, 'cos']), filter: { type: 'lowpass', cutoff: 1100 } }),
        noise({ len: 0.5, env: decay(0.001, 0.45), cutoff: 1500, q: 1, gain: -5, tremolo: { rate_hz: 30, depth: 0.9 } }),
      ],
      chain: blown,
      trim_db: -8,
    },
  ];
}

// ------------------------------------------------------------------- tension bed one-shots
function ambience() {
  const thump = (start, hz, gain = 0) =>
    tone({ pitch: curve([0, hz * 1.6], [0.05, hz, 'exp']), start, len: 0.16, env: decay(0.004, 0.14), gain,
      filter: { type: 'lowpass', cutoff: 160 } });
  return [
    {
      // heartbeat: lub-dub, saturated so laptop speakers hear its harmonics
      id: 'amb_heart',
      layers: [thump(0, 58), thump(0.2, 52, -4)],
      chain: { saturation: { drive: 0.3, mix: 0.4 } },
      variants: 2,
      trim_db: -14,
    },
  ];
}

export function monsterSounds() {
  return [...stalker(), ...muffler(), ...sludge(), ...leaker(), ...woofer(), ...ambience()];
}
