// The Hits song: a synthesized loop that grows with the streak (combat/groove.js, +1 per skill cast).
// C - G - Am - F, one bar each, at GROOVE.bpm, so the kid's chords sit on it.
// Layers by Hits (setHits), a new one every 3: 1 faint kick · 3 hats · 6 snare · 9 bass ·
// 12 chord pad · 15 lead arpeggio · 18 bell melody · 21 open hats + drum fill · 24 sub bass +
// doubled lead: the beat comes first, then it grows into a full song. The whole mix also gets
// louder with the streak (faint at 1 Hit, full at 24). Notes are scheduled a little
// ahead on the AudioContext clock; a layer joins or leaves on the next note (within one 8th note).
import { GROOVE } from '../config.js';

const LOOK_AHEAD = 0.15; // s scheduled ahead of the clock
// one bar per chord: bass root (Hz) and the chord's 3 tones (Hz, around middle C)
const BARS = [
  { root: 130.81, tones: [261.63, 329.63, 392.0] }, // C
  { root: 98.0, tones: [246.94, 293.66, 392.0] }, // G
  { root: 110.0, tones: [261.63, 329.63, 440.0] }, // Am
  { root: 87.31, tones: [261.63, 349.23, 440.0] }, // F
];
const ARP = [0, 1, 2, 1, 0, 2, 1, 2]; // lead: chord tone per 8th note, an octave up

export function createMusic(ctx, out, cfg = GROOVE) {
  const beatLen = 60 / cfg.bpm;
  const eighth = beatLen / 2;
  const bus = ctx.createGain();
  bus.gain.value = 0;
  bus.connect(out);
  let origin = null;
  let next = 0; // index of the next 8th note to schedule
  let stage = 0; // 0 silent .. 5 full song (from the Hits count)
  let amp = 0; // mix level from the Hits count: 0.25 at 1 Hit, 1 at 20
  let playing = false;

  // white noise for hats and snare
  const noise = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
  const nd = noise.getChannelData(0);
  for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;

  function env(t, peak, attack, decay, node) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    g.connect(node ?? bus);
    return g;
  }

  function osc(type, freq, t, len, peak, { attack = 0.005, lp = null, detune = 0 } = {}) {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    o.detune.value = detune;
    let dest = env(t, peak, attack, len);
    if (lp) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = lp;
      f.connect(dest);
      dest = f;
    }
    o.connect(dest);
    o.start(t);
    o.stop(t + attack + len + 0.05);
  }

  function kick(t, peak) {
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(140, t);
    o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
    o.connect(env(t, peak, 0.003, 0.22));
    o.start(t);
    o.stop(t + 0.3);
  }

  function hiss(t, peak, len, hp) {
    const s = ctx.createBufferSource();
    s.buffer = noise;
    const f = ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = hp;
    s.connect(f).connect(env(t, peak, 0.002, len));
    s.start(t, Math.random() * 0.3);
    s.stop(t + len + 0.05);
  }

  /** One 8th note: step 0..31 inside the 4-bar loop. */
  function note(step, t) {
    const bar = BARS[Math.floor(step / 8) % 4];
    const inBar = step % 8;
    const onBeat = inBar % 2 === 0;
    if (stage === 0) return; // no streak: silent (no metronome)
    const lastBar = step >= 24; // 4th bar of the loop: room for a fill
    // 1 (1 Hit): kick on every beat
    if (onBeat) kick(t, 0.55 * amp);
    // 2 (3 Hits): closed hats on 8ths
    if (stage >= 2) hiss(t, (onBeat ? 0.08 : 0.05) * amp, 0.04, 8000);
    // 3 (6 Hits): snare on beats 2 and 4
    if (stage >= 3 && (inBar === 2 || inBar === 6)) hiss(t, 0.22 * amp, 0.14, 1500);
    // 4 (9 Hits): bass, 8ths, octave jump on the off-beats
    if (stage >= 4) osc('sawtooth', bar.root * (onBeat ? 1 : 2) / 2, t, eighth * 0.8, 0.14 * amp, { lp: 500 });
    // 5 (12 Hits): chord pad, held for the bar
    if (stage >= 5 && inBar === 0) {
      for (const tone of bar.tones) {
        osc('triangle', tone, t, beatLen * 4 - 0.1, 0.06 * amp, { attack: 0.08, detune: -6 });
        osc('triangle', tone, t, beatLen * 4 - 0.1, 0.06 * amp, { attack: 0.08, detune: 6 });
      }
    }
    // 6 (15 Hits): lead arpeggio
    if (stage >= 6) osc('square', bar.tones[ARP[inBar]] * 2, t, eighth * 0.7, 0.05 * amp, { lp: 3200 });
    // 7 (18 Hits): bell melody on beats 1 and 3, top chord tone two octaves up, long ring
    if (stage >= 7 && (inBar === 0 || inBar === 4)) {
      const tone = bar.tones[inBar === 0 ? 2 : 1] * 4;
      osc('sine', tone, t, beatLen * 1.6, 0.05 * amp, { attack: 0.004 });
      osc('sine', tone * 2.01, t, beatLen * 0.6, 0.015 * amp, { attack: 0.004 }); // bell shimmer
    }
    // 8 (21 Hits): open hat on the off-beats + a snare roll filling the last half bar of the loop
    if (stage >= 8) {
      if (!onBeat) hiss(t, 0.07 * amp, 0.18, 6000);
      if (lastBar && inBar >= 4) {
        hiss(t, 0.16 * amp, 0.08, 1500);
        hiss(t + eighth / 2, 0.12 * amp, 0.06, 1500);
      }
    }
    // 9 (24 Hits): full band: sub bass under the kick, the lead doubled an octave down
    if (stage >= 9) {
      if (onBeat) osc('sine', bar.root / 2, t, beatLen * 0.9, 0.16 * amp, { attack: 0.01 });
      osc('sawtooth', bar.tones[ARP[inBar]], t, eighth * 0.7, 0.03 * amp, { lp: 1800, detune: 7 });
    }
  }

  return {
    /** Start the loop; returns the clock time of beat 0 (the groove's origin). */
    start() {
      origin = ctx.currentTime + 0.1;
      next = 0;
      playing = true;
      bus.gain.setTargetAtTime(1, ctx.currentTime, 0.1);
      return origin;
    },
    get origin() { return origin; },
    /** Hits streak count (groove.hits): a new layer every 3 Hits, louder as it climbs. */
    setHits(h) {
      stage = h <= 0 ? 0 : Math.min(9, 1 + Math.floor(h / 3));
      amp = h <= 0 ? 0 : Math.min(1, 0.25 + 0.75 * (h - 1) / 23);
    },
    /** Per frame. paused: fade out and stop scheduling; the beat grid keeps its place. */
    update(paused) {
      if (origin === null) return;
      const now = ctx.currentTime;
      if (paused !== !playing) {
        playing = !paused;
        bus.gain.setTargetAtTime(playing ? 1 : 0, now, 0.08);
      }
      if (!playing) return;
      next = Math.max(next, Math.ceil((now - origin) / eighth)); // skip notes missed while paused
      while (origin + next * eighth < now + LOOK_AHEAD) {
        note(next % 32, origin + next * eighth);
        next++;
      }
    },
  };
}
