# Guitar specials VFX: redraw in the normal-attack prototype style

Quest: Q-20261217-vfx-hellclock-feel. Date: 2026-12-17.

## Intent
The 7 guitar specials (Chain Strum, Sustain, String Snare, Power Chord, Feedback Loop, Serenade,
Encore Riff) currently look thin and muted next to the reworked normal attacks. The user wants them
to read in the same Hell Clock-like style (brush-edged shards with ink twins, flash then hold then
cut, instrument orange with white cores, burn scars on the floor) and to read *bigger* than a normal
attack, since a special costs a 3-key combo and a cooldown.

## Goals / non-goals / anti-goals
- Goal: every guitar special uses the prototype helpers and color; strength scales with level (`c.k`).
- Goal: keep each special's props and mechanics (ghost guitar, string triangle, floating pick, rings, beams), only redrawn.
- Non-goal: drum and flute specials (still locked), gameplay numbers, sounds, cooldowns.
- Anti-goal: guitar specials that are noisier than readable (screen full of shards hiding enemies/tells);
  touching `specialVfx.js` so drum/flute change by accident.

## Constraints
- three.js only, no engine/Effekseer/Godot (contest rule). effekseer-vfx:vfx-review rubric is used only to score in-game screenshots.
- No per-hit allocation: particles go through the existing `ink`/`glow` ring buffers, floor marks through pools / `scars`.
- Colors: `INSTRUMENT_INFO.guitar.color` 0xff9a3c + white core, ink `0x0b0910` (skill color table). Not `TINT`.
- Reduced-motion / `calm` must keep working (fewer pieces, no flicker).

## Approaches
- **A (picked by user): new `src/fx/guitarVfx.js`** composing the prototype helpers that `vfx.js` exposes
  (`vfx.kit`: shard, volley, impact, debris, embers, soundArcs, soundWaves, ringBurst, line/ring marks) plus `scars`.
  `specials.js` guitar recipes call `c.gfx.*` instead of `c.fx.*` for visuals only. Drum/flute untouched.
- B: style switch inside `specialVfx.js` primitives — rejected: touches the file drum/flute share.
- C: all 7 recipes inside `vfx.js` — rejected: file is already >1000 lines.

## Per-special look (props kept)
| Special | Cast | While it lasts | Ends / hits |
|---|---|---|---|
| Chain Strum | brush bolt kid→first target: a fast `volley` of shards along each jump + ink twins | — | `impact` + floor scar stroke at each jump target, white flash, sparks smaller per jump (falloff) |
| Sustain | ghost guitar drawn in orange with ink outline, `soundWaves` burst + scar splat under it | each shot: brush `line` mark + short shard volley to the target, small `impact` | blink, then shard burst + debris when it vanishes |
| String Snare | 3 strings in orange with white core, `impact` at each corner | strings hum (existing wobble), faint embers | caught enemy: `impact` + shards along the string that caught it + scar |
| Power Chord | biggest: wide brush `line` mark + dense volley along the beam, `soundArcs` forward, 4 ring flashes kept | — | big `impact` + `debris` + scar splat at the far end, camera kick kept |
| Feedback Loop | — | each tick: `ringBurst` style rim per stack (ragged brush ring), radial shards scale with stacks | — |
| Serenade | `soundWaves` ring + rising embers | charmed enemies: orbiting notes in orange with white core | each bite: small `impact` between the fighters |
| Encore Riff | pick in orange + white core, ink outline, `embers` trail | bob/spin kept | shatter: shard burst + `impact` + debris |

## Left to the builder
Exact counts, widths and lifetimes (stay inside skill ranges: shards 0.18–0.5 s, marks 0.26–0.5 s, debris 0.5–1.2 s,
except lasting props), how `kit` is exposed, prop material (MeshBasic orange + outline vs. shader).

## Done when
All 7 cast in game with no console errors, `node --check` + vitest pass, drum/flute look unchanged,
screenshots of each scored with the vfx-review rubric, skill `last-sound-vfx-style` updated to say guitar specials are unlocked and what the new reference is.
