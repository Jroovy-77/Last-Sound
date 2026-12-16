# Last Sound – Dev Log

## Libraries (also in package.json)
| Library | Version | Use | License |
| --- | --- | --- | --- |
| three | ^0.187 | 3D rendering | MIT |
| vite | ^8 | dev server + build | MIT |
| vitest | ^5 | unit tests for pure logic | MIT |

## Audio
Most sound is synthesized in code with the Web Audio API (src/audio). External audio files, all
all approved by the organisers (contest rule on external sound libraries; team, 16 Dec). Deleting a
folder makes the game fall back to synthesis with no code change:

| Files | Source | License | Use |
| --- | --- | --- | --- |
| public/sfx/monsters/ (21 sounds, OGG) | FSD50K field recordings (Fonseca et al. 2022), each source listed in its manifest.json; edited and layered with synthesis by sfx/monsters_real.py | CC0 1.0 | monster hurt / call / spawn / die |
| public/sfx/music/arpmedia-dark-tension-569513.mp3 | "dark tension" by arpmedia, file given by the team (re-encoded at 128 kb/s) | Royalty-free, from Pixabay (Pixabay Content License, https://pixabay.com/service/license-summary/), track page https://pixabay.com/th/music/%E0%B9%83%E0%B8%88%E0%B8%88%E0%B8%94%E0%B9%83%E0%B8%88%E0%B8%88%E0%B8%AD-dark-tension-510497/ (page id 510497; the downloaded file is named ...-569513). Organisers approved its use (team, 16 Dec) | background bed, looped quietly |

## Fonts
TBD (record source + license here before use).

## AI sessions
| Log file | Tool | Scope |
| --- | --- | --- |
| claude-kit-1216-01.txt | Claude Code | Plan, Phase 0-1 (scene, camera, dash), prototype zones, Phase 2 (arrow attacks, 3-beat combos x3 instruments, targeting, Q/E) |

## [MANUAL] edits
None yet.
