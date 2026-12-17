# Tutorial Quest Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** New game starts with a forced, step-by-step starting quest inside a glowing fence at the Gridlock spawn; when it ends the fence fades and the stage plays on with no reload.

**Architecture:** A DOM-free state machine (`src/world/tutorialQuest.js`) listens to game events and moves through 7 steps, calling hooks for spawning and cards. `src/world/tutorial.js` (UI) owns that machine, the fence and the hint box; `main.js` holds back the spawner, mini-bosses and exit while the quest runs and lets them go on finish. The old slow-motion hint queue keeps only the map / exit hints, at normal speed.

**Tech Stack:** JavaScript (ES modules), three.js 0.187, Vite, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-17-tutorial-quest-design.md`

## Global Constraints

- Browser JavaScript + three.js only. No game engine (contest rule, `docs/rule-doc.md`).
- No slow-motion anywhere in the tutorial: the world runs at normal speed.
- Fence radius 7 m, centred on the stage spawn. The kid cannot leave it while the quest runs.
- Steps and quest-line text (English, exact):
  1. `Move: W A S D n/4`
  2. `Dash: Shift`
  3. `Defeat them with the arrow keys n/2`
  4. (skill cards open — quest line `Choose a skill`)
  5. `Cast your skill (k1 k2 k3) c/1 · Defeat n/3` — kN are the arrow glyphs of the picked skill
  6. (instrument cards open — quest line `Choose an instrument`)
  7. `Switch instrument: Q / E`
- Card pick 1: new-skill (`kind: 'unlock'`) cards only, at most 3. Card pick 2: instrument (`kind: 'inst'`) cards only.
- Tutorial monsters: `stalker`. 2 for step 3, 3 for step 5.
- While the quest runs: no stage spawner, no mini-bosses, exit closed, Sound pickups ignored, hearts never drop below 1.
- After the quest: level = 2, Sound bar empty, mini-bosses spawn, quest line becomes the usual `Defeat …`, stage banner shows.
- Runs on every New game. Pause-menu Restart mid-quest restarts the quest from step 1; Quit cancels it. No skip button.
- Kept hints (`map`, `door`) show at normal speed. Old `beat`, `dash`, `cards`, `skill` hints are removed.
- File scope: Quest `Q-20261217-tutorial` (`src/world/tutorial.js`, `src/main.js`, `src/ui/levelUp.js`, `src/style.css`) plus `src/world/tutorialQuest.js`, `src/fx/tutorialFence.js`, one line in `src/entities/player.js`, tests, `ai-logs/DEVLOG.md`. Update the Quest's `Files:` line in Task 5.

## Review Focus

1. All 3 step-5 monsters die before the skill is cast → a new stalker spawns whenever none are alive, so the cast has a target; step 5 ends once cast ≥1 and kills ≥3. (Task 1 test `respawns a target when step 5 runs out of monsters`)
2. Kills of enemies the quest did not spawn do not count. (Task 1 test `ignores kills of other enemies`)
3. Pressing the same WASD key many times counts once. (Task 1 test `counts each WASD key once`)
4. Quit / Restart mid-quest: after `stop()`, later `kill` / `cast` / `cardPick` / `switch` events call no hook and change nothing. (Task 1 test `stop() detaches from events`)
5. No card to offer (e.g. `?all=1` already unlocked every skill or instrument) → the card step is skipped instead of stalling. (Task 1 test `skips a card step when there is nothing to offer`)

---

### Task 1: Quest state machine

**Files:**
- Create: `src/world/tutorialQuest.js`
- Test: `tests/tutorialQuest.test.js`

**Interfaces:**
- Consumes: `createEvents()` from `src/core/events.js` (events: `kill {enemy}`, `cast {id}`, `cardPick`, `switch`).
- Produces:
  ```js
  export const STEPS = ['move', 'dash', 'fight', 'skillCard', 'combo', 'instCard', 'switch'];
  export function createTutorialQuest({ events, hooks }) → {
    start(): void,            // step = 'move', subscribes to events
    stop(): void,             // unsubscribes, active = false, no hooks called
    press(code: string): void,// 'KeyW' | 'KeyA' | 'KeyS' | 'KeyD' (others ignored)
    update(dt: number, { dashing: boolean, aliveSpawned?: number }): void,
    get active(): boolean,
    get step(): string | null,
    get text(): string,       // the quest line, exact copy from Global Constraints
  }
  // hooks:
  //   spawn(count: number) → object[]   enemies it spawned (identity used for kill counting)
  //   offerSkills() → boolean           false = nothing to offer (step skipped)
  //   offerInstruments() → boolean
  //   comboKeys() → string[]            arrow glyphs, e.g. ['↑','→','↑']
  //   onChange() → void                 step or counts changed
  //   onFinish() → void                 after 'switch' completes; active becomes false first
  ```
  Step-5 respawn: on `update`, if step is `combo`, cast count is 0 and every spawned enemy is dead (track alive via kill events), call `hooks.spawn(1)` and add it to the tracked set (kills of it count toward n/3, capped display at 3).

- [ ] **Step 1: Write the failing tests** in `tests/tutorialQuest.test.js`, with a fake `hooks` that records calls and a `spawn(n)` returning `n` fresh `{}` objects:
  - `walks all steps in order`: start → press W,A,S,D → `step === 'dash'`; `update(0.1,{dashing:true})` → `'fight'` and `spawn` called with 2; emit `kill` for both → `'skillCard'`, `offerSkills` called once; emit `cardPick` → `'combo'`, `spawn` called with 3; emit `cast` + 3 kills → `'instCard'`; `cardPick` → `'switch'`; emit `switch` → `onFinish` called once, `active === false`, `step === null`.
  - `quest line text`: after start `text === 'Move: W A S D 0/4'`; after W `'Move: W A S D 1/4'`; in fight after 1 kill `'Defeat them with the arrow keys 1/2'`; in combo with `comboKeys → ['↑','→','↑']` and nothing done `'Cast your skill (↑ → ↑) 0/1 · Defeat 0/3'`.
  - `counts each WASD key once`: W ×5 → `text === 'Move: W A S D 1/4'`.
  - `ignores kills of other enemies`: in fight, `kill` with `{enemy: {}}` (not spawned) → still `'Defeat them with the arrow keys 0/2'`.
  - `respawns a target when step 5 runs out of monsters`: in combo, kill the 3 → `step === 'combo'`; `update(0.1,{dashing:false})` → `spawn` called with 1; emit `cast` → `'instCard'`.
  - `stop() detaches from events`: in fight, `stop()`, then 2 kills → `offerSkills` not called, `active === false`.
  - `skips a card step when there is nothing to offer`: `offerSkills` returns false → after the 2 kills `step === 'combo'`.
  - `cardPick before its step does nothing`: in move, emit `cardPick` → still `'move'`.

- [ ] **Step 2: Run** `npx vitest run tests/tutorialQuest.test.js` — expected: FAIL, module not found.

- [ ] **Step 3: Implement** `createTutorialQuest` in `src/world/tutorialQuest.js` per the Interfaces block. Call `hooks.onChange()` on every step change and count change. Entering `combo` resets cast/kill counts.

- [ ] **Step 4: Run** `npx vitest run tests/tutorialQuest.test.js` — expected: all PASS.

- [ ] **Step 5: Commit**
  ```bash
  git add -- src/world/tutorialQuest.js tests/tutorialQuest.test.js
  git commit -m "feat: tutorial quest state machine" -- src/world/tutorialQuest.js tests/tutorialQuest.test.js
  ```

### Task 2: Fence (ring clamp + glowing wall)

**Files:**
- Create: `src/fx/tutorialFence.js`
- Test: `tests/tutorialFence.test.js`

**Interfaces:**
- Produces:
  ```js
  export function clampToRing(pos /* {x,z} mutated */, center /* {x,z} */, radius: number): boolean // true if moved
  export function createTutorialFence(scene, center /* {x,z} */, radius: number) → {
    update(dt: number): void,   // gentle shimmer; runs the fade after release()
    release(): void,            // fades out over 0.8 s, then disposes itself
    dispose(): void,            // removes from scene, frees geometry/material now
  }
  ```

- [ ] **Step 1: Write the failing tests** in `tests/tutorialFence.test.js`:
  - `leaves a point inside alone`: `{x:3,z:0}`, centre 0,0, r 7 → returns false, point unchanged.
  - `pulls a point outside back onto the ring`: `{x:10,z:0}` → returns true, `x ≈ 7` (toBeCloseTo), `z === 0`; `{x:6,z:6}` → `Math.hypot(x,z) ≈ 7`.
  - `works off-centre`: centre `{x:5,z:5}`, point `{x:20,z:5}` → `x ≈ 12`.

- [ ] **Step 2: Run** `npx vitest run tests/tutorialFence.test.js` — expected: FAIL.

- [ ] **Step 3: Implement** both exports. Wall: open `CylinderGeometry(radius, radius, 1.6, 64, 1, true)` with an additive, `depthWrite: false`, double-sided `ShaderMaterial` whose alpha fades from the ground up (≈0.45 at y 0 → 0 at the top), warm colour `0xffd59a`; plus a thin ground ring (`RingGeometry(radius - 0.08, radius + 0.08, 96)`) at y 0.02, same colour. Shimmer = slow scroll of a soft vertical-stripe pattern in the shader (uniform `uTime`). Fade multiplies a `uFade` uniform 1 → 0.

- [ ] **Step 4: Run** `npx vitest run tests/tutorialFence.test.js` — expected: PASS.

- [ ] **Step 5: Commit**
  ```bash
  git add -- src/fx/tutorialFence.js tests/tutorialFence.test.js
  git commit -m "feat: tutorial fence ring and clamp" -- src/fx/tutorialFence.js tests/tutorialFence.test.js
  ```

### Task 3: Level-up hooks for forced cards

**Files:**
- Modify: `src/ui/levelUp.js`

**Interfaces:**
- Produces (added to the object `createLevelUp` returns):
  ```js
  cards(kind: 'unlock' | 'up' | 'inst' | 'dmg') → card[]     // pool() filtered by kind, shuffled
  grant(list: card[], heading: string): boolean            // level++, bar re-rendered, list offered via offer(); false (no level) if list empty
  hold(on: boolean): void                                  // on: 'songPickup' ignored; off: sound = 0 and bar re-rendered
  ```

- [ ] **Step 1: Implement** the three functions. `grant` emits `levelUp` like `open()` does (through the existing `offer`). `hold` is a flag checked first in the `songPickup` handler; `restore()` clears it.
- [ ] **Step 2: Run** `npx vitest run` — expected: all existing tests still PASS (no DOM test for this file; behaviour is checked in Task 5).
- [ ] **Step 3: Commit** `src/ui/levelUp.js` — message `feat: forced level-up cards for the tutorial`.

### Task 4: Hearts floor

**Files:**
- Modify: `src/entities/player.js` (state init + `takeHit`)

**Interfaces:**
- Produces: `player.state.minHearts` (number, default 0). `takeHit()` returns `null` (treated as no hit) when `state.hearts <= state.minHearts`.

- [ ] **Step 1: Implement** — add `minHearts: 0` to the state object; change the first line of `takeHit` to `if (isInvulnerable() || state.hearts <= state.minHearts) return null;`.
- [ ] **Step 2: Run** `npx vitest run` — expected: PASS.
- [ ] **Step 3: Commit** `src/entities/player.js` — message `feat: player hearts floor (tutorial cannot be lost)`.

### Task 5: Wire the quest into the game

**Files:**
- Modify: `src/world/tutorial.js`, `src/main.js`, `src/style.css`, `Context/quests/Q-20261217-tutorial.md` (`Files:` line + Goal), `ai-logs/DEVLOG.md`

**Interfaces:**
- Consumes: Task 1 `createTutorialQuest`, Task 2 `clampToRing` / `createTutorialFence`, Task 3 `levelUp.cards/grant/hold`, Task 4 `player.state.minHearts`.
- Produces (`createTutorial` gains args `scene`, `enemies`, `levelUp`, `combat`, `onQuestDone`, and returns):
  ```js
  startQuest(center /* {x,z} */): void  // fence up, levelUp.hold(true), quest.start()
  stopQuest(): void                     // fence disposed, quest.stop(), hold(false), hint hidden
  stepQuest(dt: number): void           // from main step(): clamp kid, quest.update(dt, { dashing })
  get questActive(): boolean
  ```

- [ ] **Step 1: `tutorial.js`**
  - Delete `SLOW`, `EASE`, `scale` and the `timeScale` getter; delete hints `beat`, `dash`, `cards`, `skill` and the `cast` / `hit` / `cardsOpen` / `cardPick` listeners that served them. `begin()` keeps only the `quest` and `map` hints (now pushed by `onFinish`, and by `begin()` for `?zone=` dev starts).
  - Quest hint: while `questActive`, the hint box shows the quest step (no `Enter continue`, no dim): keys + one line. Per step — move: keys `W A S D`, ring `kid`; dash: `Shift`, ring `kid`; fight: `↑ → ↓ ←`, ring `#hud-beats`; skillCard / instCard: box at `top` (cards own Enter); combo: `comboKeys()`, ring `#hud-combos`; switch: `Q E`, ring `#hud-instruments`. Quest line goes to `minimap.setQuest` through a `setQuestLine(text)` arg passed from main.
  - Hooks: `spawn(n)` places stalkers on the circle 4.5 m from the fence centre at evenly spaced angles (offset by a random start angle), via `enemies.spawn('stalker', x, z)`; `offerSkills()` → `levelUp.grant(levelUp.cards('unlock').slice(0, 3), 'Level up · choose a skill')`; `offerInstruments()` → `levelUp.grant(levelUp.cards('inst'), 'Level up · choose an instrument')`; `comboKeys()` → arrows of the first id in `combat.skills.unlockedIds()` that is in `COMBOS`; `onFinish()` → `fence.release()`, `levelUp.hold(false)`, `onQuestDone()`.
  - WASD: the existing capture `keydown` listener forwards `KeyW/A/S/D` (non-repeat) to `quest.press` when `questActive && !blocked()`.
- [ ] **Step 2: `main.js`**
  - Split mini-boss creation, `setExitOpen(!minibosses.length)` and `minimap.setQuest(...)` out of `loadZone` into `spawnGoals()`. `loadZone(id, { quest = false } = {})`: always calls `tutorial.stopQuest()` first; when `quest`, skips `spawnGoals()` and calls `setExitOpen(false)`.
  - `step()`: spawner runs only when `!tutorial.questActive`; set `player.state.minHearts = tutorial.questActive ? 1 : 0`; call `tutorial.stepQuest(dt)` right after `player.update`.
  - Frame loop: `worldDt = frameDt` (timeScale is gone).
  - `start`: `loadZone(firstZone, { quest: true })` (always, even if already there), cutscene, then `setPaused(false); tutorial.startQuest(level.spawn)`.
  - `restart`: if `tutorial.questActive` was true, `loadZone(zoneId, { quest: true })` then `tutorial.startQuest(level.spawn)`; else as now. `quit`: unchanged (loadZone stops the quest).
  - `onQuestDone`: `spawnGoals(); hud.showBanner(ZONES[zoneId].name, zoneSubtitle(zoneId)); tutorial.begin()`.
  - Dev: `?zone=stage1&tut` starts the quest at boot (`loadZone(zoneId, { quest: true }); tutorial.startQuest(level.spawn)`).
- [ ] **Step 3: `style.css`** — only if the quest hint needs a variant (e.g. `#tut-hint.quest` without the Enter line). Reuse the existing `#tut-hint` look.
- [ ] **Step 4: Run** `npx vitest run` — expected: all PASS.
- [ ] **Step 5: Play it in the browser** (`preview_start` the Vite dev server, open `/?zone=stage1&tut`, then also New game from the title) and check, with screenshots: fence visible and blocks the kid; each quest line text exactly as in Global Constraints; 2 then 3 stalkers spawn inside the ring; card panel 1 shows only `New skill:` cards, panel 2 only `New instrument:` cards; level shows 2 after; hearts stop at 1 when standing in the stalkers; no slow-motion; after Q/E the fence fades, banner shows, mini-boss appears on the minimap, quest line becomes `Defeat … 0/1`; pause → Restart mid-quest starts again at `Move: W A S D 0/4`; no console errors.
- [ ] **Step 6: Logs** — update the Quest file (`Files:` add `src/world/tutorialQuest.js`, `src/fx/tutorialFence.js`, `src/entities/player.js` one line, `tests/`; Goal = this spec) and append a session entry to `ai-logs/DEVLOG.md` in its existing format.
- [ ] **Step 7: Commit** the Task 5 files by path — message `feat: tutorial as a fenced starting quest in Gridlock`.
