// Game audio: synthesizes every sound of sounds.json (and the Karplus-Strong guitars of guitar.js) in
// the browser (synth.js), then plays them on game events through one AudioContext (docs/sfx-plan.md).
//
// Signal flow:
//   voices ─► sfxBus ─► dome low-pass ─► duck ─► master ─► limiter ─► out
//          └► reverbSend ─► domeSend ─► zone reverb ─► duck
//   world bed + far-off events ─► worldBus (silent in a Muffler dome) ─► duck
//   heroBus (finale, flute that pierces the dome) ─► master   (escapes both the dome and the duck)
//   tension bed + heartbeat ─► tensionBus ─► duck   (stays on inside a dome: the pressure never lets go)
import { Vector3 } from 'three';
import project from './sounds.json';
import { renderSound, level } from './synth.js';
import { guitarSounds } from './guitar.js';
import { monsterSounds, MONSTER_PREFIX } from './monsters.js';
import { createMusic } from './music.js';
import { SKILLS, ENEMIES, NORMAL_ATTACKS, GROOVE, CHARGE } from '../config.js';
import { VOICE } from '../world/story.js';

const PREFIX = { guitar: 'gtr', drum: 'drm', flute: 'flt' };

// Zone reverb (docs/sfx-plan.md section 6): decay s (to -60 dB), pre-delay s, damping Hz, send.
// Room tone: brown-noise bed low-pass Hz, level, and an optional mains-like hum (Hz).
// tension: how far the tension bed may rise in the zone (docs/sfx-plan.md 4.9).
const ZONE = {
  tutorial: { decay: 0.6, pre: 0.005, damp: 6000, send: 0.18, bedHz: 180, bed: 0.010, hum: 60, far: false, tension: 0.3 },
  stage1: { decay: 2.8, pre: 0.04, damp: 5000, send: 0.32, bedHz: 150, bed: 0.022, far: true, tension: 0.8 },
  stage2: { decay: 3.5, pre: 0.02, damp: 3200, send: 0.36, bedHz: 90, bed: 0.026, hum: 50, far: true, tension: 1 },
  stage3: { decay: 2.2, pre: 0.06, damp: 5500, send: 0.3, bedHz: 250, bed: 0.022, far: true, tension: 0.9 },
  theater: { decay: 4.0, pre: 0.03, damp: 4500, send: 0.34, bedHz: 120, bed: 0.006, far: false, tension: 0.6 },
};
const MAX_VOICES = 6; // per sound id
// Many enemies can be hit in one frame: at most `max` plays of a sound per `win` seconds.
const THROTTLE = {
  hit_spark: { win: 0.03, max: 3 },
  hit_spark_heavy: { win: 0.03, max: 2 },
  stun_ring: { win: 0.08, max: 1 },
  enemy_burst: { win: 0.04, max: 3 },
  enemy_burst_big: { win: 0.1, max: 1 },
  amb_heart: { win: 0.25, max: 1 },
  // combo elements: support sounds under the instruments, a crowd of them thins out
  elem_zap: { win: 0.05, max: 2 },
  elem_chill: { win: 0.05, max: 2 },
  elem_crack: { win: 0.08, max: 1 },
  elem_pulse: { win: 0.1, max: 1 },
  elem_freeze: { win: 0.1, max: 1 },
  elem_shatter: { win: 0.06, max: 2 },
};
// stacks of cold climb E6 -> A6 -> B6 (in the music's A minor)
const CHILL_RATE = [1, 1, 2 ** (5 / 12), 2 ** (7 / 12)];
for (const p of Object.values(MONSTER_PREFIX)) { // a swarm hit at once: a couple of cries, not twenty
  THROTTLE[`${p}_hurt`] = { win: 0.08, max: 2 };
  THROTTLE[`${p}_die`] = { win: 0.06, max: 2 };
  THROTTLE[`${p}_spawn`] = { win: 0.2, max: 1 };
  THROTTLE[`${p}_call`] = { win: 0.35, max: 1 };
}
const EXIT_HUM_RANGE = 45; // m: the exit's hum is heard from here (docs/sfx-plan.md 4.5)
const EXIT_REVEAL_DIST = 25; // m: light breaks through the fog (design doc)
const PICKUP_CHAIN = 0.6; // s: Song pickups closer than this climb the pentatonic steps
const PICKUP_STEPS = 6;
const KILL_CHAIN = 1.2; // s: kills closer than this climb enemy_burst_1..8
const KILL_STEPS = 8;
const MULTI_KILL = 3; // kills by one attack
const FAR_EVENTS = ['dist_creak', 'dist_debris', 'dist_bang', 'dist_gust'];
const DOME_RADIUS = ENEMIES.muffler.domeRadius;
const CALL_RANGE = 20; // m: monsters further away do not call
// Player sounds the demons swallowed: heard now and then reversed, slowed and dull, far off.
// Monster voices from FSD50K CC0 recordings (sfx/monsters_real.py, exported to public/sfx/monsters).
// They replace the synthesized ones of monsters.js when the files are there (approved by the
// organisers, 16 Dec). Delete public/sfx/monsters (or add ?synthmonsters) and the game falls back to
// synthesis with no code change.
const RECORDED_DIR = `${import.meta.env.BASE_URL}sfx/monsters/`;
// Background track (the team's pick, public/sfx/music): looped quietly under everything, with a
// crossfade over its own fade-in and fade-out. Royalty-free, approved by the organisers.
// Without the file the synthesized tension bed plays alone.
const BG_TRACK = `${import.meta.env.BASE_URL}sfx/music/arpmedia-dark-tension-569513.mp3`;
const BG_FADE = 6; // s of overlap between one pass and the next
const BG_GAIN = 0.32; // quiet: about -33 LUFS against one-shots near -16 dB
const STOLEN = ['gtr_c_df', 'gtr_am_df', 'flt_g', 'flt_f', 'drm_c', 'combo_wave'];

/** Synthetic stereo impulse response: decaying noise, darker as it fades. */
function makeImpulse(ctx, { decay, pre, damp }) {
  const sr = ctx.sampleRate;
  const len = Math.ceil((pre + decay) * sr);
  const ir = ctx.createBuffer(2, len, sr);
  const k = Math.log(1000) / decay; // -60 dB at `decay`
  for (let c = 0; c < 2; c++) {
    const d = ir.getChannelData(c);
    let lp = 0;
    for (let i = Math.floor(pre * sr); i < len; i++) {
      const t = i / sr - pre;
      // one-pole low-pass whose cut-off falls over the tail (air and walls take the highs first)
      const fc = damp * Math.exp(-t * 1.2) + 300;
      const alpha = 1 - Math.exp((-2 * Math.PI * fc) / sr);
      lp += alpha * (Math.random() * 2 - 1 - lp);
      d[i] = lp * Math.exp(-k * t);
    }
  }
  return ir;
}

function noiseLoop(ctx, brown) {
  const buf = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate);
  const d = buf.getChannelData(0);
  let b = 0;
  for (let i = 0; i < d.length; i++) {
    const w = Math.random() * 2 - 1;
    b = brown ? (b + 0.02 * w) / 1.02 : w;
    d[i] = brown ? b * 3.5 : w;
  }
  const n = ctx.createBufferSource();
  n.buffer = buf;
  n.loop = true;
  n.start();
  return n;
}

/** The exit's hum: "the world's last sound" — a soft C2+G2 drone, a slowly beating C3 and air. */
function makeHum(ctx, out) {
  const g = ctx.createGain();
  g.gain.value = 0;
  for (const [f, a] of [[65.41, 1], [98.0, 0.6], [130.81, 0.35], [131.01, 0.35]]) { // 0.2 Hz beat on C3
    const o = ctx.createOscillator();
    o.frequency.value = f;
    const og = ctx.createGain();
    og.gain.value = a;
    o.connect(og).connect(g);
    o.start();
  }
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 380;
  const ng = ctx.createGain();
  ng.gain.value = 0.25;
  noiseLoop(ctx, false).connect(lp).connect(ng).connect(g);
  g.connect(out);
  return g;
}

/** The dead city's room tone: brown noise, slow gusts, and a faint hum in some rooms. */
function makeBed(ctx, out) {
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  const gust = ctx.createGain(); // level wanders with two slow LFOs
  gust.gain.value = 0.75;
  for (const [rate, depth] of [[0.07, 0.18], [0.19, 0.08]]) {
    const lfo = ctx.createOscillator();
    lfo.frequency.value = rate;
    const amt = ctx.createGain();
    amt.gain.value = depth;
    lfo.connect(amt).connect(gust.gain);
    lfo.start();
  }
  const level = ctx.createGain();
  level.gain.value = 0;
  noiseLoop(ctx, true).connect(lp).connect(gust).connect(level);
  const hum = ctx.createOscillator();
  const humGain = ctx.createGain();
  humGain.gain.value = 0;
  const hum2 = ctx.createOscillator(); // a second harmonic, so laptop speakers hint at it
  const hum2Gain = ctx.createGain();
  hum2Gain.gain.value = 0;
  hum.connect(humGain).connect(level);
  hum2.connect(hum2Gain).connect(level);
  hum.start();
  hum2.start();
  level.connect(out);
  return {
    set(z, t) {
      lp.frequency.setTargetAtTime(z.bedHz, t, 0.3);
      level.gain.setTargetAtTime(z.bed, t, 0.8);
      hum.frequency.value = z.hum || 50;
      hum2.frequency.value = (z.hum || 50) * 3;
      humGain.gain.setTargetAtTime(z.hum ? 0.35 : 0, t, 0.5);
      hum2Gain.gain.setTargetAtTime(z.hum ? 0.12 : 0, t, 0.5);
    },
  };
}

/**
 * The tension bed: what the city sounds like with something hunting in it. Quiet, and it rises with
 * `intensity` (0..1): a C pedal so the player's chords still sit on it, a slow 0.4 Hz beating in the
 * low end, the city breathing (band-passed noise swelling at 0.11 Hz), and at high intensity a
 * tritone above (F#, against the C) made rough by a 47 Hz flutter, the range the ear hears as alarm.
 */
function makeTension(ctx, out) {
  const osc = (type, f) => {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = f;
    o.start();
    return o;
  };
  const gain = (v = 0) => {
    const g = ctx.createGain();
    g.gain.value = v;
    return g;
  };
  // low pedal: two saws on C2 a little apart, a sine on C1, all dark
  const low = gain();
  const lowLp = ctx.createBiquadFilter();
  lowLp.type = 'lowpass';
  lowLp.frequency.value = 180;
  lowLp.Q.value = 2;
  osc('sawtooth', 65.41).connect(lowLp);
  osc('sawtooth', 65.81).connect(lowLp);
  lowLp.connect(low);
  const sub = gain(0.8);
  osc('sine', 32.7).connect(sub).connect(low);
  // the city breathing
  const breath = gain();
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = 420;
  bp.Q.value = 1.4;
  const swell = gain(0.55);
  const lfo = osc('sine', 0.11);
  const lfoAmt = gain(0.45);
  lfo.connect(lfoAmt).connect(swell.gain);
  noiseLoop(ctx, false).connect(bp).connect(swell).connect(breath);
  // the tritone, rough
  const high = gain();
  const rough = gain(0.6);
  const flutter = osc('sine', 47);
  const flutterAmt = gain(0);
  flutter.connect(flutterAmt).connect(rough.gain);
  for (const [f, a] of [[739.99, 1], [745.6, 0.8], [1479.98, 0.25]]) osc('sine', f).connect(gain(a)).connect(rough);
  rough.connect(high);
  for (const g of [low, breath, high]) g.connect(out);
  return {
    /** `track`: the background track is playing, so the pedal and the breath step aside for it. */
    set(i, scale, t, track = false) {
      const k = i * scale;
      const bed = track ? 0 : 1;
      low.gain.setTargetAtTime(bed * scale * (0.05 + 0.07 * k), t, 0.6);
      lowLp.frequency.setTargetAtTime(140 + 160 * k, t, 0.6);
      breath.gain.setTargetAtTime(bed * scale * (0.02 + 0.05 * k), t, 0.8);
      lfo.frequency.setTargetAtTime(0.11 + 0.2 * k, t, 1);
      high.gain.setTargetAtTime(0.012 * Math.max(0, k - 0.35) ** 1.5, t, 0.5);
      flutterAmt.gain.setTargetAtTime(0.4 * k, t, 0.5);
    },
  };
}

export function createAudio(events) {
  let ctx = null;
  let master, duck, musicBus, fxVol, heroVol, sfxBus, heroBus, worldBus, tensionBus, domeLp, domeGain, domeSend, reverb, reverbSend, hum, bed, tension;
  let zone = 'stage1';
  let music = null;
  const vol = { music: 1, sfx: 1 };
  // guitar.js replaces sounds.json's saw-based guitar beats (gtr_c, gtr_g, gtr_am, gtr_f)
  const sounds = [
    ...guitarSounds(),
    ...project.sounds.filter((s) => !/^gtr_(c|g|am|f)$/.test(s.id)),
    ...fluteLegato(),
    ...monsterSounds(),
  ];
  const buffers = new Map(); // id -> AudioBuffer[]
  const lastVariant = new Map();
  const voices = new Map(); // id -> active sources
  const throttle = new Map(); // id -> { t, n }
  let lastChord = 'C';
  let strumDown = true; // guitar beats alternate down- and up-strums
  let leftHand = true; // drum beats alternate hands
  let lastAttack = -10;
  let pickupStep = 0, lastPickup = -10;
  let killStep = 0, lastKill = -10;
  const killsByAttack = new Map(); // attackId -> kills
  let nextFar = 0;
  let nextStolen = 0;
  let nextCall = 0;
  let nextHeart = 0;
  let bgBuffer = null, bgGain = null, bgNext = 0; // background track loop
  let intensity = 0; // the tension bed's level, 0..1
  let forcedIntensity = null; // dev panel override
  let lastUpdate = 0;
  const callAt = new WeakMap(); // enemy -> earliest time it may call again
  let forcedDome = null; // dev panel override
  let inDome = false;
  const view = { camera: null, pos: null };
  const prev = { dashing: false, dashCd: 0, shield: false, exitNear: false, exit: null };
  const v3 = new Vector3();

  /** Flute beats without their chiff: a held arrow plays legato. */
  function fluteLegato() {
    return project.sounds
      .filter((s) => /^flt_(c|g|am|f)$/.test(s.id))
      .map((s) => ({
        ...s,
        id: `${s.id}_legato`,
        trim_db: (s.trim_db ?? 0) - 2,
        layers: s.layers.filter((L) => !(L.source.type === 'noise' && L.start === 0 && L.length <= 0.05)),
      }));
  }

  // Synthesize every sound once, in the background (OfflineAudioContext needs no user gesture).
  const ready = (async () => {
    const t = performance.now();
    for (const s of sounds) buffers.set(s.id, await renderSound(s, project));
    await loadRecorded();
    try {
      const r = await fetch(BG_TRACK);
      if (r.ok) bgBuffer = await new OfflineAudioContext(2, 1, 44100).decodeAudioData(await r.arrayBuffer());
    } catch (err) {
      console.warn('[audio] background track not loaded', err);
    }
    for (const id of STOLEN) {
      const src = buffers.get(id)?.[0];
      if (!src) continue;
      const rev = new AudioBuffer({ length: src.length, numberOfChannels: 1, sampleRate: src.sampleRate });
      rev.copyToChannel(src.getChannelData(0).slice().reverse(), 0);
      buffers.set(`stolen_${id}`, [rev]);
    }
    console.info(`[audio] ${buffers.size} sounds synthesized in ${Math.round(performance.now() - t)} ms`);
  })();

  let recordedIds = [];
  async function loadRecorded() {
    if (new URLSearchParams(location.search).has('synthmonsters')) return;
    let manifest;
    try {
      const r = await fetch(`${RECORDED_DIR}manifest.json`);
      if (!r.ok) return;
      manifest = await r.json();
    } catch {
      return;
    }
    const dec = new OfflineAudioContext(1, 1, 48000);
    await Promise.all(manifest.sounds.map(async (s) => {
      try {
        const set = await Promise.all(s.files.map(async (f) => {
          const data = await (await fetch(RECORDED_DIR + f.path)).arrayBuffer();
          // level like the synthesized set (synth.js), so both sit at the same loudness
          return level(await dec.decodeAudioData(data), -16, s.trim_db ?? 0);
        }));
        buffers.set(s.id, set);
        recordedIds.push(s.id);
      } catch (err) {
        console.warn(`[audio] recorded ${s.id} failed, keeping the synthesized one`, err);
      }
    }));
    console.info(`[audio] ${recordedIds.length} monster sounds from recordings (FSD50K CC0)`);
  }

  function ensureContext() {
    if (ctx) return ctx;
    ctx = new AudioContext({ latencyHint: 'interactive' });
    queueMicrotask(loadVoice); // narrator lines decode in the background
    master = ctx.createGain();
    master.gain.value = 0.9;
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -6;
    limiter.knee.value = 6;
    limiter.ratio.value = 8;
    limiter.attack.value = 0.002;
    limiter.release.value = 0.15;
    master.connect(limiter).connect(ctx.destination);
    duck = ctx.createGain(); // "the silence bites": the mix dips when the kid is hurt, and under the finale
    duck.connect(master);
    // settings volume (setVolume): music + background track on one bus, everything else on another
    musicBus = ctx.createGain();
    musicBus.gain.value = vol.music;
    musicBus.connect(duck);
    fxVol = ctx.createGain();
    fxVol.gain.value = vol.sfx;
    fxVol.connect(duck);
    heroVol = ctx.createGain();
    heroVol.gain.value = vol.sfx;
    heroVol.connect(master);
    domeLp = ctx.createBiquadFilter();
    domeLp.type = 'lowpass';
    domeLp.frequency.value = 20000;
    domeGain = ctx.createGain();
    domeLp.connect(domeGain).connect(fxVol);
    sfxBus = ctx.createGain();
    sfxBus.connect(domeLp);
    heroBus = ctx.createGain();
    heroBus.connect(heroVol);
    worldBus = ctx.createGain();
    worldBus.connect(fxVol);
    tensionBus = ctx.createGain();
    tensionBus.connect(fxVol);
    reverb = ctx.createConvolver();
    reverbSend = ctx.createGain();
    domeSend = ctx.createGain();
    reverbSend.connect(domeSend).connect(reverb).connect(fxVol);
    hum = makeHum(ctx, sfxBus);
    bed = makeBed(ctx, worldBus);
    tension = makeTension(ctx, tensionBus);
    music = createMusic(ctx, musicBus); // the Hits song (combat/groove.js keeps time with it)
    music.start();
    applyZone();
    return ctx;
  }

  function applyZone() {
    if (!ctx) return;
    const z = ZONE[zone] ?? ZONE.stage1;
    reverb.buffer = makeImpulse(ctx, z);
    reverbSend.gain.setTargetAtTime(z.send, ctx.currentTime, 0.05);
    bed.set(z, ctx.currentTime);
    nextFar = ctx.currentTime + 6 + Math.random() * 8;
    nextStolen = ctx.currentTime + 14 + Math.random() * 12;
  }

  // Browsers start audio only after a user gesture: the first key press (design doc risk list).
  const unlock = () => {
    ensureContext();
    if (ctx.state === 'suspended') ctx.resume();
  };
  window.addEventListener('keydown', unlock, { capture: true });
  window.addEventListener('pointerdown', unlock, { capture: true });

  const live = () => ctx && ctx.state === 'running';

  /** Where a sound at a world position sits: pan from its place on screen, gain and air loss from distance. */
  function spatial(at) {
    if (!at || !view.camera || !view.pos) return null;
    v3.set(at.x, 0.5, at.z).project(view.camera);
    const d = Math.hypot(at.x - view.pos.x, at.z - view.pos.z);
    return {
      pan: Math.max(-0.8, Math.min(0.8, v3.x * 0.8)),
      gain: 1 / (1 + d / 12),
      cutoff: d > 15 ? 18000 * (3000 / 18000) ** Math.min(1, (d - 15) / 15) : 0,
    };
  }

  /**
   * Plays a random variant of `id` (never the same one twice in a row).
   * opts: gain, pan, when (s), rate (playback rate), at ({x,z} world position), bus ('sfx'|'hero'|'world'),
   *       wet (reverb send multiplier), lowpass (Hz).
   */
  function play(id, opts = {}) {
    const set = buffers.get(id);
    if (!live() || !set) return;
    let { gain = 1, pan = 0, when = 0, rate = 1, bus = 'sfx', wet = 1, lowpass = 0 } = opts;
    const th = THROTTLE[id.replace(/_\d+$/, '')];
    if (th) {
      const key = id.replace(/_\d+$/, '');
      const s = throttle.get(key);
      if (s && ctx.currentTime - s.t < th.win) {
        if (s.n >= th.max) return;
        s.n++;
        gain *= 0.75 ** (s.n - 1); // a burst of hits thins out instead of stacking up
      } else throttle.set(key, { t: ctx.currentTime, n: 1 });
    }
    const sp = spatial(opts.at);
    if (sp) {
      pan = sp.pan;
      gain *= sp.gain;
      if (sp.cutoff) lowpass = lowpass ? Math.min(lowpass, sp.cutoff) : sp.cutoff;
    }
    let v = Math.floor(Math.random() * set.length);
    if (set.length > 1 && v === lastVariant.get(id)) v = (v + 1) % set.length;
    lastVariant.set(id, v);

    const src = ctx.createBufferSource();
    src.buffer = set[v];
    src.playbackRate.value = rate;
    let node = src;
    if (lowpass) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = lowpass;
      node.connect(f);
      node = f;
    }
    const g = ctx.createGain();
    g.gain.value = gain;
    const p = ctx.createStereoPanner();
    p.pan.value = pan;
    node.connect(g).connect(p);
    p.connect({ hero: heroBus, world: worldBus, tension: tensionBus }[bus] ?? sfxBus);
    if (wet > 0) {
      if (wet === 1) p.connect(reverbSend);
      else {
        const w = ctx.createGain();
        w.gain.value = wet;
        p.connect(w).connect(reverbSend);
      }
    }
    src.start(ctx.currentTime + when);

    const list = voices.get(id) ?? [];
    list.push(src);
    if (list.length > MAX_VOICES) list.shift().stop();
    voices.set(id, list);
    src.onended = () => {
      const i = list.indexOf(src);
      if (i >= 0) list.splice(i, 1);
    };
  }

  function duckMix(db, seconds, delay = 0) {
    if (!live()) return;
    const t = ctx.currentTime + delay;
    duck.gain.cancelScheduledValues(ctx.currentTime);
    duck.gain.setValueAtTime(duck.gain.value, ctx.currentTime);
    duck.gain.setTargetAtTime(10 ** (db / 20), t, 0.01);
    duck.gain.setTargetAtTime(1, t + seconds, 0.08);
  }

  // ---- instruments (layer B, with dynamics) ----
  events.on('beat', ({ chord }) => { lastChord = chord; });
  // Every normal attack sounds its chord. kind: 'press' full, 'queued' a touch softer, 'held' soft repeat.
  events.on('attack', ({ chord, instrument, kind = 'press' }) => {
    const c = chord.toLowerCase();
    const now = ctx?.currentTime ?? 0;
    const idle = now - lastAttack > 1;
    lastAttack = now;
    const pierce = !!NORMAL_ATTACKS[chord]?.[instrument]?.piercesDome; // heard through the Muffler's dome
    const bus = pierce ? 'hero' : 'sfx';
    const gain = kind === 'queued' ? 0.85 : 1;
    if (instrument === 'guitar') {
      play(`gtr_${c}_${strumDown ? 'd' : 'u'}${kind === 'held' ? 's' : 'f'}`, { gain, bus });
      strumDown = !strumDown;
    } else if (instrument === 'drum') {
      const rate = 2 ** ((leftHand ? -15 : 15) / 1200); // the two hands strike a little differently
      leftHand = !leftHand;
      if (kind === 'held') play(`drm_${c}`, { gain: 0.55, rate, bus }); // ghost note
      else {
        if (idle) play(`drm_${c}`, { gain: 0.4, rate: rate * 1.01, bus }); // flam: a grace stroke first
        play(`drm_${c}`, { gain, rate, bus, when: idle ? 0.025 : 0 });
      }
    } else if (instrument === 'flute') {
      play(kind === 'held' ? `flt_${c}_legato` : `flt_${c}`, { gain, bus });
    }
  });

  function comboLayers({ id, instrument, band, level = 1 }, repeat) {
    const prefix = PREFIX[instrument];
    const chord = (SKILLS[id]?.keys?.[2] ?? lastChord).toLowerCase();
    const pierce = !!SKILLS[id]?.[instrument]?.piercesDome;
    const sound = SKILLS[id]?.sound ?? id; // specials borrow one of the four combo sounds
    const hero = id === 'finale' || pierce;
    const bus = hero ? 'hero' : 'sfx';
    const rate = repeat ? 2 : 1; // Lv5's second cast: an octave up
    if (!repeat) {
      play(instrument === 'guitar' ? `gtr_${chord}_df` : `${prefix}_${chord}`, { bus });
      play(`${prefix}_combo`, { bus });
    }
    play(`combo_${sound}`, { bus, rate, gain: repeat ? 0.7 : 1, wet: repeat ? 1.6 : 1 });
    if (level >= 2) play('combo_glint', { gain: 0.6 * 10 ** (((level - 2) * 2) / 20), rate, bus });
    if (band && !repeat) play('band_bonus', { gain: 0.8, bus });
    if (id === 'finale' && !repeat) duckMix(-10, 0.5, 0.33); // everything else steps back as the C lands
  }
  events.on('cast', (e) => comboLayers(e, false));
  events.on('castRepeat', (e) => comboLayers(e, true));
  events.on('switch', ({ instrument }) => play(`switch_${PREFIX[instrument]}`));
  events.on('fizzle', () => play('ui_deny'));

  // ---- Space heavy attack (combat/charge.js): the instrument builds up while it charges ----
  // drum: a roll that speeds up into a buzz; guitar: tremolo picking that speeds up; flute:
  // flutter notes. Under all of them a quiet tone glides up an octave. Full: a bright glint.
  // Release: the instrument's combo hit, heavier the longer the charge; full adds the finale boom.
  let roll = null; // { inst, t0, next, n, osc, gain }
  const ROLL = { guitar: [0.2, 0.05], drum: [0.24, 0.04], flute: [0.26, 0.09] }; // s between notes: start, full
  const ROOT = { guitar: 196, drum: 98, flute: 392 };
  function stopRoll(fade = 0.08) {
    if (!roll) return;
    const t = ctx.currentTime;
    roll.gain.gain.cancelScheduledValues(t);
    roll.gain.gain.setTargetAtTime(0, t, fade / 3);
    roll.osc.stop(t + fade + 0.05);
    roll = null;
  }
  function rollNotes() { // called every frame from update(): schedules the next notes a little ahead
    if (!roll) return;
    const now = ctx.currentTime;
    if (now - roll.t0 > CHARGE.time + CHARGE.flash + 6) { stopRoll(); return; } // safety: lost release
    while (roll.next < now + 0.08) {
      const u = Math.min(1, (roll.next - roll.t0) / CHARGE.time);
      const [slow, fast] = ROLL[roll.inst];
      const when = Math.max(0, roll.next - now);
      const k = roll.n++;
      if (roll.inst === 'drum') {
        const hand = k % 2 ? 1.02 : 0.98;
        play('drm_c', { gain: 0.25 + 0.45 * u * (k % 4 === 0 ? 1.2 : 1), rate: hand * (1 + 0.25 * u), when });
      } else if (roll.inst === 'guitar') {
        play(`gtr_c_${k % 2 ? 'u' : 'd'}s`, { gain: 0.25 + 0.35 * u, rate: 1 + 0.12 * u, when });
      } else {
        play('flt_c_legato', { gain: 0.2 + 0.3 * u, rate: 1 + 0.5 * u, when });
      }
      roll.next += slow + (fast - slow) * u;
    }
  }
  events.on('chargeStart', ({ instrument }) => {
    if (!live()) return;
    stopRoll();
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = instrument === 'flute' ? 'sine' : 'triangle';
    osc.frequency.setValueAtTime(ROOT[instrument], t);
    osc.frequency.exponentialRampToValueAtTime(ROOT[instrument] * 2, t + CHARGE.time);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.05, t + CHARGE.time);
    osc.connect(g).connect(sfxBus);
    osc.start(t);
    roll = { inst: instrument, t0: t, next: t, n: 0, osc, gain: g };
  });
  events.on('chargeCancel', () => stopRoll());

  // ---- narrator voice (public/vo/game/, world/story.js VOICE): decoded once the context is up; one
  // line at a time, straight to the master; the rest of the mix dips under it ----
  const voBuf = new Map();
  let voLoading = false;
  let voNow = [];
  function loadVoice() {
    if (voLoading || !ctx) return;
    voLoading = true;
    for (const [id] of Object.values(VOICE)) {
      fetch(`${import.meta.env.BASE_URL}vo/game/${id}.mp3`)
        .then((r) => (r.ok ? r.arrayBuffer() : null))
        .then((b) => b && ctx.decodeAudioData(b))
        .then((buf) => buf && voBuf.set(id, buf))
        .catch(() => {});
    }
  }
  let voWait = []; // lines asked for before the audio was up or decoded: { id, due } (performance s)
  const nowS = () => performance.now() / 1000;
  /** Stop the narrator; fade: s to fade out over (0 = cut). keepDimmed: lines set back by dimVoice play on. */
  function stopVoice(fade = 0, keepDimmed = false) {
    voWait = [];
    const t = ctx?.currentTime ?? 0;
    const kept = [];
    for (const s of voNow) {
      if (keepDimmed && s.dimmed) { kept.push(s); continue; }
      try {
        if (fade > 0) { s.g.gain.setTargetAtTime(0, t, fade / 4); s.stop(t + fade); } else s.stop();
      } catch { /* not started */ }
    }
    voNow = kept;
    if (!kept.length) duck?.gain.setTargetAtTime(1, t, 0.25);
  }
  /** Set the lines playing now back to `k` of their level (a camera shot's own voice takes over). */
  function dimVoice(k = 0.2) {
    const t = ctx?.currentTime ?? 0;
    for (const s of voNow) { s.dimmed = true; s.g.gain.setTargetAtTime(1.15 * k, t, 0.12); }
  }
  /** Bring dimmed lines back up (the shot is over). */
  function undimVoice() {
    const t = ctx?.currentTime ?? 0;
    for (const s of voNow) if (s.dimmed) { s.dimmed = false; s.g.gain.setTargetAtTime(1.15, t, 0.3); }
  }
  /**
   * Plays a narrator line `when` s from now (several queue up). Not ready yet (no key pressed, still
   * decoding): it waits and starts late, skipping what it missed, while under 1.5 s late.
   */
  function voice(id, when = 0, offset = 0, maxLen = 0) {
    loadVoice();
    const buf = voBuf.get(id);
    if (!live() || !buf) { voWait.push({ id, due: nowS() + when, maxLen }); return false; }
    const t = ctx.currentTime + when;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const g = ctx.createGain();
    g.gain.value = 1.15;
    src.connect(g).connect(master);
    src.start(t, offset);
    src.g = g;
    if (maxLen > 0 && maxLen < buf.duration - offset) { // just the start of the line (the card has the rest): fade out
      const end = t + Math.max(0.3, maxLen - offset);
      g.gain.setValueAtTime(1.15, end - 0.35);
      g.gain.linearRampToValueAtTime(0, end);
      src.stop(end + 0.05);
    }
    duck.gain.setTargetAtTime(0.5, t, 0.15); // music and effects step back under the voice
    src.onended = () => {
      voNow = voNow.filter((s) => s !== src);
      if (!voNow.length) duck.gain.setTargetAtTime(1, ctx.currentTime, 0.4);
    };
    voNow.push(src);
    return true;
  }

  // ---- a mini-boss roars when the stage-entry camera reaches it (main.js introMinibosses): close and
  // loud, panned to its place on screen. muffler: a choked felt moan; rammer: a brassy bellow ----
  function roar(kind = 'muffler', at = null) {
    if (!live()) return;
    if (!noise) {
      noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    let pan = 0;
    if (view.camera && at) pan = Math.max(-0.6, Math.min(0.6, new Vector3(at.x, 0, at.z).project(view.camera).x * 0.5));
    const t = ctx.currentTime;
    const out = ctx.createStereoPanner();
    out.pan.value = pan;
    // straight to the master: a cinematic sting, not ducked under the narrator's tail or a dome
    out.connect(master);
    if (kind === 'rammer') roarBrass(t, out);
    else roarFelt(t, out);
  }

  /** Iron Bellow: a brassy bellow (saws through a resonant low-pass that opens then closes). */
  function roarBrass(t, out) {
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 6;
    lp.frequency.setValueAtTime(400, t);
    lp.frequency.linearRampToValueAtTime(1500, t + 0.25);
    lp.frequency.exponentialRampToValueAtTime(300, t + 1.6);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.32, t + 0.12);
    g.gain.setTargetAtTime(0, t + 0.9, 0.3);
    lp.connect(g).connect(out);
    for (const f of [82, 82 * 1.012, 123]) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(f * 1.25, t);
      o.frequency.exponentialRampToValueAtTime(f, t + 0.2);
      o.frequency.exponentialRampToValueAtTime(f * 0.72, t + 1.8);
      const vib = ctx.createOscillator();
      vib.frequency.value = 7;
      const vg = ctx.createGain();
      vg.gain.value = f * 0.04;
      vib.connect(vg).connect(o.frequency);
      o.connect(lp);
      o.start(t); vib.start(t);
      o.stop(t + 2.2); vib.stop(t + 2.2);
    }
    breath(t, out, 1400, 500, 0.14, 0.7);
  }

  /**
   * The Hush: a huge throat groaning through layers of felt. A sawtooth voice (95 Hz, sliding up into the
   * groan, then sagging) through two vowel formants ("oh" to "uh") so it reads on small speakers, a sub
   * under it for weight, a ragged growl (amplitude shake), and a long smothered exhale.
   */
  function roarFelt(t, out) {
    const len = 2.2;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.55, t + 0.18);
    g.gain.setValueAtTime(0.55, t + 1.1);
    g.gain.linearRampToValueAtTime(0, t + len);
    const rasp = ctx.createGain(); // growl: the level shakes ~24 times a second
    rasp.gain.value = 0.7;
    const shake = ctx.createOscillator();
    shake.frequency.setValueAtTime(26, t);
    shake.frequency.linearRampToValueAtTime(18, t + len);
    const sg = ctx.createGain();
    sg.gain.value = 0.3;
    shake.connect(sg).connect(rasp.gain);
    rasp.connect(g).connect(out);
    const voice = ctx.createGain();
    for (const [f0, f1, q, amp] of [[480, 360, 5, 1], [900, 650, 7, 0.55], [2400, 2000, 6, 0.12]]) { // "oh" -> "uh"
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = q;
      bp.frequency.setValueAtTime(f0, t);
      bp.frequency.linearRampToValueAtTime(f1, t + len);
      const a = ctx.createGain();
      a.gain.value = amp * 3;
      voice.connect(bp).connect(a).connect(rasp);
    }
    for (const f of [95, 95 * 1.015, 47.5]) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(f * 0.85, t);
      o.frequency.exponentialRampToValueAtTime(f, t + 0.25);
      o.frequency.exponentialRampToValueAtTime(f * 0.8, t + len);
      o.connect(voice);
      o.start(t);
      o.stop(t + len + 0.1);
    }
    const sub = ctx.createOscillator(); // weight under it
    sub.type = 'sine';
    sub.frequency.setValueAtTime(50, t);
    sub.frequency.exponentialRampToValueAtTime(40, t + len);
    const subG = ctx.createGain();
    subG.gain.value = 0.35;
    sub.connect(subG).connect(g);
    sub.start(t);
    sub.stop(t + len + 0.1);
    breath(t + 0.05, out, 900, 300, 0.22, 1.2);
  }

  /** Noise through a band-pass sweeping fromHz -> toHz: the breath / rasp on top of a roar. */
  function breath(t, out, fromHz, toHz, level, hold) {
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 0.9;
    bp.frequency.setValueAtTime(fromHz, t);
    bp.frequency.exponentialRampToValueAtTime(toHz, t + hold + 0.8);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0, t);
    ng.gain.linearRampToValueAtTime(level, t + 0.08);
    ng.gain.setTargetAtTime(0, t + hold, 0.3);
    src.connect(bp).connect(ng).connect(out);
    src.start(t);
    src.stop(t + hold + 1.5);
  }

  // ---- the boss draws a breath far away (main.js, LANDMARK.pull): a low growl and a long inhale
  // from the Theater's side of the screen, quiet and muffled by the distance ----
  let noise = null;
  events.on('bossPull', ({ at }) => {
    if (!live()) return;
    if (!noise) {
      noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    let pan = 0;
    if (view.camera && at) {
      const v = new Vector3(at.x, 0, at.z).project(view.camera);
      pan = Math.max(-0.8, Math.min(0.8, v.x * 0.6));
    }
    const t = ctx.currentTime;
    const out = ctx.createStereoPanner();
    out.pan.value = pan;
    out.connect(sfxBus);
    // growl: two detuned saws sliding down, through a low lowpass
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 260;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.16, t + 0.5);
    g.gain.setTargetAtTime(0, t + 2.2, 0.35);
    lp.connect(g).connect(out);
    for (const f of [52, 55.5]) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(f, t);
      o.frequency.exponentialRampToValueAtTime(f * 0.7, t + 3);
      o.connect(lp);
      o.start(t);
      o.stop(t + 3.6);
    }
    // inhale: noise through a band-pass sweeping down, swelling then cut
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 1.4;
    bp.frequency.setValueAtTime(1800, t);
    bp.frequency.exponentialRampToValueAtTime(320, t + 2.8);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0, t);
    ng.gain.linearRampToValueAtTime(0.1, t + 2.4);
    ng.gain.linearRampToValueAtTime(0, t + 2.9);
    src.connect(bp).connect(ng).connect(out);
    src.start(t);
    src.stop(t + 3);
  });
  events.on('chargeFull', () => play('combo_glint', { gain: 0.9, rate: 1.5 }));
  events.on('chargeRelease', ({ instrument, p, perfect }) => {
    stopRoll();
    const gain = 0.45 + 0.55 * p;
    if (instrument === 'guitar') play('gtr_c_df', { gain, bus: 'hero' });
    else if (instrument === 'drum') play('drm_c', { gain, rate: 0.85, bus: 'hero' });
    else play('flt_c', { gain, bus: 'hero' });
    if (p >= 0.3) play(`${PREFIX[instrument]}_combo`, { gain: gain * 0.9, bus: 'hero' });
    if (p >= 1) play('combo_finale', { gain: perfect ? 1 : 0.7, rate: perfect ? 1.06 : 1, bus: 'hero' });
    if (perfect) play('band_bonus', { gain: 0.8, bus: 'hero' });
  });
  events.on('qteMiss', () => play('ui_deny')); // boss phase 3: wrong arrow

  // ---- drum quakes / flute held beams (sound lands with the hit, not with the key press) ----
  // A quake booms when it lands (after its telegraph). Bigger = lower; a roll climbs a little per step.
  events.on('quake', ({ at, radius, step = 0 }) => {
    if (radius >= 5) { // finale slam / full pulse
      play('drm_am', { at, rate: 0.62, gain: 1.1 });
      play('drm_combo', { at, rate: 0.8, gain: 0.8, when: 0.01 });
      duckMix(-8, 0.35);
      return;
    }
    const rate = 2 ** ((-(radius - 1.3) * 120 + step * 60) / 1200);
    play(radius >= 2.5 ? 'drm_am' : step % 2 ? 'drm_g' : 'drm_c', { at, rate, gain: 0.75 });
  });
  // Flute finale beam: a soft breath per tick; spinning sweep: a whoosh per half turn.
  events.on('beamTick', ({ kind }) => {
    if (kind === 'beam') play('flt_c_legato', { gain: 0.45, rate: 1 + Math.random() * 0.02, bus: 'hero' });
    else play('flt_g_legato', { gain: 0.3, rate: 1.5 });
  });

  // ---- combo elements (sounds/elem_*: quiet, the instruments stay on top) ----
  events.on('element', ({ kind, at, stacks = 1, step = 0 }) => {
    if (kind === 'zap') play('elem_zap', { at, rate: 2 ** ((step * 70) / 1200) }); // a chain climbs a little per jump
    else if (kind === 'chill') play('elem_chill', { at, rate: CHILL_RATE[Math.min(stacks, 3)] });
    else play(`elem_${kind}`, { at });
  });

  // ---- combat (layer A) ----
  events.on('hit', ({ enemy, damage, stun }) => {
    const at = enemy?.position;
    play(damage >= 20 ? 'hit_spark_heavy' : 'hit_spark', { at });
    if (stun) play('stun_ring', { at });
    // the demon cries out (a killing blow plays its death instead, from 'kill')
    const p = MONSTER_PREFIX[enemy?.kind];
    if (p && enemy.alive !== false) play(`${p}_hurt`, { at, when: 0.015, gain: damage >= 20 ? 1 : 0.8 });
  });
  events.on('enemySpawn', ({ enemy }) => {
    const p = MONSTER_PREFIX[enemy?.kind];
    if (p) play(`${p}_spawn`, { at: enemy.position, gain: 0.7 });
  });
  events.on('kill', ({ enemy, attackId }) => {
    const at = enemy?.position;
    const now = ctx?.currentTime ?? 0;
    if (enemy?.kind === 'muffler') play('enemy_burst_big', { at });
    else {
      killStep = now - lastKill < KILL_CHAIN ? Math.min(killStep + 1, KILL_STEPS) : 1;
      play(`enemy_burst_${killStep}`, { at });
    }
    lastKill = now;
    const p = MONSTER_PREFIX[enemy?.kind];
    if (p) play(`${p}_die`, { at, gain: 0.8 });
    if (attackId != null) {
      const n = (killsByAttack.get(attackId) ?? 0) + 1;
      killsByAttack.set(attackId, n);
      if (n === MULTI_KILL) play('multi_kill', { when: 0.06 });
      if (killsByAttack.size > 64) killsByAttack.delete(killsByAttack.keys().next().value);
    }
  });
  events.on('playerHit', ({ enemy }) => {
    duckMix(-12, 0.25);
    play('player_hurt');
    if (enemy?.kind === 'muffler') play('muffler_slam', { at: enemy.position });
  });
  events.on('shieldBlock', ({ enemy }) => {
    play('shield_block');
    if (enemy?.kind === 'muffler') play('muffler_slam', { gain: 0.7, at: enemy.position });
  });

  // ---- systems still to come emit these (docs/sfx-plan.md section 6) ----
  events.on('enemyWindup', ({ enemy }) =>
    play(enemy?.kind === 'muffler' ? 'telegraph_muffler' : 'telegraph_stalker', { at: enemy?.position }));
  // Boss skills (entities/boss.js): red tell = the big windup, hit / wave release = a low slam.
  events.on('bossTell', ({ at }) => play('telegraph_muffler', { at }));
  events.on('bossHit', ({ at }) => play('muffler_slam', { at, rate: 0.8 }));
  events.on('bossWave', ({ at }) => play('muffler_slam', { at, rate: 1.1, gain: 0.8 }));
  // Sucked into the mouth: air rushing in (noise, band sweeping up), a falling low groan, a gulp.
  events.on('bossSuck', ({ time }) => {
    if (!ctx) return;
    const t = ctx.currentTime;
    const end = t + time;
    const out = ctx.createGain();
    out.gain.setValueAtTime(0.0001, t);
    out.gain.exponentialRampToValueAtTime(0.9, end - 0.05);
    out.gain.exponentialRampToValueAtTime(0.0001, end + 0.12);
    out.connect(sfxBus);
    const n = ctx.createBufferSource();
    const buf = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * (time + 0.3)), ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    n.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 2.5;
    bp.frequency.setValueAtTime(250, t);
    bp.frequency.exponentialRampToValueAtTime(2600, end);
    n.connect(bp).connect(out);
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(110, t);
    o.frequency.exponentialRampToValueAtTime(38, end);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 400;
    const og = ctx.createGain();
    og.gain.value = 0.35;
    o.connect(lp).connect(og).connect(out);
    n.start(t);
    o.start(t);
    n.stop(end + 0.2);
    o.stop(end + 0.2);
    play('muffler_slam', { rate: 0.6, gain: 0.9, when: time }); // the gulp as the screen closes
  });
  events.on('songPickup', () => {
    const t = ctx?.currentTime ?? 0;
    pickupStep = t - lastPickup < PICKUP_CHAIN ? Math.min(pickupStep + 1, PICKUP_STEPS) : 1;
    lastPickup = t;
    play(`song_pickup_${pickupStep}`);
  });
  // heal: a warm rising major arpeggio (C-E-G-C) with a soft shimmer tail, synthesized here
  events.on('heartPickup', () => {
    if (!live()) return;
    const t = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, k) => {
      const at = t + k * 0.06;
      for (const [type, mul, lvl] of [['sine', 1, 0.22], ['triangle', 2, 0.05]]) {
        const o = ctx.createOscillator();
        o.type = type;
        o.frequency.value = f * mul;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0, at);
        g.gain.linearRampToValueAtTime(lvl, at + 0.015);
        g.gain.exponentialRampToValueAtTime(0.0001, at + 0.7);
        o.connect(g);
        g.connect(sfxBus);
        g.connect(reverbSend);
        o.start(at);
        o.stop(at + 0.75);
      }
    });
  });
  // exit arch: a soft rising chord when it lights, a long upward sweep when the kid goes in
  const swell = (freqs, gap, len, glide = 1) => {
    if (!live()) return;
    const t = ctx.currentTime;
    freqs.forEach((f, k) => {
      const at = t + k * gap;
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(f, at);
      o.frequency.exponentialRampToValueAtTime(f * glide, at + len);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(0.14, at + len * 0.3);
      g.gain.exponentialRampToValueAtTime(0.0001, at + len);
      o.connect(g);
      g.connect(sfxBus);
      g.connect(reverbSend);
      o.start(at);
      o.stop(at + len + 0.05);
    });
  };
  events.on('portalOpen', () => swell([261.63, 392, 523.25, 659.25], 0.12, 1.6));
  events.on('portalEnter', () => swell([196, 293.66, 392, 587.33], 0.05, 1.2, 2));
  events.on('levelUp', () => play('levelup'));
  events.on('cardHover', () => play('card_hover'));
  events.on('cardPick', () => play('card_pick'));
  events.on('timerWarn', () => play('timer_warn'));
  events.on('timerTick', () => play('timer_tick'));
  events.on('stageFail', () => play('stage_fail'));
  events.on('doorOpen', () => play('door_practice'));

  /** Per frame: state edges, the Muffler dome, the exit's hum, far-off events. */
  function update({ player, exit, paused, camera, enemies }) {
    if (!live()) return;
    const t = ctx.currentTime;
    const dt = Math.min(0.1, Math.max(0, t - lastUpdate));
    lastUpdate = t;
    music.update(paused);
    if (paused) stopRoll(); else rollNotes();
    if (voWait.length) { // narrator lines that were waiting for the audio
      const n = nowS();
      voWait = voWait.filter((w) => {
        if (n - w.due > 1.5) return false;
        if (!voBuf.has(w.id)) return true;
        voice(w.id, Math.max(0, w.due - n), Math.max(0, n - w.due), w.maxLen);
        return false;
      });
    }
    view.camera = camera ?? view.camera;
    view.pos = player.position;
    const s = player.state;
    const dashing = s.dashTime > 0;
    if (dashing && !prev.dashing) play('dash');
    if (prev.dashCd > 0 && s.dashCooldown === 0) play('dash_ready');
    if (prev.shield && !s.shield) play('shield_break');
    prev.dashing = dashing;
    prev.dashCd = s.dashCooldown;
    prev.shield = !!s.shield;

    // Inside a living Muffler's dome the world goes dull and the room tone dies (docs/sfx-plan.md 4.3).
    let dome = false;
    if (forcedDome !== null) dome = forcedDome;
    else if (enemies) {
      for (const e of enemies.list) {
        if (e.alive && e.kind === 'muffler' &&
            Math.hypot(e.position.x - player.position.x, e.position.z - player.position.z) < (e.dome || DOME_RADIUS)) {
          dome = true;
          break;
        }
      }
    }
    if (dome !== inDome) {
      inDome = dome;
      domeLp.frequency.setTargetAtTime(dome ? 900 : 20000, t, 0.15);
      domeGain.gain.setTargetAtTime(dome ? 0.5 : 1, t, 0.15);
      domeSend.gain.setTargetAtTime(dome ? 0.25 : 1, t, 0.15);
      worldBus.gain.setTargetAtTime(dome ? 0 : 1, t, 0.15);
    }

    let g = 0;
    if (exit && !paused) {
      const d = Math.hypot(player.position.x - exit.x, player.position.z - exit.z);
      g = 0.16 * Math.max(0, 1 - d / EXIT_HUM_RANGE) ** 2;
      if (exit !== prev.exit) prev.exitNear = d < EXIT_REVEAL_DIST; // a new zone: no reveal at spawn
      else if (d < EXIT_REVEAL_DIST && !prev.exitNear) {
        prev.exitNear = true;
        play('exit_reveal');
      }
    }
    prev.exit = exit;
    hum.gain.setTargetAtTime(g, t, 0.25);

    updateTension(player, enemies, paused, t, dt);
    if (!paused && enemies) monsterCalls(player, enemies, t);

    // The dead city now and then: steel groans, rubble, a door, a gust, far off and to one side.
    if (!paused && (ZONE[zone]?.far ?? false) && t >= nextFar) {
      nextFar = t + 8 + Math.random() * 12;
      const id = FAR_EVENTS[Math.floor(Math.random() * FAR_EVENTS.length)];
      play(id, { bus: 'world', pan: (Math.random() * 2 - 1) * 0.7, lowpass: 2000, wet: 1.8, gain: 0.8 });
    }
    // A sound the demons swallowed, heard from inside one of them: the kid's own music, backwards.
    if (!paused && (ZONE[zone]?.far ?? false) && t >= nextStolen) {
      nextStolen = t + 18 + Math.random() * 22;
      const id = STOLEN[Math.floor(Math.random() * STOLEN.length)];
      play(`stolen_${id}`, { bus: 'world', rate: 0.5, lowpass: 900, wet: 2.4, gain: 0.3, pan: (Math.random() * 2 - 1) * 0.8 });
    }
  }

  /**
   * How hunted the kid is: the nearest demon, how many are close, hearts left. The bed rises fast
   * and settles slowly, so a near miss keeps the pressure on for a while.
   */
  function updateTension(player, enemies, paused, t, dt) {
    let nearest = Infinity, close = 0;
    for (const e of enemies?.list ?? []) {
      if (!e.alive || e.spawning > 0 || e.cage) continue;
      const d = Math.hypot(e.position.x - player.position.x, e.position.z - player.position.z);
      nearest = Math.min(nearest, d);
      if (d < 10) close++;
    }
    const hearts = player.state.hearts ?? 5;
    let target = 0.12 + 0.5 * Math.max(0, 1 - nearest / 16) + Math.min(0.25, close * 0.025) + (hearts <= 2 ? 0.2 : 0);
    if (forcedIntensity !== null) target = forcedIntensity;
    target = Math.min(1, target);
    const rate = target > intensity ? 1.5 : 0.25;
    intensity += (target - intensity) * Math.min(1, dt * rate);
    const scale = (ZONE[zone]?.tension ?? 0.8) * (paused ? 0.3 : 1);
    tension.set(intensity, scale, t, !!bgBuffer);
    if (bgBuffer) {
      bgLoop(t);
      // a little louder as it closes in, and down when paused
      bgGain.gain.setTargetAtTime(BG_GAIN * (paused ? 0.4 : 0.85 + 0.3 * intensity), t, 0.8);
    }

    // the kid's heartbeat, when it gets close or hearts run low
    const beat = paused ? 0 : Math.max(intensity - 0.5, hearts <= 2 ? 0.3 : 0);
    if (beat > 0 && t >= nextHeart) {
      const bpm = 72 + 80 * Math.min(1, beat * 2);
      nextHeart = t + 60 / bpm;
      play('amb_heart', { bus: 'tension', wet: 0, gain: (0.45 + beat) * scale });
    } else if (beat <= 0) nextHeart = t;
  }

  /** Keeps the background track going: each pass starts as the last one fades out. */
  function bgLoop(t) {
    if (!bgGain) {
      bgGain = ctx.createGain();
      bgGain.gain.value = 0;
      bgGain.connect(musicBus);
      bgNext = t + 0.05;
    }
    if (t < bgNext - 1) return;
    bgNext = Math.max(bgNext, t + 0.05); // after a long pause in updates, start again now
    const src = ctx.createBufferSource();
    src.buffer = bgBuffer;
    src.connect(bgGain);
    src.start(bgNext);
    bgNext += bgBuffer.duration - BG_FADE;
  }

  /** Now and then one of the nearby demons calls; never the same one twice in a row soon. */
  function monsterCalls(player, enemies, t) {
    if (t < nextCall) return;
    const near = [];
    for (const e of enemies.list) {
      if (!e.alive || e.spawning > 0 || e.stun > 0 || !MONSTER_PREFIX[e.kind]) continue;
      if ((callAt.get(e) ?? 0) > t) continue;
      const d = Math.hypot(e.position.x - player.position.x, e.position.z - player.position.z);
      if (d < CALL_RANGE) near.push(e);
    }
    nextCall = t + (near.length > 4 ? 0.5 : 1.2) + Math.random() * 1.5;
    if (!near.length) return;
    const e = near[Math.floor(Math.random() * near.length)];
    callAt.set(e, t + (e.kind === 'muffler' ? 4 : 3) + Math.random() * 4);
    play(`${MONSTER_PREFIX[e.kind]}_call`, { at: e.position, gain: 0.75 });
  }

  return {
    ready,
    play,
    voice,
    stopVoice,
    dimVoice,
    undimVoice,
    roar,
    loadVoice,
    update,
    setZone(id) {
      zone = id;
      applyZone();
    },
    /** Dev panel: every synthesized id, and a forced dome (true / false / null = from the game). */
    soundIds: () => [...buffers.keys()],
    forceDome(v) { forcedDome = v; },
    /** Dev panel: hold the tension bed at 0..1 (null = from the game). */
    forceIntensity(v) { forcedIntensity = v; },
    get intensity() { return intensity; },
    get recordedIds() { return recordedIds; },
    get inDome() { return inDome; },
    get context() { return ctx; },
    setMusicHits(h) { music?.setHits(h); },
    /** Seconds to the next beat of the Hits song (null before the audio starts). Drum element. */
    untilBeat() {
      if (!ctx || music?.origin == null) return null;
      const beatLen = 60 / GROOVE.bpm;
      const t = ctx.currentTime - music.origin;
      return t < 0 ? -t : beatLen - (t % beatLen);
    },
    /** Settings volume, 0..1 each. Safe before the audio context exists (applied when it starts). */
    setVolume({ music: m = vol.music, sfx = vol.sfx } = {}) {
      vol.music = m;
      vol.sfx = sfx;
      if (!ctx) return;
      const t = ctx.currentTime;
      musicBus.gain.setTargetAtTime(m, t, 0.05);
      fxVol.gain.setTargetAtTime(sfx, t, 0.05);
      heroVol.gain.setTargetAtTime(sfx, t, 0.05);
    },
  };
}
