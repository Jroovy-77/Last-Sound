# Flute specials VFX — design (2026-12-17)

## Intent
Redraw the 7 flute specials so they are at least as good as the guitar and drum specials (user: "เท่าหรือมากกว่าเครื่องอื่นเท่านั้น"). Each instrument keeps its own character: guitar = electric burn, drum = heavy slam into the floor, flute = **wind first, and on a hit it shatters into ice** (user's pick, option C).

## Goals / non-goals / anti-goals
- Goal: all 7 flute specials draw only through a new `src/fx/fluteVfx.js` built from `vfx.kit` (brush shards + ink twin, flash→hold→cut, flute blue `0x5cc8ff` + white core).
- Goal: every hit gets an "ice shatter": white flash as heavy as the drum's, short thick pale-blue/white crystal shards, an ice mark on the floor.
- Goal: every lasting state is visible the whole time it lasts (slowed, ghosted, lured, range buff).
- Non-goal: any change to mechanics (damage, range, status, timing, `c.fx.clearAir` world fog).
- Anti-goals: clutter from firing full rings every tick; props/mist hiding the kid; white-on-white blowout; flashes too short to see; anything weaker than the drum set in the scored screenshots.

## Constraints
- No game engine (contest rule). Effekseer/Godot not used; only the `effekseer-vfx:vfx-review` rubric is used to score in-game screenshots.
- `specialVfx.js` may be removed from flute only after all 7 are moved; `clearAir` (world fog) stays on `c.fx`.

## Approaches
1. **fluteVfx.js from `vfx.kit` (picked)** — same as guitar/drum; inherits the locked prototype look.
2. New wind shader — breaks the brush style of the prototype.
3. Tune `specialVfx.js` — no ink rim, can't reach guitar/drum quality.

## Design per move
- Shared `iceShatter(pos, dir?, k, power)`: white flash + blue impact, 6–10 crystal shards (short, thick, pale `0xcfefff`/white), ice scar strokes on the floor.
- Gale Dash: 3 lanes of wind streaks along the dash; hit = ice shatter thrown along the dash dir.
- Frost Note: cold wind ring → crystal ring + ice crystals on the floor; slowed enemies get orbiting frost flecks for `slowTime`.
- Whirlwind: spiral streaks pulled inward (throttled), small ice shatter per pull hit, outward burst at end.
- Piercing Trill: long needle (brush line + white-hot core shards), ice shatter on each pierced enemy, dome shatters as a crystal ring.
- Fog Veil: thin mist around (not over) the kid + wisps off the kid while ghosted; lost enemies get a frost mark overhead.
- Pied Melody: curved line of note shards to the spot, bead notes circling it, streaks from led enemies toward it.
- Clear Air: big gust (wide rims, dust flung outward); a wind rim circling the kid while the range buff lasts.
- `castIn` for flute: light blue sound ring + wind peeling off the kid.

## Acceptance
- vitest: every flute special draws only via `c.ffx` (except `c.fx.clearAir`); vite build passes.
- Every move fired in-game, screenshots taken, no console errors.
- Subagent scores flute and drum screenshots with the vfx-review rubric; any flute move below the drum average is fixed before handing over.

## Left to the builder
Exact counts, sizes, lifetimes within the prototype ranges (`last-sound-vfx-style` checklist).
