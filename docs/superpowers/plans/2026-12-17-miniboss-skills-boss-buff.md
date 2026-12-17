# Miniboss Skills + Final Boss Buff Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give The Hush a wide front sweep, give Iron Bellow a rolling storm ring + dash, apply both in stage 3, and make the final boss tankier and faster (numbers only).

**Architecture:** Pure-logic move runners in `src/entities/minibossSkills.js` (no DOM, no rendering; same event-list style as `bossSkills.js`), white-air VFX in `src/fx/minibossVfx.js` built from `vfx.kit`, and `src/entities/miniboss.js` only wires runner events to VFX, `enemies.hitPlayer` and movement. Boss buff is config-only.

**Tech Stack:** Vanilla JS (ES modules), three.js 0.187, Vite, Vitest (`npm test`).

**Spec:** `docs/superpowers/specs/2026-12-17-miniboss-skills-boss-buff-design.md`

## Global Constraints

- No game engine; three.js only (contest rule).
- Never edit locked VFX code: helpers/shaders in `src/fx/vfx.js`, `particles.js`, `specialVfx.js`, `guitarVfx.js`, `drumVfx.js`, `fluteVfx.js`, `outline.js`, `TINT`, `specialTint()`. The only allowed `vfx.js` change is one wiring line `api.miniboss = createMinibossVfx(api.kit, scene);` next to `api.drum` (same pattern as the instrument modules) plus its import.
- Miniboss VFX colours: `AIR 0xf4f2ee` (additive) and grey/ink dust (`0x3a3028`, `0x1a1620`, normal blend) only. No red, no instrument colours, no `RUST`.
- Every bright piece: white core + ink twin when it is a shard (comes free with `kit.shard`). No allocation per hit: meshes pooled, particles through `kit.ink` / `kit.glow`.
- Lingering effects pulse every 0.35–0.5 s; never fire a full `kit.ring` set every tick.
- A hit costs one heart through `enemies.hitPlayer(e, player)`; the kid's invulnerability already guards repeats.
- Every boss tell stays ≥ 0.9 s.
- Open Quest `Context/quests/Q-20261217-miniboss-skills.md` before editing; log the session in `ai-logs/` (contest rule).
- Do not touch the user's uncommitted edits in `src/main.js` / `src/world/tutorial.js`; this plan needs no change in either.

## Review Focus

1. **Stage 3, both minibosses mid-move at once** — each keeps its own sector/trail mesh; one never steals or hides the other's. Test in Task 4 (pool of 2, two concurrent handles).
2. **Miniboss stunned or killed mid-storm / mid-sweep** — move cancels, trail and sector vanish the same frame, no ghost wall left. Tests in Task 3 (`cancel()`) and Task 4 (`end()` hides mesh).
3. **Kid escaped the ring during the tell** — a kid already outside the ring is never pulled back in or hit by the trail. Test in Task 3.
4. **Kid dashes / rolls through a formed trail** — dash invulnerability blocks the heart loss but the trail still pushes back (spec: trail is a wall during invulnerability). Test in Task 3 (push event emitted regardless; heart logic stays in `hitPlayer`).
5. **Storm ring in a tight spot** — radius shrinks in 0.5 m steps to 3.5 m, else the move is skipped and the normal charge runs. Test in Task 3.

---

### Task 1: Quest file + final boss buff (numbers only)

**Files:**
- Create: `Context/quests/Q-20261217-miniboss-skills.md` (template in `Context/Agent-Handoff.md`; Files = every path in this plan)
- Modify: `src/config.js` (`BOSS` only)
- Test: `tests/bossSkills.test.js` (add one `describe`)

**Interfaces:** Produces new `BOSS` values read by `boss.js` / `bossSkills.js` unchanged.

- [ ] **Step 1: Write the failing test** `describe('boss buff (2026-12-17)')`:
  - `expect(BOSS.heartHp).toEqual([38, 48])`
  - `expect(BOSS.skills.rest).toEqual([1.1, 0.7])`, `expect(BOSS.skills.recover).toBe(0.45)`
  - `expect(BOSS.skills.slam.tell).toEqual([1.0, 0.9])`, `expect(BOSS.skills.wave.speed).toBe(9.5)`, `expect(BOSS.skills.suction.pullSpeed).toBe(2.6)`
  - `expect(BOSS.summon[0][0].every).toBe(10)`, `expect(BOSS.summon[1].map((s) => s.every)).toEqual([8, 12])`
  - every tell ≥ 0.9: `[...BOSS.skills.slam.tell, ...BOSS.skills.wave.tell, BOSS.skills.suction.tell].every((t) => t >= 0.9)`
- [ ] **Step 2:** `npx vitest run tests/bossSkills.test.js` → new test FAILS on `heartHp`.
- [ ] **Step 3:** Set those values in `BOSS` (`src/config.js`); touch nothing else in `BOSS`.
- [ ] **Step 4:** `npx vitest run tests/bossSkills.test.js tests/bossIntro.test.js tests/bossTell.test.js` → all PASS. If an existing test hard-codes an old number, update the number in the test, never the logic.
- [ ] **Step 5: Commit** `git commit -m "balance: final boss tankier and faster (numbers only)" -- src/config.js tests/bossSkills.test.js Context/quests/Q-20261217-miniboss-skills.md`

### Task 2: Sweep runner (The Hush)

**Files:**
- Modify: `src/config.js` (add `MINIBOSS.sweep`)
- Create: `src/entities/minibossSkills.js`
- Test: `tests/minibossSkills.test.js`

**Interfaces:**
- Config: `MINIBOSS.sweep = { range: 5.5, angle: 160, tell: 0.9, flash: 0.25, recover: 0.6, cooldown: 4, trigger: 1.2, push: 1.5 }`
- Produces `createSweep(cfg = MINIBOSS.sweep)` → `{ ready(ctx): bool, start(ctx): void, update(dt, ctx): Event[], cancel(): Event[], busy: bool, dir: {x,z}|null }`
  - `ctx = { me: {x,z}, kid: {x,z}, kidR: number, facing: {x,z} }`
  - `ready`: cooldown done, not busy, kid within `range * trigger` and inside the 160° sector in front (`facing`).
  - Events: `{type:'tell', at, dir, life: tell}` (from `start`), `{type:'flash'}` at `tell - flash`, `{type:'hit', at, dir, kidHit: bool, push: {x,z}}` at `tell` (push = unit side vector, the sweep's travel direction, times `push`), `{type:'end'}` after `recover`. `at`/`dir` are copies locked at `start`.
  - `cancel()` returns `[{type:'end'}]` if busy, else `[]`; cooldown still applies.
- Reuse `hitsCone` from `src/combat/attacks.js` for `kidHit`.

- [ ] **Step 1: Write failing tests** (deterministic, `DT = 1/60`, no rng needed):
  - `ready` false when kid behind (`kid` at `-facing * 2`), true when 3 m in front.
  - after `start`, exactly one `tell`, one `flash` at t≈0.65, one `hit` at t≈0.9, one `end` at t≈1.5 (±DT).
  - `hit.kidHit` true for kid 4 m straight ahead; false for kid 6.8 m ahead (> 5.5 + kidR); false for kid moved behind before the hit.
  - `dir` stays the `start` direction even if `ctx.kid` moves during the tell.
  - `ready` false again until 4 s after `end`; `cancel()` mid-tell returns `[{type:'end'}]` and no `hit` follows.
- [ ] **Step 2:** `npx vitest run tests/minibossSkills.test.js` → FAIL (module missing).
- [ ] **Step 3:** Implement `createSweep` + `MINIBOSS.sweep`.
- [ ] **Step 4:** Same command → PASS.
- [ ] **Step 5: Commit** `feat: miniboss sweep runner (logic + tests)`

### Task 3: Storm runner (Iron Bellow)

**Files:** Modify `src/config.js`, `src/entities/minibossSkills.js`, `tests/minibossSkills.test.js`

**Interfaces:**
- Config: `MINIBOSS.storm = { radius: 6, minRadius: 3.5, shrink: 0.5, samples: 24, tellMin: 1.0, tellSpeedMult: 3, laps: 1.5, rollTime: 3.5, trailThick: 0.8, pushBack: 1.2, dashTell: 0.6, dashOver: 3, daze: 1.5, cooldown: 9, trigger: 10 }`
- Produces pure helpers:
  - `fitStormRadius(center, cfg, blocked: (x, z) => bool): number|null` — tries `radius`, then −`shrink` down to `minRadius`; a radius fits when none of `samples` evenly spaced ring points is blocked; `null` if none fit.
  - `rolledCovers(storm, ang): bool` — whether angle `ang` around the centre lies on an arc already rolled (`storm.a0`, `storm.sign` ±1, `storm.swept` radians, all ≥ 2π = full ring).
- Produces `createStorm(cfg = MINIBOSS.storm)` → `{ ready(ctx), start(ctx): bool, update(dt, ctx): Event[], dashDone(hitWall: bool): void, cancel(): Event[], busy, state: {stage, center, r, a0, sign, swept, pos, dir}|null }`
  - `ctx = { me, kid, kidR, chaseSpeed, blocked(x, z) }`
  - `start` returns false (move skipped, caller uses the normal charge) when `fitStormRadius` gives `null`.
  - Stages: `tell` (move `me` toward nearest ring point at `chaseSpeed * tellSpeedMult`; runner owns `state.pos`; lasts until arrival and ≥ `tellMin`) → `roll` (pos on ring, `swept` grows to `laps * 2π` over `rollTime`) → `dashTell` (`dashTell` s, target = kid position at roll end, `dir` locked) → `dash` (runner does NOT move; caller moves at `ENEMIES.rammer.attack.speed` for `|target − pos| + dashOver` metres and calls `dashDone(hitWall: bool)`) → `daze` (`daze` s) → done.
  - Events: `{type:'tell', center, r, life}`, `{type:'roll'}`, `{type:'trail', push: {x,z}}` each frame the kid is at/after the ring band on a covered angle **and was inside the ring at roll start** (push = toward centre × `pushBack`), `{type:'body'}` when kid within `kidR + 1.2` of `pos` during roll, `{type:'dashTell', from, dir, length}`, `{type:'dash'}`, `{type:'daze', wall: bool}`, `{type:'end'}`.
  - `cancel()` → `[{type:'end'}]` when busy; `state` becomes `null`.

- [ ] **Step 1: Write failing tests:**
  - `fitStormRadius` open field → 6; wall that blocks only points beyond 5 m → 5; everything blocked → `null`.
  - `start` with all-blocked `blocked` returns false and `busy` stays false.
  - tell lasts exactly 1.0 s when `me` starts on the ring; lasts ≈ 1 + (distance/6) s when `me` starts 10 m out (chaseSpeed 2 × 3).
  - during roll, `state.pos` stays on the ring (|pos − center| = r ± 0.01) and `swept` reaches `1.5 * 2π` at 3.5 s.
  - kid inside, standing on a not-yet-rolled angle at the band → no `trail`; on a rolled angle → `trail` with push pointing toward the centre.
  - kid who left the ring during the tell (outside at roll start) → zero `trail` events for the whole roll (Review Focus 3).
  - `trail` keeps firing each frame while the kid presses outward, independent of any invulnerability (Review Focus 4; hearts are not the runner's concern).
  - `dashTell.dir` locked to kid position at roll end; `dashDone(true)` → `daze` with `wall: true`.
  - `cancel()` mid-roll → `[{type:'end'}]`, `state === null`, no later events (Review Focus 2).
  - `ready` false within 9 s after `end`.
- [ ] **Step 2:** `npx vitest run tests/minibossSkills.test.js` → new tests FAIL.
- [ ] **Step 3:** Implement helpers, `createStorm`, `MINIBOSS.storm`.
- [ ] **Step 4:** Same command → PASS (sweep tests still pass).
- [ ] **Step 5: Commit** `feat: miniboss storm runner (logic + tests)`

### Task 4: Miniboss VFX module (white air)

Invoke the `last-sound-vfx-style` skill first and read its `reference.md`.

**Files:**
- Create: `src/fx/minibossVfx.js`
- Modify: `src/fx/vfx.js` (import + the one wiring line only)
- Test: `tests/minibossVfx.test.js`

**Interfaces:**
- Produces `createMinibossVfx(kit, scene)` → `api.miniboss` with:
  - `sweepTell(at, dir, cfg, life) → handle` — pooled sector mesh (shader: faint white fill, sharp outer rim, a bright line wiping side to side over `life`, brightening in the last `cfg.flash` s). `handle.end()` hides it.
  - `sweep(at, dir, cfg)` — 2–3 `kit.soundArcs` along the sweep, `kit.blownDust` off the rim with `arcDir`, a fading arc mark ~0.5 s.
  - `stormTell(center, r, life) → handle` — faint white ring on the floor.
  - `stormRoll(pos, dt)` — spiral white wind wisps + dust sucked in; internally throttled to `kit.soundWaves` every 0.35–0.5 s.
  - `stormTrail(handle, storm)` — per frame: updates a pooled arc-band mesh to `storm.swept`, waveform-jittered edge, wind streaks running in `storm.sign` direction.
  - `stormDashTell(from, dir, length, life)`, `stormDash(pos, dir)`, `stormDaze(pos)`.
  - `aura(pos, awake, domeR)` — replaces the RUST dust/rings in `miniboss.js` with white air + grey dust.
  - Pools: sector ×2, trail ×2 (stage 3 can run both minibosses).
- Colours only `0xf4f2ee`, `0xffffff` cores, ink/grey dust.

- [ ] **Step 1: Write failing tests** with a recording `kit` proxy (pattern of `tests/guitarVfx.test.js`) and a real `THREE.Scene`:
  - every colour argument passed to kit helpers ∈ {`0xf4f2ee`, `0xffffff`, `0x3a3028`, `0x1a1620`, `0x0b0910`}.
  - calling `sweepTell` 10 times (ending each) leaves the scene child count unchanged after the first call (pooling).
  - two live `stormTrail` handles at once are distinct meshes; `end()` on one leaves the other visible (Review Focus 1).
  - `handle.end()` sets the mesh invisible immediately (Review Focus 2).
  - `stormRoll` called each frame for 1 s at 60 fps triggers `soundWaves` 2–3 times, not 60.
- [ ] **Step 2:** `npx vitest run tests/minibossVfx.test.js` → FAIL.
- [ ] **Step 3:** Implement `minibossVfx.js`; add import + `api.miniboss = createMinibossVfx(api.kit, scene);` in `vfx.js`.
- [ ] **Step 4:** `npx vitest run tests/minibossVfx.test.js tests/guitarVfx.test.js` → PASS; `git diff src/fx/vfx.js` shows only the import and the one line.
- [ ] **Step 5: Commit** `fx: white-air miniboss VFX (sweep, storm, aura)`

### Task 5: Wire moves into the minibosses

**Files:** Modify `src/entities/miniboss.js` only.

**Interfaces:** Consumes `createSweep`, `createStorm` (Tasks 2–3), `vfx.miniboss.*` (Task 4), `pointBlocked` from `src/world/level.js`, `enemies.hitPlayer`, `enemies.attackStep`.

- [ ] **Step 1:** Muffler (`kind === 'muffler'`, stages 1 and 3): in `chase`, when no slam windup is running and `sweep.ready(ctx)` → `sweep.start(ctx)`; while `sweep.busy` the miniboss stands and faces `sweep.dir`; slam only starts when `!sweep.busy`. Route events: `tell` → `vfx.miniboss.sweepTell`, `hit` → `vfx.miniboss.sweep` and, if `kidHit`, `enemies.hitPlayer(e, player)` + push, `end` → handle `.end()`.
- [ ] **Step 2:** Rammer (stages 2 and 3): when `e.atk.state === 'chase'` and `storm.ready(ctx)` → `storm.start(ctx)` (if false, fall through to the normal charge). While `storm.busy`, skip `attackStep`; set `e.position` from `storm.state.pos` during tell/roll (then `resolveCircleVsBoxes`), spin the mesh (`e.mesh.rotation.y += 14 * dt`), dash by moving along `dir` at `ENEMIES.rammer.attack.speed` and call `storm.dashDone(wallHit)` using the existing "pushed > step × 0.5" wall check; `daze` sets `e.stun = cfg.daze` (and `wallStun` when `wall`). `trail` → `enemies.hitPlayer` + push; `body` → `hitPlayer` through the existing `s.contact` 1 s gate.
- [ ] **Step 3:** Push helper inside `miniboss.js`: `pushKid(vec)` spreads the move over 0.15 s, each frame `player.position += step` then `resolveCircleVsBoxes(player.position, PLAYER.radius, level.colliders)`.
- [ ] **Step 4:** Stun or death cancels: when `e.stun > 0` or `!e.alive`, call `cancel()` on both runners and `.end()` every live VFX handle (Review Focus 2). Replace the `RUST` aura/wake calls with `vfx.miniboss.aura`; drop the `RUST` import.
- [ ] **Step 5:** `npm test` → all PASS. `npm run build` → no errors.
- [ ] **Step 6:** Browser check (preview server from `.claude/launch.json`): stage 1 — wake The Hush, see sweep tell, get hit once, dodge behind once; stage 2 — Iron Bellow storm, escape during tell once, get pushed by trail once, see daze; no console errors.
- [ ] **Step 7: Commit** `feat: The Hush sweep + Iron Bellow storm in stages 1-3`

### Task 6: VFX quality pass, one move at a time

- [ ] **Step 1:** In game, capture screenshot strips (tell, peak, fade) of sweep, then storm (tell, roll with trail, dash, daze), next to a normal attack on the same screen.
- [ ] **Step 2:** Fresh subagent scores each strip with the vfx-review rubric (1–10, same scale as `Context/quests/Q-20261217-vfx-hellclock-feel.md`). Bar: **≥ 7 per move**. Below 7 → fix in `minibossVfx.js` only and rescore.
- [ ] **Step 3:** Show the user the sweep first; move to the storm only after their OK (skill feedback rule).
- [ ] **Step 4:** Write `ai-logs/` session log, update the Quest (`Validation:` with real scores, `Status: ready-to-close`).
- [ ] **Step 5: Commit** `docs: miniboss skills quest + ai log`
