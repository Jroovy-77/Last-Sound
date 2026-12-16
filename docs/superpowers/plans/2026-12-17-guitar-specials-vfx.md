# Guitar Specials VFX Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Redraw the 7 guitar specials with the normal-attack prototype helpers (brush shards + ink twins, flash/hold/cut, orange + white core, floor scars), keeping props and mechanics.

**Architecture:** `vfx.js` exposes its prototype helpers as `vfx.kit` and owns a `scars` instance; new `src/fx/guitarVfx.js` builds one visual function per guitar special on top of `kit`, exposed as `vfx.guitar`; `combat.js` passes it as `c.gfx`; guitar recipes in `specials.js` draw only through `c.gfx`. Drum/flute and `specialVfx.js` untouched.

**Tech Stack:** three.js, vitest, Vite.

**Spec:** `docs/superpowers/specs/2026-12-17-guitar-specials-vfx-design.md`

## Global Constraints
- three.js only; no game engine / Effekseer / Godot.
- Color `INSTRUMENT_INFO.guitar.color` (0xff9a3c) + white core; ink `0x0b0910`. Never `TINT` for guitar.
- No allocation per hit/tick: particles via `ink`/`glow`, floor marks via existing pools / `scars`.
- Lifetimes: shards 0.18–0.5 s, marks 0.26–0.5 s, debris 0.5–1.2 s (lasting props excepted).
- Strength scales with `c.k` (level 0.x–1); `calm` (reduced motion) → fewer pieces, no flicker.
- Do not edit `src/fx/specialVfx.js`, drum/flute recipes, `TINT`, `specialTint()`.

## Review Focus
- Many enemies (20+) caught by String Snare / Feedback Loop at once → particle budget holds, no frame spike (budget via existing `cn()`/LIVE_BUDGET in kit).
- Chain Strum with no target → still shows a short forward strike (current behaviour kept).
- Zone change / pause mid-Sustain or Snare → props removed (existing `lasting` end) and no orphan meshes.
- Encore pick that is never used (expires) → shatter VFX still plays once.
- Reduced motion → no blinking ghost / wobble beyond what exists today.

---

### Task 1: expose the kit + move scars into vfx

**Files:** Modify `src/fx/vfx.js`, `src/main.js`.

**Interfaces:**
- Produces: `vfx.kit = { shard, volley, impact, debris, dust, embers, ringBurst, soundWaves, soundArcs, blownDust, line, ring, scars, ink, glow, calm: () => boolean }` where `line`/`ring` are the existing `vfx.line(origin, dir, range, width, color)` / `vfx.ring(origin, radius, color)`, `scars` = `createScars(scene)` (`stroke(at, dir, color, size)`, `splat(at, color, size)`).
- `vfx.update(dt)` updates scars; `main.js` uses `vfx.kit.scars` and drops its own `createScars` + `scars.update`.

- [ ] Step 1: add `kit` to the returned object; create scars inside `createVfx`, update it in `update(dt)`.
- [ ] Step 2: main.js: replace `scars.` with `vfx.kit.scars.`, remove its import/creation/update.
- [ ] Step 3: `node --check src/fx/vfx.js src/main.js`; `npx vitest run` → 117 pass.
- [ ] Step 4: commit `fx: expose prototype kit, scars owned by vfx`.

### Task 2: guitarVfx skeleton + ctx wiring + test that guitar draws only through gfx

**Files:** Create `src/fx/guitarVfx.js`; modify `src/fx/vfx.js` (`guitar: createGuitarVfx(kit, scene)`), `src/combat/combat.js` (`gfx: vfx.guitar` in `specialContext`); Test `tests/guitarVfx.test.js`.

**Interfaces:**
- Produces `createGuitarVfx(kit, scene)` returning (all `k` = level strength, points are `{x,z}`):
  - `chainJump(from, to, k, i)` (i = jump index, smaller per jump), `chainMiss(from, dir, k)`
  - `sustainProp(at, k) -> { object, update(dt, ending, age), remove() }`, `sustainShot(from, to, k)`, `sustainEnd(at, k)`
  - `snareStrings(pts, k, duration) -> { remove() }`, `snareCatch(at, a, b, k)`
  - `power(o, dir, range, width, k)`
  - `feedbackPulse(at, radius, stacks, k)`
  - `serenadeCast(o, radius, k)`, `serenadeNotes(e, k) -> { update(dt, pos, a) }`, `serenadeBite(from, to, k)`
  - `encorePick(k) -> { object, update(age, pos), shatter(), remove() }`
- Test (fake ctx: `fx` and `gfx` are Proxies recording called method names and returning a stub `{object: new THREE.Group(), update(){}, remove(){}, shatter(){}}`; `after(t, fn)` runs fn; `addEffect` ticks the effect to its end; two enemies in range; `scene` = `new THREE.Scene()`):
  - `it('guitar specials draw only through gfx')`: for each of chain, sustain, snare, power, feedback, serenade, encore → `fxCalls` contains only `'calm'` reads (or is empty) and `gfxCalls.length > 0`.
  - `it('drum and flute specials still use fx')`: `pound` → `fxCalls.length > 0`, `gfxCalls` empty.

- [ ] Step 1: write the test; run → FAIL (gfx never called).
- [ ] Step 2: skeleton guitarVfx with every function above as working minimal bodies (use kit only); wire `vfx.guitar` and `gfx`.
- [ ] Step 3: commit skeleton + test (test still failing is OK only inside this task; finish Task 3 before committing if preferred).

### Task 3: switch the 7 guitar recipes to gfx (mechanics untouched)

**Files:** Modify `src/combat/specials.js` (guitar block only).

- [ ] Step 1: replace every `c.fx.*` visual and `prop(...)` in chain…encore with the matching `c.gfx.*` from Task 2 (`c.fx.calm` may stay). Hits, timers, targeting, `lasting`/`ticker` unchanged.
- [ ] Step 2: `npx vitest run` → all pass incl. both new tests.
- [ ] Step 3: commit `specials: guitar recipes draw through guitarVfx`.

### Task 4: the look of each special (per spec table)

**Files:** Modify `src/fx/guitarVfx.js` only.

Per spec table; values the spec pins: orange + white core everywhere, ink twins on every bright shard (via `kit.shard`/`volley`), each hit/catch/jump target gets `kit.impact` + `kit.scars.stroke`, ends/kills of props get shard burst + `kit.debris`. Power Chord is the biggest (widest `line` mark, densest volley, `soundArcs` forward, scar splat at end). Props: ghost guitar body+neck and pick = `MeshBasicMaterial` orange, `FX_LAYER`, plus a white inner copy at 0.6 scale for the core; strings = existing look redrawn via `kit.line`-style brush segment refreshed each ~0.3 s or a held mesh with the brush LINE shader.

- [ ] Step 1: implement one special at a time; after each, cast in game (`?zone=stage1&all`, god mode U), screenshot, no console errors.
- [ ] Step 2: score each screenshot with the effekseer-vfx:vfx-review rubric (readability, timing, color, shape language, layering); fix anything < pass.
- [ ] Step 3: `npx vitest run` + `npx vite build` pass; drum/flute special screenshots unchanged vs before.
- [ ] Step 4: commit `fx: guitar specials in prototype style`.

### Task 5: docs

**Files:** `.claude/skills/last-sound-vfx-style/SKILL.md`, `Context/quests/Q-20261217-vfx-hellclock-feel.md`, `ai-logs/DEVLOG.md`.

- [ ] Step 1: skill: guitar specials unlocked 2026-12-17, new reference = `guitarVfx.js`; `specialVfx.js` locked for drum/flute only.
- [ ] Step 2: quest + devlog entries with validation results. Commit.
