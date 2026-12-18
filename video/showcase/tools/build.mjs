// Generator for this edit: the shot list, callouts, transitions and audio levels live in SCENES below.
// Run: node tools/build.mjs . (from video/showcase). It REWRITES index.html and compositions/*.html,
// so edits made in Studio are lost: change the shot list here, or edit the HTML and stop using this.
// Generates the Last Sound showcase HyperFrames project (index.html + compositions/*.html).
// Usage: node build.mjs <projectDir>
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const P = process.argv[2];
const FPS = 30;
const r3 = (v) => Math.round(v * 1000) / 1000;
const fr = (v) => Math.round(v * FPS) / FPS; // snap to frame

// ---------- shot list ----------
const S = (src, a, b, o = {}) => ({ src, a, b, rate: 1, tin: 'cut', ...o });
const SCENES = [
  { id: 'hook', lufs: -14, shots: [S('foot8', 60.0, 64.3, { tin: 'start' })], out: 'swallow' },
  {
    id: 'intro', lufs: -16, shots: [
      S('foot1', 0.6, 2.25, { tin: 'fromblack' }),
      S('foot1', 2.25, 25.9, { tin: 'cont' }),
      S('foot1', 25.9, 29.4, { tin: 'cont', rate: 0.6 }),
      S('foot1', 29.4, 32.8, { tin: 'cont', rate: 0.8 }),
      S('foot1', 32.8, 35.0, { tin: 'cont', rate: 0.6, push: { s: 1.42, x: 960, y: 520 } }),
      S('foot1', 35.0, 39.5, { tin: 'cont' }),
      S('foot1', 39.5, 42.0, { tin: 'cont', rate: 0.75, push: { s: 1.4, x: 960, y: 560 } }),
      S('foot1', 42.0, 52.0, { tin: 'cont' }),
    ],
    out: 'xfade',
    callouts: [
      { keys: ['up'], main: 'Strikes straight ahead', sub: 'One monster', src: 'foot1', a: 23.0, b: 25.85, press: [24.66] },
      { keys: ['down'], main: 'Hits everything around you', src: 'foot1', a: 25.95, b: 27.12, press: [26.16] },
      { keys: ['left'], main: 'Shoots the farthest monster', sub: 'Even far away', src: 'foot1', a: 27.18, b: 28.6, press: [27.28] },
      { keys: ['right'], main: 'Sweeps a cone ahead', sub: 'The whole group at once', src: 'foot1', a: 28.66, b: 29.95, press: [28.84] },
      { keys: ['Shift'], main: 'Dash', sub: 'Nothing can hit you mid-dash', src: 'foot1', a: 30.0, b: 32.6, press: [31.16] },
      { keys: ['left', 'right', 'Enter'], main: 'Choose your next skill', sub: 'Pick with the arrows, take it with Enter', src: 'foot1', a: 32.95, b: 34.95 },
      { keys: ['up', 'down', 'left'], main: 'Three beats in a row = combo', sub: 'Echo', src: 'foot1', a: 35.2, b: 39.4, press: [35.9, 37.35, 38.38] },
      { keys: ['Q', 'E'], main: 'Switch instrument', sub: 'Each one plays its own version of every skill', src: 'foot1', a: 39.6, b: 42.6 },
    ],
  },
  {
    id: 'gridlock', lufs: -15, overlapIn: 0.5, shots: [
      S('foot2', 1.0, 4.2, { tin: 'xfade' }),
      S('foot2', 18.2, 22.5, { tin: 'whip-l' }),
      S('foot2', 36.25, 38.2, { tin: 'flash', rate: 0.5 }),
      S('foot2', 59.6, 63.4, { tin: 'whip-r' }),
      S('foot2', 64.4, 67.8, { tin: 'dissolve' }),
      S('foot2', 70.2, 74.0, { tin: 'dissolve' }),
      S('foot3', 4.2, 9.3, { tin: 'dissolve' }),
    ],
    out: 'bloom',
    callouts: [
      { main: 'Fill the Sound bar to level up', sub: 'Learn a new skill, or make one stronger', src: 'foot2', a: 36.3, b: 38.15 },
      { main: 'Free a musician from a cage', sub: 'Each one gives a page of music', src: 'foot2', a: 59.7, b: 62.3 },
    ],
  },
  {
    id: 'subway', lufs: -15, shots: [
      S('foot3', 11.6, 16.6, { tin: 'bloomin' }),
      S('foot4', 3.4, 7.2, { tin: 'whip-l' }),
      S('foot4', 12.6, 15.0, { tin: 'whip-r' }),
      S('foot5', 8.4, 11.6, { tin: 'flash' }),
      S('foot5', 26.4, 28.0, { tin: 'whip-l' }),
      S('foot5', 33.2, 36.6, { tin: 'flash' }),
      S('foot5', 43.0, 46.4, { tin: 'dissolve' }),
    ],
    out: 'irisout',
  },
  {
    id: 'plaza', lufs: -15, overlapIn: 0.6, iris: { x: 940, y: 375 }, shots: [
      S('foot6', 10.2, 12.0, { tin: 'iris' }),
      S('foot6', 28.0, 31.0, { tin: 'dissolve' }),
      S('foot7', 3.2, 7.4, { tin: 'whip-l' }),
      S('foot7', 23.5, 26.8, { tin: 'flash' }),
      S('foot8', 1.0, 5.4, { tin: 'flash' }),
      S('foot8', 9.6, 13.8, { tin: 'dissolve' }),
    ],
    out: 'curtain',
  },
  {
    id: 'boss', lufs: -14.5, shots: [
      S('foot8', 23.8, 30.4, { tin: 'curtain' }),
      S('foot8', 31.6, 34.4, { tin: 'whip-l' }),
      S('foot8', 37.4, 40.6, { tin: 'whip-r' }),
      S('foot8', 47.0, 57.3, { tin: 'dissolve' }),
      S('foot8', 72.6, 76.0, { tin: 'flash' }),
      S('foot8', 81.8, 90.0, { tin: 'dissolve' }),
    ],
    out: 'contout',
    callouts: [
      { main: 'Chain skills, and the song grows', sub: 'Every skill adds Hits: more music, more damage', src: 'foot8', a: 47.4, b: 51.6 },
    ],
  },
  {
    id: 'ending', lufs: -16, shots: [S('foot8', 90.0, 116.2, { tin: 'contin' })], hold: 2.6,
  },
];

// ---------- media facts ----------
const DUR = {};
for (let i = 1; i <= 8; i++) {
  DUR['foot' + i] = +execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', path.join(P, 'assets/video/foot' + i + '.mp4')]).toString().trim();
}
function loud(src, a, b) {
  const out = execFileSync('ffmpeg', ['-hide_banner', '-nostats', '-ss', String(a), '-t', String(Math.max(0.5, b - a)), '-i', path.join(P, 'assets/audio/' + src + '.m4a'), '-af', 'ebur128=peak=true', '-f', 'null', '-'], { stdio: ['ignore', 'pipe', 'pipe'] });
  return out.toString();
}
function measure(src, a, b) {
  let txt;
  try {
    txt = execFileSync('ffmpeg', ['-hide_banner', '-nostats', '-ss', String(a), '-t', String(Math.max(0.5, b - a)), '-i', path.join(P, 'assets/audio/' + src + '.m4a'), '-af', 'ebur128=peak=true', '-f', 'null', '-'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (e) { txt = String(e.stderr || ''); }
  // ffmpeg writes the summary to stderr; execFileSync returns stdout only, so rerun capturing stderr
  return txt;
}
function measure2(src, a, b) {
  const r = require_spawn('ffmpeg', ['-hide_banner', '-nostats', '-ss', String(a), '-t', String(Math.max(0.5, b - a)), '-i', path.join(P, 'assets/audio/' + src + '.m4a'), '-af', 'ebur128=peak=true', '-f', 'null', '-']);
  const s = r.stderr.toString();
  const I = +(s.match(/I:\s+(-?[\d.]+) LUFS/g) || []).pop()?.match(/(-?[\d.]+)/)[1];
  const pk = +(s.match(/Peak:\s+(-?[\d.]+) dBFS/g) || []).pop()?.match(/(-?[\d.]+)/)[1];
  return { I, pk };
}
import { spawnSync } from 'node:child_process';
function require_spawn(cmd, args) { return spawnSync(cmd, args, { encoding: 'buffer' }); }

// ---------- layout in time ----------
const OVL = { dissolve: 0.45, 'whip-l': 0.3, 'whip-r': 0.3 };
let abs = 0;
const SFX = [];
for (const sc of SCENES) {
  sc.start = abs - (sc.overlapIn || 0);
  if (sc.still) { sc.dur = sc.dur; abs = sc.start + sc.dur; continue; }
  let t = 0;
  sc.shots.forEach((sh, i) => {
    sh.dur = (sh.b - sh.a) / sh.rate;
    const ov = i === 0 ? 0 : (OVL[sh.tin] || 0);
    sh.start = fr(i === 0 ? 0 : t - ov);
    sh.dur = fr(sh.dur);
    t = sh.start + sh.dur;
  });
  sc.dur = fr(t + (sc.hold || 0));
  abs = sc.start + sc.dur;
}
const TOTAL = fr(abs);

// local time of a source instant inside a scene
function loc(sc, src, t) {
  let best = null;
  for (const sh of sc.shots) if (sh.src === src && t >= sh.a - 1e-6 && t <= sh.b + 1e-6) best = sh;
  if (!best) throw new Error(`no shot for ${src}@${t} in ${sc.id}`);
  return best.start + (t - best.a) / best.rate;
}

// ---------- shared CSS ----------
const CSS = (id) => `
#root{position:absolute;inset:0;overflow:hidden;background:transparent;font-family:"EB Garamond",serif}
#${id}-stage{position:absolute;inset:0;overflow:hidden}
.mv,.crop,.cam{position:absolute;inset:0}
.crop{transform:scale(1.04);transform-origin:50% 100%}
.cam video,.cam img{position:absolute;left:0;top:0;width:1920px;height:1080px;object-fit:cover}
.fx{position:absolute;inset:0;pointer-events:none;opacity:0}
.fx-white{background:radial-gradient(ellipse 70% 70% at 50% 45%,#fffaf0 0%,#f7e8cc 62%,#ead3a6 100%)}
.fx-black{background:#000}
.co{position:absolute;left:0;top:0;width:1920px;height:1080px;pointer-events:none}
.co-shade{position:absolute;left:0;bottom:0;width:1500px;height:520px;opacity:0;background:radial-gradient(ellipse 52% 48% at 26% 74%,rgba(20,19,15,.82) 0%,rgba(20,19,15,.55) 45%,rgba(20,19,15,0) 100%)}
.co-in{position:absolute;left:150px;bottom:170px;display:flex;align-items:center;gap:30px;opacity:0}
.co-keys{display:flex;gap:12px;flex:none}
.key{min-width:76px;height:76px;padding:0 18px;border-radius:14px;background:rgba(20,19,15,.9);border:2px solid rgba(207,200,186,.55);color:#d9a35b;font:600 34px/72px "EB Garamond",serif;text-align:center;box-shadow:0 6px 0 rgba(0,0,0,.5);display:flex;align-items:center;justify-content:center}
.key svg{width:40px;height:40px;fill:currentColor}
.co-txt{display:flex;flex-direction:column}
.co-main{color:#f1eadc;font:500 54px/1.08 "EB Garamond",serif;text-shadow:0 2px 14px rgba(0,0,0,.7);white-space:nowrap}
.co-sub{color:#d6cfc1;font:400 32px/1.2 "EB Garamond",serif;margin-top:6px;text-shadow:0 2px 10px rgba(0,0,0,.7);white-space:nowrap}
.co-sub b{color:#d9a35b;font-weight:600}
.curtain{position:absolute;top:-20px;width:1010px;height:1120px;background:
  linear-gradient(180deg,rgba(0,0,0,.35) 0%,rgba(0,0,0,0) 18%,rgba(0,0,0,0) 80%,rgba(0,0,0,.55) 100%),
  repeating-linear-gradient(90deg,#2a0709 0px,#5c1419 22px,#7a1f24 34px,#4a0f13 50px,#2a0709 72px)}
.curtain.l{left:-1010px;box-shadow:12px 0 30px rgba(0,0,0,.6)}
.curtain.r{left:1920px;box-shadow:-12px 0 30px rgba(0,0,0,.6)}
.row-hi{position:absolute;left:760px;width:420px;height:30px;opacity:0;mix-blend-mode:screen;background:radial-gradient(ellipse 50% 50% at 50% 50%,rgba(217,163,91,.75) 0%,rgba(217,163,91,0) 100%)}
`;

const ARROW = { up: 0, right: 90, down: 180, left: 270 };
const keyHTML = (k, id) => ARROW[k] !== undefined
  ? `<div class="key" id="${id}"><svg viewBox="0 0 24 24" style="transform:rotate(${ARROW[k]}deg)"><path d="M12 3 4.5 11.5h5V21h5v-9.5h5z"/></svg></div>`
  : `<div class="key" id="${id}">${k}</div>`;

// ---------- scene builders ----------
function sceneFile(sc) {
  const id = sc.id;
  const html = [];
  const js = [];
  const T = (v) => r3(v);
  let z = 1;
  if (sc.still) {
    // recap: the Paused screen with its controls list, pushed in, each row lit in turn
    const rows = [724.5, 750, 777, 804, 831];
    html.push(`<div class="mv" data-layout-allow-overflow id="${id}-m0" style="z-index:1"><div class="crop"><div class="cam" id="${id}-c0">
      <img id="${id}-img" class="clip" src="assets/stills/pause-gridlock.png" data-start="0" data-duration="${T(sc.dur)}" data-track-index="1" data-hf-media-start-basis="local" alt="Paused screen with the controls list" />
      ${rows.map((y, i) => `<div class="row-hi" id="${id}-hi${i}" style="top:${y - 15}px"></div>`).join('\n      ')}
    </div></div></div>`);
    js.push(`tl.fromTo("#${id}-stage",{opacity:0},{opacity:1,duration:${sc.overlapIn},ease:"power1.inOut"},0);`);
    js.push(`tl.fromTo("#${id}-c0",{scale:1,transformOrigin:"962px 778px"},{scale:1.85,transformOrigin:"962px 778px",duration:0.9,ease:"power2.inOut",immediateRender:false},0.55);`);
    rows.forEach((y, i) => {
      const t0 = 1.5 + i * 0.62;
      js.push(`tl.fromTo("#${id}-hi${i}",{opacity:0},{opacity:1,duration:0.16,ease:"power2.out",immediateRender:false},${T(t0)});`);
      js.push(`tl.fromTo("#${id}-hi${i}",{opacity:1},{opacity:0,duration:0.3,ease:"power1.in",immediateRender:false},${T(t0 + 0.55)});`);
    });
    js.push(`tl.fromTo("#${id}-c0",{scale:1.85},{scale:1,transformOrigin:"962px 778px",duration:0.75,ease:"power2.inOut",immediateRender:false},${T(sc.dur - 0.8)});`);
    return wrap(sc, html, js);
  }
  sc.shots.forEach((sh, i) => {
    const lane = 1 + (i % 2);
    const rate = sh.rate !== 1 ? ` data-playback-rate="${sh.rate}"` : '';
    html.push(`<div class="mv" data-layout-allow-overflow id="${id}-m${i}" style="z-index:${z++}"><div class="crop"><div class="cam" id="${id}-c${i}">
      <video id="${id}-v${i}" class="clip" src="assets/video/${sh.src}.mp4" data-start="${T(sh.start)}" data-duration="${T(sh.dur)}" data-media-start="${T(sh.a)}"${rate} data-track-index="${lane}" data-hf-media-start-basis="local" muted playsinline></video>
    </div></div></div>`);
    // transitions in
    const s = sh.start;
    if (sh.tin === 'dissolve') {
      js.push(`tl.fromTo("#${id}-m${i}",{opacity:0},{opacity:1,duration:${OVL.dissolve},ease:"power1.inOut",immediateRender:false},${T(s)});`);
    } else if (sh.tin === 'whip-l' || sh.tin === 'whip-r') {
      const d = sh.tin === 'whip-l' ? -1 : 1;
      js.push(`tl.fromTo("#${id}-m${i - 1}",{x:0},{x:${d * 1920},duration:${OVL[sh.tin]},ease:"power3.inOut",immediateRender:false},${T(s)});`);
      js.push(`tl.fromTo("#${id}-m${i}",{x:${-d * 1920}},{x:0,duration:${OVL[sh.tin]},ease:"power3.inOut",immediateRender:false},${T(s)});`);
      SFX.push({ at: sc.start + s + 0.15 - 0.065, kind: 'whoosh' });
    } else if (sh.tin === 'flash') {
      js.push(`tl.fromTo("#${id}-flash",{opacity:0},{opacity:0.88,duration:0.1,ease:"power2.in",immediateRender:false},${T(s - 0.1)});`);
      js.push(`tl.fromTo("#${id}-flash",{opacity:0.88},{opacity:0,duration:0.38,ease:"power2.out",immediateRender:false},${T(s)});`);
    } else if (sh.tin === 'xfade') {
      // scene-level cross dissolve: this scene's stage fades in over the last frames of the one before
      js.push(`tl.fromTo("#${id}-stage",{opacity:0},{opacity:1,duration:${sc.overlapIn},ease:"power1.inOut"},0);`);
    } else if (sh.tin === 'fromblack') {
      js.push(`tl.fromTo("#${id}-black",{opacity:1},{opacity:0,duration:0.6,ease:"power2.out",immediateRender:false},${T(s)});`);
    } else if (sh.tin === 'bloomin') {
      js.push(`tl.fromTo("#${id}-white",{opacity:1},{opacity:0,duration:0.75,ease:"power2.out",immediateRender:false},${T(s)});`);
    } else if (sh.tin === 'iris') {
      const { x, y } = sc.iris;
      js.push(`tl.fromTo("#${id}-stage",{clipPath:"circle(0px at ${x}px ${y}px)"},{clipPath:"circle(2300px at ${x}px ${y}px)",duration:${sc.overlapIn},ease:"power2.in",immediateRender:false},0);`);
    } else if (sh.tin === 'curtain') {
      js.push(`tl.fromTo("#${id}-cl",{x:1010,scaleX:1},{x:0,scaleX:0.82,transformOrigin:"0% 50%",duration:1.05,ease:"power2.inOut",immediateRender:false},0.12);`);
      js.push(`tl.fromTo("#${id}-cr",{x:-1010,scaleX:1},{x:0,scaleX:0.82,transformOrigin:"100% 50%",duration:1.05,ease:"power2.inOut",immediateRender:false},0.12);`);
    }
    if (sh.push) {
      const { s: k, x, y } = sh.push;
      js.push(`tl.fromTo("#${id}-c${i}",{scale:1,transformOrigin:"${x}px ${y}px"},{scale:${k},transformOrigin:"${x}px ${y}px",duration:0.6,ease:"power2.inOut",immediateRender:false},${T(s)});`);
      js.push(`tl.fromTo("#${id}-c${i}",{scale:${k}},{scale:1,transformOrigin:"${x}px ${y}px",duration:0.5,ease:"power2.inOut",immediateRender:false},${T(s + sh.dur - 0.5)});`);
    }
  });
  const last = sc.shots[sc.shots.length - 1];
  const end = sc.dur;
  // overlays
  html.push(`<div data-layout-allow-occlusion class="fx fx-white" id="${id}-flash" style="z-index:40"></div>`);
  html.push(`<div data-layout-allow-occlusion class="fx fx-white" id="${id}-white" style="z-index:41"></div>`);
  html.push(`<div data-layout-allow-occlusion class="fx fx-black" id="${id}-black" style="z-index:42"></div>`);
  if (sc.out === 'curtain' || last.tin === 'curtain' || sc.shots[0].tin === 'curtain') {
    html.push(`<div data-layout-allow-overflow data-layout-allow-occlusion class="curtain l" id="${id}-cl" style="z-index:45"></div><div data-layout-allow-overflow data-layout-allow-occlusion class="curtain r" id="${id}-cr" style="z-index:45"></div>`);
  }
  if (sc.shots[0].tin === 'curtain') {
    js.push(`tl.set("#${id}-cl",{x:1010},0);tl.set("#${id}-cr",{x:-1010},0);`);
  }
  if (sc.out === 'swallow') {
    js.push(`tl.fromTo("#${id}-c0",{scale:1,transformOrigin:"50% 45%"},{scale:1.14,transformOrigin:"50% 45%",duration:0.85,ease:"power3.in",immediateRender:false},${T(end - 0.85)});`);
    js.push(`tl.fromTo("#${id}-black",{opacity:0},{opacity:1,duration:0.8,ease:"power2.in",immediateRender:false},${T(end - 0.85)});`);
    SFX.push({ at: sc.start + end - 0.9, kind: 'impact1' });
  } else if (sc.out === 'bloom') {
    js.push(`tl.fromTo("#${id}-white",{opacity:0},{opacity:1,duration:0.5,ease:"power2.in",immediateRender:false},${T(end - 0.5)});`);
  } else if (sc.out === 'curtain') {
    js.push(`tl.fromTo("#${id}-cl",{x:0},{x:1010,duration:0.62,ease:"power3.inOut",immediateRender:false},${T(end - 0.65)});`);
    js.push(`tl.fromTo("#${id}-cr",{x:0},{x:-1010,duration:0.62,ease:"power3.inOut",immediateRender:false},${T(end - 0.65)});`);
    SFX.push({ at: sc.start + end - 0.65 - 0.4, kind: 'curtain' });
  }
  if (sc.hold) {
    // ending: the title screen still holds after the footage
    html.push(`<div class="mv" data-layout-allow-overflow id="${id}-hold" style="z-index:${z++}"><div class="crop"><div class="cam">
      <img id="${id}-still" class="clip" src="assets/stills/title-end.png" data-start="${T(last.start + last.dur)}" data-duration="${T(sc.hold)}" data-track-index="2" data-hf-media-start-basis="local" alt="Last Sound title screen" />
    </div></div></div>`);
    js.push(`tl.fromTo("#${id}-black",{opacity:0},{opacity:1,duration:1.2,ease:"power1.in",immediateRender:false},${T(end - 1.25)});`);
  }
  // callouts
  (sc.callouts || []).forEach((c, ci) => {
    const t0 = loc(sc, c.src, c.a), t1 = loc(sc, c.src, c.b);
    const cid = `${id}-co${ci}`;
    const keys = (c.keys || []).map((k, ki) => keyHTML(k, `${cid}-k${ki}`)).join('');
    html.push(`<div class="co clip" id="${cid}" data-start="${T(t0)}" data-duration="${T(t1 - t0)}" data-track-index="3" style="z-index:50">
      <div class="co-shade" id="${cid}-sh"></div>
      <div class="co-in" id="${cid}-in">${keys ? `<div class="co-keys" id="${cid}-keys">${keys}</div>` : ''}<div class="co-txt"><div class="co-main" id="${cid}-main">${c.main}</div>${c.sub ? `<div class="co-sub" id="${cid}-sub">${c.sub}</div>` : ''}</div></div>
    </div>`);
    js.push(`tl.fromTo("#${cid}-sh",{opacity:0},{opacity:1,duration:0.25,ease:"power1.out",immediateRender:false},${T(t0)});`);
    js.push(`tl.fromTo("#${cid}-in",{opacity:0},{opacity:1,duration:0.12,ease:"power1.out",immediateRender:false},${T(t0)});`);
    if (keys) js.push(`tl.fromTo("#${cid}-keys",{scale:0.82},{scale:1,transformOrigin:"0% 50%",duration:0.42,ease:"back.out(1.7)",immediateRender:false},${T(t0)});`);
    js.push(`tl.fromTo("#${cid}-main",{opacity:0,filter:"blur(8px)"},{opacity:1,filter:"blur(0px)",duration:0.18,ease:"power4.out",immediateRender:false},${T(t0 + 0.06)});`);
    if (c.sub) js.push(`tl.fromTo("#${cid}-sub",{opacity:0,filter:"blur(8px)"},{opacity:1,filter:"blur(0px)",duration:0.18,ease:"power4.out",immediateRender:false},${T(t0 + 0.16)});`);
    (c.press || []).forEach((p, pi) => {
      const tp = loc(sc, c.src, p);
      const kid = `#${cid}-k${Math.min(pi, (c.keys || []).length - 1)}`;
      js.push(`tl.fromTo("${kid}",{backgroundColor:"#d9a35b",color:"#14130f",scale:0.9},{backgroundColor:"rgba(20,19,15,0.9)",color:"#d9a35b",scale:1,duration:0.45,ease:"power2.out",immediateRender:false},${T(tp)});`);
    });
    js.push(`tl.fromTo("#${cid}-in",{opacity:1,filter:"blur(0px)"},{opacity:0,filter:"blur(6px)",duration:0.2,ease:"power2.in",immediateRender:false},${T(t1 - 0.24)});`);
    js.push(`tl.fromTo("#${cid}-sh",{opacity:1},{opacity:0,duration:0.24,ease:"power1.in",immediateRender:false},${T(t1 - 0.26)});`);
  });
  return wrap(sc, html, js);
}

function wrap(sc, html, js) {
  const id = sc.id;
  return `<template id="${id}-template">
  <style>${CSS(id)}</style>
  <div id="root" data-composition-id="${id}" data-width="1920" data-height="1080">
    <div id="${id}-stage">
    ${html.join('\n    ')}
    </div>
  </div>
  <script>
    const tl = gsap.timeline({ paused: true });
    ${js.join('\n    ')}
    tl.set({}, {}, ${r3(sc.dur)});
    window.__timelines["${id}"] = tl;
  </script>
</template>
`;
}

// ---------- audio (root) ----------
const AUDIO = [];
function pushAudio(o) { AUDIO.push(o); }
for (const sc of SCENES) {
  if (sc.still) continue;
  // chains: a non-cont shot plus following cont shots share one gain
  const chains = [];
  sc.shots.forEach((sh) => { if (sh.tin === 'cont' && chains.length) chains[chains.length - 1].push(sh); else chains.push([sh]); });
  chains.forEach((ch, ci) => {
    const src = ch[0].src;
    const m = measure2(src, ch[0].a, ch[ch.length - 1].b);
    let target = sc.lufs;
    let g = isFinite(m.I) && m.I > -60 ? target - m.I : 0;
    if (isFinite(m.pk)) g = Math.min(g, -1.5 - m.pk);
    g = Math.max(-12, Math.min(9.5, g));
    const vol = r3(Math.pow(10, g / 20));
    ch.forEach((sh, k) => {
      const idx = sc.shots.indexOf(sh);
      const next = sc.shots[idx + 1];
      const first = k === 0, lastInChain = k === ch.length - 1;
      // handles
      let pre = 0, fin = 0.03, post = 0, fout = 0.03;
      if (first) {
        const t = sh.tin;
        if (t === 'dissolve' || t === 'whip-l' || t === 'whip-r') { pre = 0.2; fin = 0.35; }
        else if (t === 'flash') { pre = 0.05; fin = 0.1; }
        else if (t === 'cut') { pre = 0; fin = 0.35; }
        else if (t === 'xfade') { pre = 0; fin = 0.5; } // no pre-roll: the source's frames before a are the pause menu
        else if (t === 'contin') { pre = 0; fin = 0.03; }
        else if (t === 'start') { pre = 0; fin = 0.06; }
        else { pre = 0.3; fin = 0.6; }
      }
      if (lastInChain) {
        const t = next ? next.tin : sc.out;
        if (t === 'dissolve' || t === 'whip-l' || t === 'whip-r') { post = 0.2; fout = 0.35; }
        else if (t === 'flash') { post = 0.12; fout = 0.2; }
        else if (t === 'swallow') { post = 0; fout = 0.85; }
        else if (t === 'tail') { post = 4.6; fout = 2.6; }
        else if (t === 'contout') { post = 0; fout = 0.03; }
        else if (!next && sc.hold) { post = sc.hold * sh.rate; fout = 2.2; }
        else { post = 0.4; fout = 0.7; }
      }
      const ms = Math.max(0, sh.a - pre * sh.rate);
      const realPre = (sh.a - ms) / sh.rate;
      const me = Math.min(DUR[src] - 0.05, sh.b + post * sh.rate);
      const realPost = (me - sh.b) / sh.rate;
      pushAudio({
        id: `a-${sc.id}-${sc.shots.indexOf(sh)}`, src, start: fr(sc.start + sh.start - realPre), dur: fr((me - ms) / sh.rate),
        ms: r3(ms), rate: sh.rate, vol, fin: Math.min(fin, (me - ms) / sh.rate / 2), fout: Math.min(fout, (me - ms) / sh.rate / 2), meas: m, g,
      });
    });
  });
}
// alternate lanes so overlapping audio never shares a lane
AUDIO.sort((a, b) => a.start - b.start);
const laneEnd = [];
for (const a of AUDIO) {
  let l = 0;
  while (laneEnd[l] !== undefined && laneEnd[l] > a.start - 0.05) l++;
  laneEnd[l] = a.start + a.dur;
  a.lane = 10 + l;
}

const SCENE_FILES = SCENES.map((sc) => [sc.id, sceneFile(sc)]);
// SFX: boss name, riser into the final burst
const boss = SCENES.find((s) => s.id === 'boss');
SFX.push({ at: boss.start + loc(boss, 'foot8', 27.75), kind: 'impact2' });
const ending = SCENES.find((s) => s.id === 'ending');
SFX.push({ at: ending.start + 0.7 - 3.47, kind: 'riser' }); // burst at foot8 90.7
let wi = 0;
const SFXEL = SFX.filter((s) => s.kind !== 'none').map((s, i) => {
  const base = { id: `sfx-${i}` };
  if (s.kind === 'whoosh') { const v = [0.32, 0.24, 0.28][wi++ % 3]; return { ...base, file: 'whoosh-short', start: fr(s.at), dur: 0.57, vol: v, ms: 0, fin: 0, fout: 0.15 }; }
  if (s.kind === 'impact1') return { ...base, file: 'impact-bass-1', start: fr(s.at), dur: 2.0, vol: 0.55, ms: 0, fin: 0, fout: 0.8 };
  if (s.kind === 'impact2') return { ...base, file: 'impact-bass-2', start: fr(s.at), dur: 2.4, vol: 0.4, ms: 0, fin: 0, fout: 0.9 };
  if (s.kind === 'curtain') return { ...base, file: 'whoosh-cinematic', start: fr(s.at), dur: 1.8, vol: 0.42, ms: 0.4, fin: 0.1, fout: 0.7 };
  if (s.kind === 'riser') return { ...base, file: 'riser', start: fr(s.at), dur: 4.6, vol: 0.32, ms: 0, fin: 0.8, fout: 1.0 };
}).sort((a, b) => a.start - b.start);
const sLane = [];
for (const a of SFXEL) { let l = 0; while (sLane[l] !== undefined && sLane[l] > a.start) l++; sLane[l] = a.start + a.dur; a.lane = 20 + l; }

// ---------- write ----------
fs.mkdirSync(path.join(P, 'compositions'), { recursive: true });
for (const [id, txt] of SCENE_FILES) fs.writeFileSync(path.join(P, 'compositions', id + '.html'), txt);

const hostLane = [];
const hosts = SCENES.map((sc, i) => {
  let l = 0; while (hostLane[l] !== undefined && hostLane[l] > sc.start + 1e-6) l++; hostLane[l] = sc.start + sc.dur;
  return `      <div id="${sc.id}" data-composition-id="${sc.id}" data-composition-src="compositions/${sc.id}.html" data-start="${r3(sc.start)}" data-duration="${r3(sc.dur)}" data-track-index="${1 + l}" data-track-kind="graphics" data-width="1920" data-height="1080" style="z-index:${i + 1}"></div>`;
});
const audioEls = AUDIO.map((a) => `      <audio id="${a.id}" class="clip" src="assets/audio/${a.src}.m4a" data-start="${r3(a.start)}" data-duration="${r3(a.dur)}" data-media-start="${a.ms}"${a.rate !== 1 ? ` data-playback-rate="${a.rate}"` : ''} data-volume="${a.vol}" data-fade-in="${r3(a.fin)}" data-fade-out="${r3(a.fout)}" data-track-index="${a.lane}"></audio>`);
const sfxEls = SFXEL.map((a) => `      <audio id="${a.id}" class="clip" src="assets/sfx/${a.file}.mp3" data-start="${r3(a.start)}" data-duration="${r3(a.dur)}"${a.ms ? ` data-media-start="${a.ms}"` : ''} data-volume="${a.vol}"${a.fin ? ` data-fade-in="${a.fin}"` : ''} data-fade-out="${a.fout}" data-track-index="${a.lane}"></audio>`);

const index = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=1920, height=1080" />
    <script src="https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js"></script>
    <style>
      * { margin: 0; padding: 0; box-sizing: border-box; }
      html, body { margin: 0; width: 1920px; height: 1080px; overflow: hidden; background: #000; }
      #root { position: relative; width: 100%; height: 100%; overflow: hidden; }
      #root > [data-composition-id] { position: absolute; inset: 0; }
      #ground { position: absolute; inset: 0; background: #000; }
    </style>
  </head>
  <body>
    <div id="root" data-composition-id="main" data-start="0" data-duration="${r3(TOTAL)}" data-width="1920" data-height="1080" data-motion-blur="on">
      <div id="ground"></div>
      <!-- scenes -->
${hosts.join('\n')}
      <!-- game audio, one clip per shot: crossfaded at every seam, levelled per scene -->
${audioEls.join('\n')}
      <!-- effects -->
${sfxEls.join('\n')}
    </div>
    <script>
      const tl = gsap.timeline({ paused: true });
      tl.set({}, {}, ${r3(TOTAL)});
      window.__timelines["main"] = tl;
    </script>
  </body>
</html>
`;
fs.writeFileSync(path.join(P, 'index.html'), index);

// report
console.log('TOTAL', TOTAL.toFixed(2), 's');
for (const sc of SCENES) console.log(sc.id.padEnd(9), 'start', sc.start.toFixed(2), 'dur', sc.dur.toFixed(2));
for (const a of AUDIO) console.log(a.id.padEnd(16), a.src, 'I', a.meas.I, 'pk', a.meas.pk, 'gain', a.g.toFixed(1), 'vol', a.vol);
console.log('SFX', SFXEL.map((s) => s.file + '@' + s.start.toFixed(2)).join(' '));
