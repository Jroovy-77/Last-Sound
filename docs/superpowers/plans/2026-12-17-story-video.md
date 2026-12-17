# Last Sound Story Video Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A ~3-minute narrated story video of Last Sound (story → tutorial → gameplay → boss → ending), edited entirely in HyperFrames, saved as `pitch-media/final/Last_Sound_story_3min.mp4`.

**Architecture:** New footage is recorded from the current local game build with the existing Playwright recorder in the scratchpad (`rec/lib.mjs`, `rec/clips.mjs`). A HyperFrames project in `pitch-media/hyperframes/` places the clips, title and chapter cards, key captions, the card-pick sequence, special-move callouts and the narration on one timeline and renders the MP4. Narration is a list of timed slots, so ElevenLabs files can replace the placeholder voice without re-editing.

**Tech Stack:** Playwright-core + system Chrome (recording), HyperFrames CLI (npm `hyperframes`, 0.10.x) + ffmpeg (render), Windows OneCore TTS via `rec/tts.ps1` + `rec/trimwav.mjs` (placeholder voice), `pitch-media/inspect.html` + `rec/analyze.mjs` (checks).

**Spec:** `docs/superpowers/specs/2026-12-17-story-video-design.md`

## Global Constraints

- Never modify the game project's source files; use only existing dev hooks (`?zone=`, `&all=1`, `?tutreset`, cheat keys U/I/O/P, `window.__game`).
- Record from the current working copy, uncommitted changes included.
- Gameplay records at 1280×720 (~30 fps); cutscenes are not re-recorded (reuse `C02_intro.mp4`, `C12_outro.mp4`).
- All media stays under `pitch-media/` (git-excluded). Never commit media. Do not commit docs unless the user asks.
- Palette `#15120e` / `#d9a35b` / `#efe7d6`; serif type (Cormorant Garamond, Georgia fallback).
- Render 1920×1080; drop to 1280×720 only if a full render takes over ~20 minutes.
- Total length 3:00–3:15. The gameplay act is the longest (~85 s, 0:55–2:20) and covers all three stages in order: Gridlock (guitar, card pick), Subway (drum, music chest, Rammer), Plaza (flute + full band). Each stage opens on its name and ends with its mini-boss dying and the exit opening.
- Every combat shot shows a crowd: about 10–20 monsters on screen. Across the video every kind appears (stalker, sludge, leaker, woofer, muffler, rammer). Crowds come from `window.__game.enemies.spawn(kind, x, z)` in a ring 5–9 units around the kid, topped up whenever fewer than 10 are alive. Stage 1: stalker + leaker. Stage 2: sludge + woofer. Stage 3: every kind at once.
- No narration over the cutscenes' own voice (intro 0:04–0:24, outro 2:55–3:13 of the edit).
- No "How we built it" / AI-credit card in the video.
- If ffmpeg or HyperFrames cannot be installed, stop and tell the user before falling back to `pitch-media/cut.html`.

## Review Focus

1. A narration file longer than its slot: it must not run into the next slot or a cutscene voice. Each slot has a max length, and the check script flags overruns (Task 4).
2. Key captions that disagree with the game: every key shown must match `src/config.js` (combos and specials) and `src/main.js` (Esc = pause). Task 4 checks captions against this table.
3. Footage where the kid walks into walls or stands idle: every recorded clip is checked on a contact sheet before it is used (Task 2).
4. Audio and video drift in the render: the rendered audio length must be within 0.2 s of the video length, and narration must start on its slot ±0.1 s (Task 5).
5. Swapping in ElevenLabs files with different lengths: replacing `pitch-media/vo-story/*.mp3|wav` and re-rendering must work with no timeline edits, provided each file fits its slot (Task 4, Task 5).

---

### Task 1: Toolchain: HyperFrames and ffmpeg

**Files:**
- Create: `pitch-media/hyperframes/` (a HyperFrames project scaffolded by the CLI)

**Interfaces:**
- Produces: a working `hyperframes` CLI, with `ffmpeg` on PATH or wherever HyperFrames looks for it. A project folder later tasks render from.

- [ ] **Step 1:** Read the `hyperframes:hyperframes` and `hyperframes:hyperframes-cli` skills (and `hyperframes:media-use` for audio mixing) before touching anything.
- [ ] **Step 2:** Install the CLI where the skill says to (prefer a local install in the scratchpad, not the game repo's `package.json`). Run `hyperframes --version`. Expected: `0.10.x`.
- [ ] **Step 3:** Get ffmpeg the way the HyperFrames skill recommends. If the install is blocked, stop, tell the user what was blocked and ask how to proceed. Do not retry the same install.
- [ ] **Step 4:** Scaffold `pitch-media/hyperframes/` and render a 3-second test composition (dark `#15120e` background, "LAST SOUND" in serif) at 1920×1080. Expected: an MP4 of 3.0 s ±0.1 at 1920×1080, timed with `analyze.mjs`. Record the render time per second of video, which decides 1080p or 720p.

### Task 2: Record new footage

**Files:**
- Modify: `C:/Users/HOME/AppData/Local/Temp/claude/s/909960321870/scratchpad/rec/lib.mjs` (option `open({ tutorialFresh: true })` skips the tutSeen initScript)
- Modify: `.../scratchpad/rec/clips.mjs` (new scenes, prefix `R_`)
- Output: `pitch-media/clips/R_*.mp4`

**Interfaces:**
- Consumes: `open`, `startCapture`, `rec`, `stop`, `tap`, `openSpot`, `teleport`, `bot` from `rec/lib.mjs`.
- Produces: the clips below, each 1280×720 with game audio. Task 3 and Task 4 refer to them by file name.

| Clip | Scene | Must show |
| --- | --- | --- |
| `R_tutorial.mp4` | `?zone=tutorial&tutreset`, tutorialFresh | the game's own hints: move, first chord, dash, a 3-key combo, ~30 s |
| `R_s1_enter.mp4` | `?zone=stage1` start | the stage name card and the first walk into the street |
| `R_s1_horde.mp4` | stage1 open spot, many enemies (spawn with `I`/hits as needed) | a nonstop guitar combo chain, with the Hits counter climbing past 10 |
| `R_s1_cardpick.mp4` | stage1, Sound bar fills | the bar filling, the 3 cards held on screen ≥2.5 s before the pick, then the new move cast within 2 s |
| `R_s1_special.mp4` | stage1 open spot, enemies, guitar | Power Chord `G G C`, Feedback Loop `C F C`, Serenade `Am C G` |
| `R_s1_boss.mp4` | stage1 Muffler | the named mini-boss, its kill, and the exit opening |
| `R_s2_enter.mp4` | `?zone=stage2` start | the stage name card and the subway setting |
| `R_s2_special.mp4` | stage2 open spot, Sludge/Rammer, drum | Ground Pound `G G G`, Tremor Line `F F C`, Thunder Roll `G F G`, Crescendo Slam `C G F` |
| `R_s2_chest.mp4` | stage2, `chest2` scene logic | the approach from far away, the ring closing, guards, the break, the page, the special pick |
| `R_s2_boss.mp4` | stage2 Rammer | its charge, the kid dashing aside, the kill, and the exit opening |
| `R_s3_enter.mp4` | `?zone=stage3` start | the stage name card and the plaza |
| `R_s3_special.mp4` | stage3 open spot, every enemy kind, flute | Piercing Trill `G Am G`, Whirlwind `F Am C`, Frost Note `Am Am Am`, Gale Dash `Am G F`, then a combo across all 3 instruments (band bonus) |
| `R_s3_boss.mp4` | stage3 Muffler | the kill and the way into the theater |
| `R_boss.mp4` | stage3 → P into the theater | intro jump, red warnings, Phase II, swallow, QTE `C Am G Am C F G C` to the end |

- [ ] **Step 1:** Add to `lib.mjs`:
  - `open({ tutorialFresh })`
  - `crowd(page, kinds: string[], { min = 10, max = 20, r = [5, 9] })`, which spawns monsters of the given kinds, picked round-robin, at random angles around the kid until `max` are alive, and refills them during a take when fewer than `min` are alive

  Then add the scenes above to `clips.mjs`, each combat scene using `crowd` with its stage's kinds. Space each special by its cooldown (`src/config.js` specials table, column 4). Switch instruments with Q/E.
- [ ] **Step 2:** Run each scene: `node clips.mjs <scene>`. Expected: `saved R_<name>.mp4` for each.
- [ ] **Step 3:** For each clip, open `http://localhost:5175/pitch-media/inspect.html?f=R_<name>.mp4&n=16` and run `node analyze.mjs R_<name>.mp4`. Expected: audio length within 0.2 s of video, no silent stretches over 2 s in gameplay, On the contact sheet, every combat frame shows ≥10 monsters (count `__game.enemies` alive at the sample times and log it to the cue list), with no wall-hugging and no idle frames. Across all clips, each of the 6 kinds appears at least once. Re-record any clip that fails.
- [ ] **Step 4:** Write a cue list `pitch-media/hyperframes/cues.json`: for each clip, the in/out seconds of the moments used (e.g. the card-pick freeze frame time, each special's cast time). Task 4 reads this, so no edit time is guessed.

### Task 3: Narration script and placeholder voice

**Files:**
- Create: `docs/voiceover-story-3min.md` (script, slot table, voice prompt, for ElevenLabs)
- Create: `.../scratchpad/rec/vo-story.json` (`[{ id, t, max, text }]`)
- Output: `pitch-media/vo-story/v00.wav … vNN.wav`

**Interfaces:**
- Consumes: the storyboard times (spec) and `cues.json` (Task 2).
- Produces: `vo-story.json`, with slot ids `v00…`, start `t` in edit seconds and `max` seconds. Task 4 places files by these ids.

- [ ] **Step 1:** Write about 8–10 short lines following the spec's storyboard: none over the cutscenes, none over the special showcase, and the "silent" / "sings again" pair at the start and end. Every line fits its `max` at about 150 wpm.
- [ ] **Step 2:** Generate the placeholder voice with `tts.ps1 -Json vo-story.json -OutDir pitch-media/vo-story`, then `node trimwav.mjs pitch-media/vo-story`. Expected: one file per id, and each trimmed length ≤ its `max` (print a table, and shorten any line that overruns).
- [ ] **Step 3:** Write `docs/voiceover-story-3min.md` in the same format as `docs/voiceover-3min.md`: voice prompt, slot table (file, start, max, on-screen, TTS-friendly text, delivery) and pronunciation notes.

### Task 4: HyperFrames composition

**Files:**
- Create: `pitch-media/hyperframes/` composition files, laid out as the HyperFrames skill prescribes, one part per act (story, tutorial, gameplay, boss, ending)
- Create: `pitch-media/hyperframes/check-timeline.mjs` (static checks, below)

**Interfaces:**
- Consumes: `R_*.mp4`, `C02_intro.mp4`, `C12_outro.mp4`, `C01_title.mp4` (optional), `cues.json`, `vo-story.json`, `pitch-media/vo-story/*`.
- Produces: a composition that renders the whole video. Narration files are referenced by slot id, so replacing a file needs no timeline edit.

- [ ] **Step 1:** Build the acts to the spec's storyboard times. Use registry blocks where they fit the tone (title, kinetic type, light leak or grain). Build:
  - the card-pick sequence: freeze on the cue frame, push in on the 3 cards, flash the chosen card, cut to the new move
  - special callouts: name plus keys, timed to each cast cue
  - key captions in the slides' style
  - the chapter cards "How to play" and "Final act"
  - the end card "LAST SOUND · The city sings again."
- [ ] **Step 2:** Mix the audio. Game audio stays at full level, and ducks to about 0.4 while a narration slot plays. Optional: a low music bed under the cards only.
- [ ] **Step 3:** Write `check-timeline.mjs`. It reads `vo-story.json`, the narration files' real lengths and the composition's cutscene ranges, and prints FAIL when any of these happen:
  - (a) a file is longer than its `max`
  - (b) a slot overlaps the next slot or the cutscene ranges 0:04–0:24 and the outro
  - (c) a caption's keys differ from this table: Push Wave `↑→↑`, Lullaby Shield `↓←↓`, Echo `↑↓←`, Finale `←→↑`, plus the specials in Task 2 (C=↑ G=→ Am=↓ F=←), Esc = pause, Q/E = switch, Shift = dash

  Run `node check-timeline.mjs`. Expected: `OK`.
- [ ] **Step 4:** Use the CLI to check frames at the act boundaries, the card-pick freeze, two special callouts and the QTE. Expected: no overlapping text, every caption on screen, and no black frames between clips.

### Task 5: Render and verify

**Files:**
- Output: `pitch-media/final/Last_Sound_story_3min.mp4`

- [ ] **Step 1:** Render at 1920×1080 (or 1280×720 per Task 1's timing).
- [ ] **Step 2:** Run `node analyze.mjs ../final/Last_Sound_story_3min.mp4`. Expected: duration 170–190 s, audio within 0.2 s of video, no silent second except the deliberate opening beat (0:00–0:03).
- [ ] **Step 3:** Contact sheet `inspect.html?f=../final/Last_Sound_story_3min.mp4&n=24`. Expected: the five acts appear in order, the gameplay act spans ~0:55–2:20, and all three stages appear in order, each opening on its name card and ending with its mini-boss kill.
- [ ] **Step 4:** Swap test: copy one placeholder file to another name and back (simulating an ElevenLabs drop-in), re-run `check-timeline.mjs`, and render again. Expected: `OK`, and the render succeeds with no composition edits.
- [ ] **Step 5:** Send the video to the user with `SendUserFile`, list the timeline, and say that the footage was recorded with cheats and that the voice is a placeholder until the ElevenLabs files arrive.
