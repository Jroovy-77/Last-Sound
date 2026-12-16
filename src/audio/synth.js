// Renders a sound described as layers (the sfx-skill schema in sounds.json) into AudioBuffers with
// Web Audio's OfflineAudioContext. All synthesis happens here, in the browser: no audio files ship.
// Supported: sources osc / fm / noise / modal, pitch + filter + gain curves, env, vibrato, tremolo,
// chain tilt / saturation / delay. `room` is left to the runtime zone reverb (audio.js).

const SR = 48000;
const TAIL = 0.005; // closing fade, as the sfx renderer does

// ---------------------------------------------------------------- seeded random (variants)
function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------- curves → AudioParam
const isCurve = (v) => Array.isArray(v);
const firstValue = (v) => (isCurve(v) ? v[0][1] : v);

/** Schedule a value or a curve [[t, v, shape?], ...] on an AudioParam from `t0`, times scaled by `ts`. */
function schedule(param, value, t0, ts, mul = 1, defShape = 'lin') {
  if (!isCurve(value)) {
    param.setValueAtTime(value * mul, t0);
    return;
  }
  const pts = value;
  param.setValueAtTime(pts[0][1] * mul, t0 + pts[0][0] * ts);
  for (let i = 0; i < pts.length - 1; i++) {
    const [ta, va, shape = defShape] = pts[i];
    const [tb, vb] = pts[i + 1];
    const a = t0 + ta * ts;
    const b = t0 + tb * ts;
    if (b <= a || shape === 'hold') {
      param.setValueAtTime(vb * mul, b);
    } else if (shape === 'exp' && va > 0 && vb > 0) {
      param.exponentialRampToValueAtTime(vb * mul, b);
    } else if (shape === 'db') {
      // dB-linear move; towards 0 it falls to -80 dB and then closes
      const lo = 1e-4 * Math.max(Math.abs(va), Math.abs(vb), 1e-9);
      param.exponentialRampToValueAtTime(Math.max(Math.abs(vb), lo) * mul, b);
      if (vb === 0) param.setValueAtTime(0, b);
    } else if (shape === 'cos') {
      const n = 24;
      const c = new Float32Array(n);
      for (let k = 0; k < n; k++) c[k] = (va + (vb - va) * (0.5 - 0.5 * Math.cos((Math.PI * k) / (n - 1)))) * mul;
      param.setValueCurveAtTime(c, a, b - a);
    } else {
      param.linearRampToValueAtTime(vb * mul, b);
    }
  }
}

/** Envelope: an {attack, hold, decay} object or a gain curve. */
function scheduleEnv(param, env, t0, len, ts) {
  if (!env) {
    param.setValueAtTime(1, t0);
    param.setValueAtTime(1, t0 + len - 0.002);
    param.linearRampToValueAtTime(0, t0 + len);
    return;
  }
  if (isCurve(env)) {
    schedule(param, env, t0, ts, 1, 'lin');
    if (env[env.length - 1][1] !== 0) param.linearRampToValueAtTime(0, t0 + len + 0.002);
    return;
  }
  const atk = (env.attack ?? 0.001) * ts;
  const hold = (env.hold ?? 0) * ts;
  const dec = (env.decay ?? Math.max(len / ts - (env.attack ?? 0.001) - (env.hold ?? 0), 0.001)) * ts;
  param.setValueAtTime(0, t0);
  param.linearRampToValueAtTime(1, t0 + atk);
  param.setValueAtTime(1, t0 + atk + hold);
  param.exponentialRampToValueAtTime(1e-4, t0 + atk + hold + dec);
  param.setValueAtTime(0, t0 + atk + hold + dec);
}

// ---------------------------------------------------------------- sources
const noiseCache = new Map();
function noiseBuffer(ctx, color) {
  if (noiseCache.has(color)) return noiseCache.get(color);
  const n = SR * 2;
  const buf = new AudioBuffer({ length: n, numberOfChannels: 1, sampleRate: SR });
  const d = buf.getChannelData(0);
  const r = rng(hashStr('noise-' + color));
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, br = 0;
  for (let i = 0; i < n; i++) {
    const w = r() * 2 - 1;
    if (color === 'pink') {
      // Paul Kellet's refined pink filter
      b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759;
      b2 = 0.969 * b2 + w * 0.153852; b3 = 0.8665 * b3 + w * 0.3104856;
      b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
      d[i] = b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362; b6 = w * 0.115926;
    } else if (color === 'brown') {
      br = (br + 0.02 * w) / 1.02;
      d[i] = br;
    } else d[i] = w;
  }
  // RMS about 0.25 (-12 dBFS), as the sfx renderer's noise
  let s = 0;
  for (let i = 0; i < n; i++) s += d[i] * d[i];
  const g = 0.25 / Math.sqrt(s / n);
  for (let i = 0; i < n; i++) d[i] *= g;
  noiseCache.set(color, buf);
  return buf;
}

const MEMBRANE = [1, 1.594, 2.136, 2.296, 2.653, 2.918, 3.156, 3.501, 3.6, 4.06, 4.231, 4.602, 4.832, 4.903, 5.131, 5.412];
const MATERIAL_TD = { rubber: 3, wood: 3, glass: 126, steel: 447 };

function modalRatios(src) {
  if (src.ratios) return src.ratios;
  const n = Math.min(src.modes ?? 6, 16);
  if (src.shape === 'membrane') return MEMBRANE.slice(0, n);
  return Array.from({ length: n }, (_, i) => ((2 * i + 3) / 3) ** 2); // free bar: (2n+1)^2 / 9
}

/**
 * Karplus-Strong plucked string (Karplus and Strong 1983; Jaffe and Smith 1983 for the pick-position
 * comb and the loss per period). A filtered noise burst circulates in a delay line one period long;
 * a two-point average darkens it on every pass, so the string rings bright and fades warm.
 */
function pluckData(f, len, src, seed) {
  const n = Math.max(1, Math.ceil(len * SR));
  const y = new Float32Array(n);
  const period = SR / f - 0.5; // the two-point average adds half a sample
  const ni = Math.floor(period);
  const frac = period - ni;
  const vel = src.velocity ?? 1;
  const bright = src.bright ?? 0.5;
  const t60 = src.t60 ?? 2.5;
  const g = 10 ** (-3 / (t60 * f)); // loss per period: -60 dB after t60 seconds
  // excitation: one period of noise, low-passed (soft or dark plucks lose highs), pick-position comb
  const r = rng(seed);
  const a = Math.min(0.98, 0.08 + 0.85 * bright * vel);
  const ex = new Float32Array(ni);
  let lp = 0, mean = 0;
  for (let i = 0; i < ni; i++) {
    lp += a * (r() * 2 - 1 - lp);
    ex[i] = lp;
    mean += lp / ni;
  }
  const pick = Math.max(1, Math.round(ni * (src.pick ?? 0.14)));
  for (let i = ni - 1; i >= 0; i--) ex[i] = ex[i] - mean - (i >= pick ? ex[i - pick] - mean : 0);
  for (let i = 0; i < n; i++) {
    const e = i < ni ? ex[i] : 0;
    const j = i - ni;
    const d0 = j >= 0 ? (1 - frac) * y[j] + (j >= 1 ? frac * y[j - 1] : 0) : 0;
    const d1 = j >= 1 ? (1 - frac) * y[j - 1] + (j >= 2 ? frac * y[j - 2] : 0) : 0;
    y[i] = e + g * 0.5 * (d0 + d1);
  }
  let pk = 0;
  for (let i = 0; i < n; i++) pk = Math.max(pk, Math.abs(y[i]));
  const s = pk > 0 ? (0.5 * vel) / pk : 0;
  const fade = Math.min(n, Math.ceil(0.01 * SR));
  for (let i = 0; i < n; i++) y[i] *= s * (i >= n - fade ? (n - i) / fade : 1);
  return y;
}

/** Builds a layer's source into a gain node feeding the layer chain. */
function makeSource(ctx, L, t0, len, ts, pr) {
  const src = L.source;
  const out = ctx.createGain();
  const oscs = [];

  if (src.type === 'osc') {
    const o = ctx.createOscillator();
    o.type = { saw: 'sawtooth', pulse: 'square' }[src.wave] ?? src.wave ?? 'sine';
    schedule(o.frequency, L.pitch, t0, ts, pr, 'exp');
    addVibrato(ctx, L, o, t0, len);
    o.connect(out);
    oscs.push(o);
  } else if (src.type === 'fm') {
    const car = ctx.createOscillator();
    const mod = ctx.createOscillator();
    const ratio = src.ratio ?? 1;
    schedule(car.frequency, L.pitch, t0, ts, pr, 'exp');
    schedule(mod.frequency, L.pitch, t0, ts, pr * ratio, 'exp');
    const dev = ctx.createGain(); // Chowning: peak deviation = index x modulator frequency
    schedule(dev.gain, src.index ?? 1, t0, ts, firstValue(L.pitch) * pr * ratio, 'lin');
    mod.connect(dev).connect(car.frequency);
    addVibrato(ctx, L, car, t0, len);
    car.connect(out);
    oscs.push(car, mod);
  } else if (src.type === 'pluck') {
    const data = pluckData(firstValue(L.pitch) * pr, len, src, hashStr(JSON.stringify(L)) ^ Math.round(pr * 1e6));
    const buf = new AudioBuffer({ length: data.length, numberOfChannels: 1, sampleRate: SR });
    buf.copyToChannel(data, 0);
    const b = ctx.createBufferSource();
    b.buffer = buf;
    b.connect(out);
    b.start(t0);
  } else if (src.type === 'noise') {
    const b = ctx.createBufferSource();
    b.buffer = noiseBuffer(ctx, src.color ?? 'white');
    b.loop = true;
    b.connect(out);
    b.start(t0, (hashStr(JSON.stringify(L)) % 1000) / 1000); // each layer reads its own stretch
    b.stop(t0 + len + 0.01);
  } else if (src.type === 'modal') {
    const f = firstValue(L.pitch) * pr;
    const td = src.t_d ?? MATERIAL_TD[src.material] ?? 3;
    // contact pulse: softer strikes reach fewer high modes (its -3 dB point rises with hardness)
    const pulseHz = 300 * 2 ** ((src.hardness ?? 0.5) * 5);
    modalRatios(src).forEach((r, i) => {
      const fr = f * r;
      if (fr > 20000) return;
      const o = ctx.createOscillator();
      o.frequency.setValueAtTime(fr, t0);
      const g = ctx.createGain();
      const amp = 1 / Math.sqrt(1 + (fr / pulseHz) ** 4) / (1 + i * 0.35);
      g.gain.setValueAtTime(0, t0);
      g.gain.linearRampToValueAtTime(amp, t0 + 0.0008);
      g.gain.setTargetAtTime(0, t0 + 0.0008, td / fr); // falls to 1/e in t_d / f seconds
      o.connect(g).connect(out);
      oscs.push(o);
    });
  }
  for (const o of oscs) {
    o.start(t0);
    o.stop(t0 + len + 0.01);
  }
  return out;
}

function addVibrato(ctx, L, osc, t0, len) {
  if (!L.vibrato) return;
  const lfo = ctx.createOscillator();
  lfo.frequency.value = L.vibrato.rate_hz ?? 6;
  const depth = ctx.createGain();
  depth.gain.value = L.vibrato.depth_cents ?? 20;
  lfo.connect(depth).connect(osc.detune);
  lfo.start(t0);
  lfo.stop(t0 + len + 0.01);
}

// ---------------------------------------------------------------- chain
function saturator(ctx, drive) {
  const k = 1 + drive * 9;
  const n = 1024;
  const c = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    c[i] = Math.tanh(k * x) / Math.tanh(k);
  }
  const ws = ctx.createWaveShaper();
  ws.curve = c;
  ws.oversample = '4x';
  return ws;
}

/** Wires sum → chain → destination. Returns the tail the chain adds (seconds). */
function buildChain(ctx, chain = {}, tiltDb, input, dest) {
  let node = input;
  let tail = 0;
  if (tiltDb) {
    const lo = ctx.createBiquadFilter();
    lo.type = 'lowshelf'; lo.frequency.value = 1000; lo.gain.value = -tiltDb / 2;
    const hi = ctx.createBiquadFilter();
    hi.type = 'highshelf'; hi.frequency.value = 1000; hi.gain.value = tiltDb / 2;
    node.connect(lo).connect(hi);
    node = hi;
  }
  if (chain.saturation) {
    const { drive = 0.3, mix = 1 } = chain.saturation;
    const sum = ctx.createGain();
    const dry = ctx.createGain(); dry.gain.value = 1 - mix;
    const wet = ctx.createGain(); wet.gain.value = mix;
    node.connect(dry).connect(sum);
    node.connect(saturator(ctx, drive)).connect(wet).connect(sum);
    node = sum;
  }
  if (chain.delay) {
    const { time, feedback = 0.3, mix = 0.3, damping_hz = 6000 } = chain.delay;
    const sum = ctx.createGain();
    const dry = ctx.createGain(); dry.gain.value = 1 - mix * 0.5;
    const d = ctx.createDelay(2); d.delayTime.value = time;
    const fb = ctx.createGain(); fb.gain.value = feedback;
    const damp = ctx.createBiquadFilter(); damp.type = 'lowpass'; damp.frequency.value = damping_hz;
    const wet = ctx.createGain(); wet.gain.value = mix;
    node.connect(dry).connect(sum);
    node.connect(d).connect(damp).connect(fb).connect(d);
    damp.connect(wet).connect(sum);
    node = sum;
    tail += time * Math.ceil(Math.log(1e-3) / Math.log(Math.min(Math.max(feedback, 0.01), 0.95)));
  }
  node.connect(dest);
  return tail;
}

// ---------------------------------------------------------------- one variant
/** The variant's draw: variant 0 keeps the written values (as the sfx renderer). */
function drawVariant(sound, v, seed) {
  const vary = sound.vary ?? {};
  const r = rng(hashStr(`${seed}:${sound.id}:${v}`));
  const span = (amt) => (v === 0 || !amt ? 0 : (r() * 2 - 1) * amt);
  return {
    pitchRatio: 2 ** (span(vary.pitch_cents) / 1200),
    timeScale: 1 + span(vary.time_pct) / 100,
    cutoffRatio: 2 ** (span(vary.cutoff_cents) / 1200),
    layerGain: () => span(vary.gain_db),
  };
}

export async function renderVariant(sound, v, { seed = 0, tiltDb = 0 } = {}) {
  const dv = drawVariant(sound, v, seed);
  const ts = dv.timeScale;
  let end = 0;
  for (const L of sound.layers) end = Math.max(end, ((L.start ?? 0) + L.length) * ts);
  const maxTail = sound.chain?.delay ? 2 : 0;
  const ctx = new OfflineAudioContext(1, Math.ceil((end + maxTail + 0.03) * SR), SR);

  const sum = ctx.createGain();
  const tail = buildChain(ctx, sound.chain, sound.style === false ? 0 : tiltDb, sum, ctx.destination);

  for (const L of sound.layers) {
    const t0 = (L.start ?? 0) * ts;
    const len = L.length * ts;
    let node = makeSource(ctx, L, t0, len, ts, dv.pitchRatio);
    if (L.filter) {
      const f = ctx.createBiquadFilter();
      f.type = L.filter.type ?? 'lowpass';
      f.Q.value = L.filter.q ?? 0.707;
      schedule(f.frequency, L.filter.cutoff, t0, ts, dv.cutoffRatio * dv.pitchRatio, 'exp');
      node.connect(f);
      node = f;
    }
    const env = ctx.createGain();
    env.gain.value = 0;
    scheduleEnv(env.gain, L.env, t0, len, ts);
    const g = ctx.createGain();
    g.gain.value = 10 ** (((L.gain_db ?? 0) + dv.layerGain()) / 20);
    node.connect(env);
    node = env;
    if (L.tremolo) {
      // level flutters between 1 and 1 - depth at rate_hz
      const depth = L.tremolo.depth ?? 0.6;
      const trem = ctx.createGain();
      trem.gain.value = 1 - depth / 2;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = L.tremolo.rate_hz ?? 6;
      const amt = ctx.createGain();
      amt.gain.value = depth / 2;
      lfo.connect(amt).connect(trem.gain);
      lfo.start(t0);
      lfo.stop(t0 + len + 0.01);
      node.connect(trem);
      node = trem;
    }
    node.connect(g).connect(sum);
  }

  const buf = await ctx.startRendering();
  return trimTail(buf, end + Math.min(tail, maxTail));
}

/** Cut after the last sample within 70 dB of the peak, then a 5 ms fade. */
function trimTail(buf, maxEnd) {
  const d = buf.getChannelData(0);
  let peak = 0;
  for (let i = 0; i < d.length; i++) peak = Math.max(peak, Math.abs(d[i]));
  const floor = peak * 10 ** (-70 / 20);
  let last = Math.min(d.length - 1, Math.ceil((maxEnd + 0.02) * SR));
  while (last > 0 && Math.abs(d[last]) < floor) last--;
  const fade = Math.ceil(TAIL * SR);
  const n = Math.min(d.length, last + fade);
  for (let i = 0; i < fade; i++) {
    const k = n - fade + i;
    if (k >= 0) d[k] *= 1 - i / fade;
  }
  const out = new AudioBuffer({ length: Math.max(n, 1), numberOfChannels: 1, sampleRate: SR });
  out.copyToChannel(d.subarray(0, n), 0);
  return out;
}

// ---------------------------------------------------------------- level
/** Loudest 200 ms RMS in dBFS (a stand-in for the sfx renderer's momentary loudness). */
export function loudestDb(buf) {
  const d = buf.getChannelData(0);
  const w = Math.floor(0.2 * SR);
  const hop = Math.floor(0.01 * SR);
  let best = 0;
  for (let s = 0; s < d.length; s += hop) {
    let acc = 0;
    const e = Math.min(d.length, s + w);
    for (let i = s; i < e; i++) acc += d[i] * d[i];
    best = Math.max(best, acc / w);
  }
  return 10 * Math.log10(best + 1e-12);
}

/** Scale to a shared loudness plus trim; a soft knee keeps peaks under the ceiling. */
export function level(buf, targetDb, trimDb, ceiling = 0.89) {
  const d = buf.getChannelData(0);
  const g = 10 ** ((targetDb + trimDb - loudestDb(buf)) / 20);
  const knee = ceiling * 0.7;
  for (let i = 0; i < d.length; i++) {
    let x = d[i] * g;
    const a = Math.abs(x);
    if (a > knee) x = Math.sign(x) * (knee + (ceiling - knee) * Math.tanh((a - knee) / (ceiling - knee)));
    d[i] = x;
  }
  return buf;
}

/** All variants of one sound, levelled. */
export async function renderSound(sound, project) {
  const n = sound.variants ?? project.variants ?? 4;
  const out = [];
  for (let v = 0; v < n; v++) {
    const b = await renderVariant(sound, v, { seed: project.seed, tiltDb: project.style?.tilt_db ?? 0 });
    out.push(level(b, -16, sound.trim_db ?? 0));
  }
  return out;
}
