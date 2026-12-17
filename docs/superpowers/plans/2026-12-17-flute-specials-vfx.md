# Flute Specials VFX Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Redraw the 7 flute specials in the prototype style (wind first, ice shatter on hit) at least as good as guitar/drum.

**Architecture:** New `src/fx/fluteVfx.js` built from `vfx.kit`, exposed as `vfx.flute` and `c.ffx`; flute recipes in `src/combat/specials.js` change only their drawing calls. Mirrors `drumVfx.js`.

**Tech Stack:** three.js, vitest, vite. No game engine.

**Spec:** `docs/superpowers/specs/2026-12-17-flute-specials-vfx-design.md`

## Global Constraints
- Flute colour `INSTRUMENT_INFO.flute.color` (0x5cc8ff), white core, ink twin on every bright piece; ice pale `0xcfefff`.
- Mechanics untouched: damage, ranges, status, timing, `c.player.gale/setGhost`, `c.setRangeBuff`, `c.fx.clearAir` (world fog stays on `c.fx`).
- Lifetimes within the `last-sound-vfx-style` checklist ranges; lasting effects throttled (no full ring per tick).
- Props/mist never cover the kid; no white body under a white core.

## Review Focus
- Enemy dies mid-effect (slowed/lured): per-enemy visuals stop when `!e.alive` — covered by the lasting step returning false.
- Calm mode (`kit.calm()`): counts halve, no per-frame spin — built into `n()` / throttles.
- Many enemies at once (Frost Note on 8+): one frostMark per enemy throttled to 0.08 s.
- Whirlwind/Fog/Clear ending on zone change: lasting `end()` stops spawning (no leaks; no props used).
- Trill with no target: still draws to `facing` at full range.

---

### Task 1: fluteVfx.js + wiring + all 7 recipes

**Files:**
- Create: `src/fx/fluteVfx.js` (draft exists; add `iceShatter` and use it in every `*Hit`)
- Modify: `src/fx/vfx.js` (`api.flute = createFluteVfx(api.kit)`), `src/combat/combat.js` (`ffx: vfx.flute` in `specialContext`; `castIn` branch for `'flute'`), `src/combat/specials.js` (gale, frost, whirl, trill, fog, pied, clear)
- Test: `tests/guitarVfx.test.js`

**Interfaces (fluteVfx):** `castIn(at,k)`, `iceShatter(pos,dir|null,k,power=1)`, `galeStart(at,dir,k)`, `galeTrail(from,to,dir,k)`, `galeHit(pos,dir,k)`, `galeEnd(at,dir,k)`, `frost(at,radius,k)`, `frostMark(e,k)->{update(dt,pos,a)}`, `whirl(at,radius,k)->{update(dt)}`, `whirlPulse(at,radius,k)`, `whirlHit(pos,k)`, `whirlEnd(at,radius,k)`, `trill(o,dir,range,width,k)`, `trillHit(pos,dir,dome,k)`, `fog(radius,k)->{update(dt,at)}`, `fogLost(pos,h,k)`, `fogEnd(at,radius,k)`, `piedLine(pts,k)`, `piedNotes(at,k)->{update(dt,led)}`, `clear(at,radius,k)`, `clearAura(k)->{update(dt,at)}`.

- [ ] **Step 1: failing test** — in `tests/guitarVfx.test.js`: add `ffx: recorder(ffxCalls)`; `player` stub gains `gale(){}`, `setGhost(){}`; test `covers the 7 flute specials` (ids `clear, fog, gale, pied, trill, whirl, frost` sorted) and for each id `${id} draws only through ffx`: `fxCalls` ⊆ `['clearAir']`, `ffxCalls.length > 0`.
- [ ] **Step 2:** `npx vitest run` → the 7 flute tests FAIL (fxCalls not empty).
- [ ] **Step 3:** implement wiring + recipes. `iceShatter`: white flash + blue `impact`, 6–10 shards of `PALE`/white (w 0.08–0.12, len 0.15–0.25, life 0.22–0.35, along `dir` when given), 2 `scars.stroke` in `PALE`. Whirl/fog/clear aura run inside the recipe's existing `lasting` (clear gets a new `lasting(spec.duration)` for the aura only).
- [ ] **Step 4:** `npx vitest run` → all pass; `node node_modules/vite/bin/vite.js build` → built.
- [ ] **Step 5:** commit `fx: flute specials in prototype style (wind + ice shatter)`.

### Task 2: In-game check and scoring

- [ ] **Step 1:** `vite-alt` preview, 1280x720, `?zone=stage1&all`, walk W, `debugCast(id,3)` each flute move (slow-mo for short ones); screenshot each; console has no errors.
- [ ] **Step 2:** subagent scores flute + drum screenshots with the vfx-review rubric (from in-game images only).
- [ ] **Step 3:** fix any flute move scoring below the drum average; re-shoot; commit.
- [ ] **Step 4:** record in `last-sound-vfx-style` SKILL.md (unlock 4: flute; `specialVfx.js` now only `clearAir`/helpers) and the quest file.
