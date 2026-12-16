// Guitar beats as Karplus-Strong strings (synth.js `pluck`), in the same layer format as sounds.json.
// 4 chords x 2 strum directions (d = down, u = up) x 2 strengths (f = full, s = soft, for held repeats).
// Designed here rather than in sfx-skill, which has no plucked-string source (docs/sfx-plan.md, step 4).

const VOICING = {
  C: [48, 52, 55, 60, 64],
  G: [43, 47, 50, 55, 59, 67],
  Am: [45, 52, 57, 60, 64],
  F: [41, 48, 53, 57, 60, 65],
};
const LEN = 1.5;
const hz = (m) => 440 * 2 ** ((m - 69) / 12);

function strum(chord, dir, strength) {
  const up = dir === 'u';
  const soft = strength === 's';
  let notes = VOICING[chord];
  if (up) notes = notes.slice(notes.length > 5 ? 2 : 1).reverse(); // an up-strum misses the low strings
  const gap = up ? 0.009 : 0.013;
  const layers = [];
  notes.forEach((m, i) => {
    const t = i * gap;
    layers.push({
      source: {
        type: 'pluck',
        velocity: soft ? 0.6 : 1,
        bright: (up ? 0.75 : 0.55) - (soft ? 0.2 : 0),
        t60: 3.4 - (1.8 * (m - 40)) / 28, // low strings ring longer
        pick: up ? 0.1 : 0.14,
      },
      start: t,
      length: LEN,
      pitch: hz(m),
      gain_db: (m < 50 ? -1.5 : 0) - i * (up ? 0 : 0.4), // a down-strum leans on its first strings
    });
    layers.push({
      source: { type: 'noise', color: 'white' },
      start: t,
      length: 0.005,
      filter: { type: 'highpass', cutoff: 3000 },
      env: { attack: 0.0004, decay: 0.0046 },
      gain_db: soft ? -34 : -24,
    });
  });
  // the wooden box under the strings
  layers.push({
    source: { type: 'modal', material: 'wood', ratios: [1, 2.07, 3.3, 4.6], hardness: soft ? 0.25 : 0.4 },
    start: 0,
    length: 0.3,
    pitch: 108,
    gain_db: -16,
  });
  return {
    id: `gtr_${chord.toLowerCase()}_${dir}${strength}`,
    category: 'magic',
    variants: 3,
    trim_db: -3 + (up ? -1.5 : 0) + (soft ? -4 : 0),
    vary: { pitch_cents: 4, time_pct: 8, gain_db: 1 },
    layers,
  };
}

/** All 16 guitar beat sounds. */
export function guitarSounds() {
  const out = [];
  for (const c of Object.keys(VOICING)) for (const d of ['d', 'u']) for (const s of ['f', 's']) out.push(strum(c, d, s));
  return out;
}
