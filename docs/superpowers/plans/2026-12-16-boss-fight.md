# Boss Fight (ผู้กลืนเสียง) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** ต่อเติมศึกบอสเดิมให้มีฉากเปิดตัว บอสเดินช้า สกิล 3 ท่าพร้อมพื้นเตือนสีแดง UI เปลี่ยนเฟส ทรานซิชันถูกดูด และ QTE สไตล์หมอก/แสง พร้อมปุ่มเทสข้ามไปห้องบอส

**Architecture:** แยกตามหน้าที่ (spec approach B) `bossSkills.js` เป็น logic ล้วนที่เทสได้ใน vitest (ไม่แตะ three/DOM), `bossIntro.js` เป็น timeline ล้วน + ตัวขับ, `fx/bossTell.js` วาดพื้นเตือนแดง, `ui/bossUi.js` ถือ DOM ทั้งหมดของบอส, `boss.js` เหลือเป็นตัวประสาน (phase, หัวใจ, เดิน, เรียกส่วนอื่น) main.js อ่าน `boss.cinematic` / `boss.camera` เพื่อพักการเล่นและคุมกล้อง

**Tech Stack:** JavaScript (ESM), three.js ^0.187, Vite ^8, Vitest ^5

**Spec:** [docs/superpowers/specs/2026-12-16-boss-fight-design.md](../specs/2026-12-16-boss-fight-design.md)

## Global Constraints

- ห้าม game engine; JS บนเบราว์เซอร์ three.js + Vite (`docs/rule-doc.md`)
- VFX ทำด้วย three.js / `src/fx/` เท่านั้น มอนทั่วไปเตือนด้วยลมขาว (`airTell`) ยกเว้นพื้นเตือนแดงของบอส
- เสียง Web Audio ใน `src/audio/` ไม่มีไฟล์เสียงใหม่
- กล้องสั่นผ่าน `events.emit('kick')` เท่านั้น (เคารพ reduced-motion + setting "Camera shake")
- UI ห้าม CSS `filter: blur` / `drop-shadow` ที่ animate ต่อเฟรม; หมอกใช้ภาพจาก `src/ui/hazeArt.js`; animation ต้องเคารพ `#ui.calm`
- ผิวเรียบซ้อนพื้น: ยก y + `depthWrite: false` + `polygonOffset` ตาม `docs/visual-plan.md` §8.1 (z-fighting)
- ตัวเลขเกมทั้งหมดอยู่ใน `BOSS` ใน `src/config.js`
- เด็กเดิน `PLAYER.walkSpeed` 4 ม./วิ, แดชกันดาเมจ 0.45 วิ คูลดาวน์ 2 วิ → ทุกท่าเตือน ≥ 1 วิ (Sound Wave ฟ.2 0.9 วิ + ระยะคลื่นวิ่ง), ห่างระหว่างจังหวะโดน ≥ 2.5 วิ
- ข้อความ UI ในเกมเป็นภาษาอังกฤษ (ตามของเดิม)
- รัน `npm test` และ `npm run build` ผ่านก่อน commit ทุก task

## Review Focus

1. **รีสตาร์ตห้องบอสจาก pause → Restart (`loadZone` ซ้ำ)**: ต้องเล่นฉากเปิดตัวใหม่ ไม่มี DOM/mesh ของบอสค้างซ้อน (dispose ครบ) — Task 8 Step 2
2. **ผู้เล่นแดชขณะถูกดูด (Mic Suction)**: แดชยังใช้ได้และพาออกได้ แรงดูดไม่ดึงเด็กเข้าใกล้กว่า minDist — Task 4 test `pull never moves the kid closer than minDist`
3. **เข้าเฟส 3 ระหว่างที่สกิลค้างอยู่ / มีพื้นเตือนค้าง**: ต้องล้างพื้นเตือน คลื่น และแรงดูดทั้งหมด — Task 2 test `reset() clears current, wave and pull` + Task 4 Step 3
4. **เล่นเครื่องเดียว (owned < 2) ตอนเข้าเฟส 2**: ไม่กลืน ไม่ขึ้นเอฟเฟคเครื่องหาย แต่ยังขึ้นป้าย Phase II — Task 6 Step 3
5. **บอสเดินไปชนขอบ arena / เวที**: ตำแหน่งต้องถูก clamp ใน `spot.arena` เสมอ — Task 2 test `stepToward clamps to arena`

---

### Task 1: Boss test button + เด็กเดินความเร็วปกติในห้องบอส

**Files:**
- Modify: `src/ui/screens.js` (title items)
- Modify: `src/main.js` (actions, `loadZone` calm)

**Interfaces:**
- Produces: `actions.bossTest()` ใน actions object ของ `createScreens`

- [ ] **Step 1:** ใน `SCREENS.title.items` ต่อท้าย `...(import.meta.env.DEV && actions.bossTest ? [btn('Boss test', () => { closeAll(); actions.bossTest(); })] : [])`
- [ ] **Step 2:** main.js actions เพิ่ม `bossTest: () => { location.search = '?zone=theater&all=1'; }` (reload; `?zone=` ข้าม title และ intro cutscene อยู่แล้ว)
- [ ] **Step 3:** ใน `loadZone`: `player.state.calm = !ZONES[id].timed && !level.boss;`
- [ ] **Step 4:** Run `npm test` → PASS; dev เปิด `/` เห็นปุ่ม "Boss test" กดแล้วไป theater, `__game.player.state.calm === false`
- [ ] **Step 5:** Commit `feat(boss): dev Boss test button, normal walk speed in boss room`

---

### Task 2: config สกิล + skill runner (logic ล้วน)

**Files:**
- Modify: `src/config.js` (`BOSS`)
- Create: `src/entities/bossSkills.js`
- Test: `tests/bossSkills.test.js`

**Interfaces:**
- Produces:
  - `BOSS.skills = { flash: 0.25, recover: 0.6, rest: [1.5, 1.0], slam: { tell: [1.2, 1.0], radius: 3 }, wave: { tell: [1.0, 0.9], charge: 2.5, speed: 8, thick: 1, maxRadius: 24 }, suction: { tell: 1.0, pull: 2, pullSpeed: 2, radius: 3.5 } }`; `BOSS.walk = { speed: 0.9, minDist: 3 }`; ลบ `BOSS.slam` (Golden Mic Slam แทน)
  - `SKILL_POOL = [['slam', 'wave'], ['slam', 'wave', 'suction']]` (index = phase 0/1 ตามโค้ดเดิม)
  - `SKILL_NAMES = { slam: 'Golden Mic Slam', wave: 'Sound Wave', suction: 'Mic Suction' }`
  - `createSkillRunner({ cfg = BOSS.skills, rng = Math.random })` → `{ update(dt, ctx) → SkillEvent[], current, wave, pull, busy, reset() }`
    - `ctx = { phase: 0|1, boss: {x,z}, kid: {x,z} }`
    - `current: { id, stage: 'rest'|'tell'|'active'|'recover', t } | null`
    - `wave: { at:{x,z}, r, thick } | null` ขณะคลื่นวิ่ง; `pull: { to:{x,z}, speed } | null` ขณะ suction ดูด; `busy`: true ใน tell/active
  - `SkillEvent`:
    - `{ type:'tell', id, at, radius, life, arrowsIn }` — slam: at = เด็ก ณ ตอนนั้น, radius 3, life = tell[phase]; wave: at = boss, radius = `charge`, life = tell[phase]; suction: at = boss, radius 3.5, life = tell + pull, `arrowsIn: true`
    - `{ type:'flash', id }` — `cfg.flash` วิก่อนจังหวะโดน (wave: ก่อนปล่อย)
    - `{ type:'hit', id, at, radius }` — slam ตอนจบ tell, suction ตอนจบ pull
    - `{ type:'release', id:'wave', at }`
    - `{ type:'end', id }`
  - `hitsCircle(kid, at, radius, kidR) → boolean`; `hitsBand(kid, at, r, thick, kidR) → boolean` (ระยะ d ∈ `[r − thick/2 − kidR, r + thick/2 + kidR]`)
  - `stepToward(pos, target, speed, dt, minDist, arena) → {x,z}` (เข้าใกล้ได้ไม่เกิน minDist แล้ว clamp ใน `arena {minX,maxX,minZ,maxZ}`)

- [ ] **Step 1: เขียนเทสที่ fail** `tests/bossSkills.test.js` (`rng` คงที่/seeded):
  - `first tell comes after rest[phase]`: phase 0 update ทีละ 1/60 → `tell` แรกที่ t ≈ 1.5
  - `slam tell locks kid position`: `at` เท่ากับ kid ตอนเริ่ม แม้ kid ขยับต่อ; phase 1 → `life === 1.0`
  - `flash fires 0.25 s before hit`
  - `telegraphs are long enough`: จำลอง 120 วิต่อ phase → slam/suction `life >= 1.0`, wave `life >= 0.9`
  - `hits are at least 2.5 s apart`: จำลอง 120 วิต่อ phase นับ `hit` + `release` → ช่วงห่างขั้นต่ำ ≥ 2.5
  - `never repeats a skill twice in a row`; `suction only in phase 1`
  - `wave radius grows at speed and ends at maxRadius`: release + 1 วิ → `wave.r ≈ 8`; r ≥ 24 → `wave === null` และมี `end`
  - `pull only during the suction pull window`: `pull.speed === 2`, `pull.to` = boss
  - `reset() clears current, wave and pull`
  - `hitsBand edges`: `hitsBand({x:5,z:0},{x:0,z:0},5,1,0.3) === true`, `hitsBand({x:6,z:0},{x:0,z:0},5,1,0.3) === false`
  - `stepToward stops at minDist`: (0,0) → kid (0,10), speed 0.9, dt 100 → z ≈ 7
  - `stepToward clamps to arena`
- [ ] **Step 2:** Run `npx vitest run tests/bossSkills.test.js` → FAIL (module not found)
- [ ] **Step 3:** เขียน `src/entities/bossSkills.js` (ห้าม import three/DOM). วงจรท่า `rest → tell → active → recover → rest`; slam active = 0; wave active = ช่วงคลื่นวิ่ง; suction active = pull แล้ว hit. ท่าถัดไปจาก `SKILL_POOL[phase]` ตัดท่าก่อนหน้า สุ่มด้วย `rng`
- [ ] **Step 4:** Run `npm test` → PASS
- [ ] **Step 5:** Commit `feat(boss): skill runner with slam, sound wave, mic suction`

---

### Task 3: พื้นเตือนสีแดง (`fx/bossTell.js`) + VFX ลงพื้น/ขโมยเครื่อง

**Files:**
- Create: `src/fx/bossTell.js`
- Modify: `src/fx/vfx.js` (เพิ่ม 2 method)
- Test: `tests/bossTell.test.js`

**Interfaces:**
- Produces:
  - `createBossTell(scene)` → `{ circle({ at, radius, life, flash = 0.25, arrowsIn = false }) → { mesh }, band(wave | null), update(dt), clear(), dispose() }`
    - `circle`: วงแบนบนพื้น ShaderMaterial uniforms `uFill` (0→1 ตาม life), `uFlash` (0→1 ใน `flash` วิสุดท้าย), `uColor` `0xff2a2a`; rim ทึบชัดตั้งแต่เริ่ม, เนื้อแดงจางเติมจากศูนย์กลางถึง `uFill`; `arrowsIn` = ลายเส้นลมวิ่งเข้าศูนย์กลาง; หมด life → `mesh.visible = false`
    - `band(wave)`: วงแหวนแดงสว่างหนา `wave.thick` ที่รัศมี `wave.r` ขอบนอกสว่างสุด; `band(null)` ซ่อน
    - y = 0.04, `transparent`, `depthWrite:false`, `polygonOffset` (factor −2, units −2), `fog:false`; pool mesh ไม่สร้างใหม่ทุกครั้ง
  - `vfx.bossLand(at, radius)` — ฝุ่น/ควันวงกว้างตอนลงพื้น (ใช้ `dust` + `blownDust` + ink SMOKE ภายใน vfx.js)
  - `vfx.stealBeam(from, to, color, life = 1.2)` — เส้นแสงสีเครื่องดนตรีจากเด็กเข้าไมค์บอส

- [ ] **Step 1: เขียนเทสที่ fail** `tests/bossTell.test.js` (three สร้าง Scene/Material ใน node ได้):
  - `circle fills over life`: life 1, `update(0.5)` → `uFill ≈ 0.5`, `uFlash === 0`
  - `circle flashes in the last 0.25 s`: `update(0.9)` → `uFlash > 0`
  - `circle hides after life`: `update(1.1)` → `mesh.visible === false`
  - `material is depth-safe`: `depthWrite === false && polygonOffset === true`
  - `band(null) hides the wave mesh`
- [ ] **Step 2:** Run `npx vitest run tests/bossTell.test.js` → FAIL
- [ ] **Step 3:** เขียน `src/fx/bossTell.js` + เพิ่ม `bossLand`, `stealBeam` ใน return ของ `createVfx`
- [ ] **Step 4:** Run `npm test` → PASS
- [ ] **Step 5:** Commit `feat(boss): red ground telegraphs, landing smoke, steal beam`

---

### Task 4: บอสเดินช้า + ใช้สกิลใน `boss.js`

**Files:**
- Modify: `src/entities/boss.js`, `src/entities/bossSkills.js` (`applyPull`), `src/audio/audio.js`
- Test: `tests/bossSkills.test.js` (เพิ่ม)

**Interfaces:**
- Consumes: Task 2 ทั้งหมด, `createBossTell` (Task 3)
- Produces: `applyPull(kid, pull, dt, minDist) → {x,z}`; events ใหม่ `bossTell { id, life }`, `bossFlash { id }`, `bossHit { id, at }`, `bossWave { at }`; boss API `get position()` (= `group.position`)

- [ ] **Step 1: เทสเพิ่ม** `pull never moves the kid closer than minDist`: kid ห่าง 3.2, pull 2 ม./วิ, 1 วิ → ระยะ ≥ `BOSS.walk.minDist`
- [ ] **Step 2:** Run → FAIL; เขียน `applyPull`; Run → PASS
- [ ] **Step 3:** แก้ `boss.js`:
  - ลบ slam เดิม (`slam`, `slamTimer`) ใช้ `runner.update(dt, { phase, boss: group.position, kid: player.position })`
  - `tell` → `bossTell.circle(ev)` + clip (slam→'slam', wave→'point', suction→'swallow') + ชื่อท่า (`SKILL_NAMES`; ก่อน Task 6 ใช้ `banner` เดิม) + emit `bossTell`
  - `flash` → emit `bossFlash`; `hit` → clip 'slam' + `vfx.airWave('ring', at, null, { radius })` + `hitsCircle` → `player.takeHit()` (pattern เดิม: `playerHit`, `vfx.blood`) + emit `bossHit` + `events.emit('kick')`; `release` → emit `bossWave`
  - ทุก step: `bossTell.band(runner.wave)`; โดน `hitsBand` → takeHit ครั้งเดียวต่อคลื่น
  - `runner.pull` → `player.position` ขยับด้วย `applyPull` (แดชของ player ยังทำงานปกติ)
  - เดิน: `!runner.busy` → `stepToward(group.position, player.position, BOSS.walk.speed, dt, BOSS.walk.minDist, spot.arena)`, หันหาเด็ก (`group.rotation.y`), idle
  - หัวใจ: `heartGroup.position` = group + offset (0, 2.6, 2.2) หมุนตาม `group.rotation.y`
  - เสกมอน: ขณะ `runner.busy` เลื่อน timer (`s.t = Math.max(s.t, 0.1)`), ขึ้นชื่อ `Summon`
  - `startQte` / `dispose`: `runner.reset()`, `bossTell.clear()` / `dispose()`
- [ ] **Step 4:** audio.js: `bossTell` → เสียงเตือนเดิม (pattern `enemyWindup`), `bossHit`/`bossWave` → เสียงทุบเดิมของ `bossSlam`
- [ ] **Step 5:** Run `npm test && npm run build` → PASS; browser `?zone=theater&all=1`: พื้นแดงขึ้นทุกท่า, คลื่นวิ่ง, ถูกดูดในเฟส 2 (`__game.boss`), console ไม่มี error
- [ ] **Step 6:** Commit `feat(boss): boss walks, casts slam/wave/suction with red telegraphs`

---

### Task 5: ฉากเปิดตัว (`bossIntro.js`) + กล้อง cinematic

**Files:**
- Create: `src/entities/bossIntro.js`
- Modify: `src/config.js` (`BOSS.intro`), `src/world/camera.js`, `src/entities/boss.js`, `src/main.js`
- Test: `tests/bossIntro.test.js`

**Interfaces:**
- Produces:
  - `BOSS.intro = { panTo: 1.0, crouch: 0.4, jump: 0.8, hold: 1.0, panBack: 0.8, jumpPeak: 4, landZ: -6 }` (รวม 4.0 วิ; land = (spot.x, landZ))
  - `introPose(t, { stage: {x,y,z}, land: {x,z}, cfg = BOSS.intro })` → `{ step: 'panTo'|'crouch'|'jump'|'hold'|'panBack'|'done', boss: {x,y,z}, squash, cam }` (cam 0 = มุมสู้, 1 = เล็งบอส)
  - `createBossIntro({ stage, land, onLand })` → `{ update(dt, input) → boolean (true = จบ), pose, skip() }`; `Space` ข้าม (Esc ยังเปิด pause ตามเดิม; input ไม่ track Enter); `onLand()` ครั้งเดียว รวมตอนข้าม
  - `iso.follow(target, dt, wantZoom = 1, lerp = CAMERA.followLerp)`
  - boss API: `get cinematic()` (true ระหว่าง intro และช่วงถูกดูด Task 7; รวม `swallowedKid` เดิม), `get camera()` → `{ target: Vector3, zoom, lerp } | null`
- [ ] **Step 1: เขียนเทสที่ fail** `tests/bossIntro.test.js`:
  - `starts on the stage`: `introPose(0)` → boss = stage, step 'panTo', cam 0
  - `pans to the boss before jumping`: t = panTo → cam 1
  - `jump peaks above the stage`: กลางช่วง jump → `boss.y ≈ stage.y + jumpPeak` (±0.3)
  - `lands at the land spot`: t = panTo + crouch + jump → boss = land, y = 0
  - `crouch squashes`: ช่วง crouch `squash < 1`
  - `done at 4.0`: step 'done', cam 0
  - `skip calls onLand once and finishes`
- [ ] **Step 2:** Run → FAIL
- [ ] **Step 3:** เขียน `bossIntro.js` (jump = parabola, easing เลือกเอง), เพิ่ม `lerp` ใน `camera.js`
- [ ] **Step 4:** ผูกใน `boss.js`: บอสเริ่มที่ `spot` บนเวที (y = `spot.y`); ระหว่าง intro ไม่ `startPhase`, ไม่มี runner/summon/หัวใจ (ซ่อน); `onLand` → `vfx.bossLand(land, 4)` + `events.emit('kick')` + ป้ายชื่อบอส (ก่อน Task 6 ใช้ `banner`); จบ → `startPhase(0)`; `camera.target` = lerp จากจุดกึ่งกลางเด็ก-บอส ไปตำแหน่งบอส ตาม `pose.cam`
- [ ] **Step 5:** main.js: `step()` → `if (boss?.cinematic) { boss.update(dt, input); input.endStep(); return; }` แทนเช็ก `swallowedKid`; `frame()` → `const cam = boss?.camera; iso.follow(cam?.target ?? cameraTarget(), frameDt, cam?.zoom ?? (level.boss ? BOSS_ZOOM : 1), cam?.lerp)`; `cameraTarget()` ใช้ `boss.position` แทน `level.boss` (บอสเดินแล้ว); `loadZone` snap กล้องเหมือนเดิม
- [ ] **Step 6:** Run `npm test && npm run build` → PASS; browser `?zone=theater&all=1`: แพน → โดด → ควัน + สั่น → แพนกลับ, Space ข้ามได้; screenshot ตอนลงพื้น
- [ ] **Step 7:** Commit `feat(boss): intro jump-down cinematic with camera pan and landing smoke`

---

### Task 6: `ui/bossUi.js` — HUD, ชื่อสกิล, ป้ายเฟส, เอฟเฟคเครื่องหาย

**Files:**
- Create: `src/ui/bossUi.js`
- Modify: `src/entities/boss.js` (ย้าย DOM ออก), `src/style.css` (ส่วน `/* boss */`), `src/ui/hud.js` (เคารพ class `stolen`)

**Interfaces:**
- Consumes: `hazeArt` (`smudge`, `fogBank`, `backGlow`, `puff`, `hazeRgb`), `INSTRUMENT_INFO`
- Produces: `createBossUi(root)` → `{ setHearts(broken), setHp(frac, open), skillName(text), phaseBanner(title, sub), steal(instrument), unsteal(), suckIn(seconds) → Promise, qte (Task 7), hideHud(), dispose() }`

- [ ] **Step 1:** ย้าย markup `#boss-hud`, `.boss-banner`, `#boss-qte`, `#boss-win` และโค้ด DOM จาก boss.js เข้า `createBossUi`; boss.js เรียกผ่าน API (behavior เดิมไม่เปลี่ยน); Run `npm run build` → PASS
- [ ] **Step 2:** `skillName(text)`: ตัวหนังสือเล็กใต้แถบบอสบน `smudge()` เฟดเข้า 0.2 วิ ค้าง ~1.6 วิ เฟดออก; แทน `banner` ชั่วคราวใน Task 4
- [ ] **Step 3:** `phaseBanner(title, sub)`: ป้ายกลางจอบน `fogBank()` + `backGlow()` เข้า/ค้าง 2 วิ/ออก; ใช้ตอน intro ลงพื้น (`'The Sound Swallower'`, `'Final Act'`) และเข้าเฟส 2 (`'Phase II'`, `'It wants your sound'`); เข้าเฟส 2 ตอน owned < 2 → ป้ายขึ้น ไม่มี steal (Review Focus 4)
- [ ] **Step 4:** `steal(instrument)`: `#hud-instruments .inst[data-inst=…]` เล่นแตกเป็นหมอก (pseudo-element ภาพ `puff(hazeRgb(color), true)` ลอยขึ้นจาง) แล้วใส่ class `stolen` (disc มืด + ขีดพาดบาง); hud.js ตอน toggle `owned` ไม่ลบ `stolen`; `unsteal()` ลบ. `swallowInstrument()` เรียก `ui.steal(most)` + `vfx.stealBeam(player.position, micPos, INSTRUMENT_INFO[most].color)` + `ui.phaseBanner(...)` แทน `banner` เดิม; `win()` / `dispose()` → `ui.unsteal()`
- [ ] **Step 5:** Run `npm test && npm run build` → PASS; browser: ทำหัวใจ 1 แตก → ป้าย Phase II + ไอคอนแตกเป็นหมอก + beam; screenshot
- [ ] **Step 6:** Commit `feat(boss): boss UI module, skill names, phase II banner, stolen instrument fx`

---

### Task 7: ทรานซิชันถูกดูด + QTE สไตล์หมอก/แสง

**Files:**
- Modify: `src/entities/boss.js` (`startQte`), `src/ui/bossUi.js`, `src/style.css`, `src/config.js` (`BOSS.suck = { time: 1.5, close: 0.6 }`)

**Interfaces:**
- Consumes: `ui.suckIn`, boss `cinematic` / `camera` (Task 5)
- Produces: `ui.qte = { show(chords: string[], i: number, colorHex), hit(i), miss(), hide() }`

- [ ] **Step 1:** `startQte()` แยกช่วง `sucking` (`BOSS.suck.time`): `cinematic = true`, ล้าง runner/พื้นเตือน/มอน (เหมือนเดิม), เด็กเลื่อนเข้าปากบอส (group + (0, ~5, 0) ตามโมเดล) แบบเร่งขึ้น หด scale 1→0.2 หมุนรอบ y, ลมดูดเข้าหาบอสทุก ~0.2 วิ; `camera` เล็งปากบอส zoom 1.6→0.9; เหลือ `close` วิ → `ui.suckIn(close)` vignette วงกลมหดจนมืด (radial-gradient/mask ผ่าน CSS variable + transition ไม่ใช้ blur) → เข้า QTE (`player.object.visible = false`, scale คืน 1)
- [ ] **Step 2:** QTE ใหม่ใน bossUi: ลบกล่องขอบแข็ง `.qte-key`; ลูกศรปัจจุบันเป็นตัวลูกศรใหญ่สีเครื่องดนตรีบน `backGlow(hazeRgb(c))` + `fogBank()` หายใจช้า; ลูกศรถัดไป 2 ตัวจางเล็กด้านขวา; `hit(i)` แตกเป็นประกายลอยขึ้น + เพิ่มรอยแตกแสงบนฉากท้อง (เส้นแสงเอียง seed ตาม i); `miss()` หมอกสั่น 0.25 วิ + มืดบีบเข้า; ทุก animation หยุดได้ด้วย `#ui.calm`
- [ ] **Step 3:** boss.js `showQte` / `qteInput` เรียก `ui.qte.*` (กติกาเดิม `BOSS.qte`, กดผิดไม่เสียหัวใจ)
- [ ] **Step 4:** Run `npm test && npm run build` → PASS; browser: ทำหัวใจ 2 ดวงแตก → ถูกดูด → จอปิดวง → QTE กดถูก/ผิด → ชนะ → outro; screenshot ช่วงดูดและ QTE; fps ใน debug ไม่ตก
- [ ] **Step 5:** Commit `feat(boss): sucked-in transition and misty light QTE`

---

### Task 8: ตรวจรวม + เอกสาร + log

**Files:**
- Modify: `docs/design-doc.md` (ส่วนบอส: โดดลงจากเวทีแล้วเดินไถลช้า, สกิล 3 ท่า, พื้นเตือนแดง), `ai-logs/DEVLOG.md`
- Create: `Context/quests/Q-20261216-boss-fight.md` (รูปแบบเดียวกับ Quest เดิม, ลิงก์ spec + plan)

- [ ] **Step 1:** browser dev: title → Boss test → เล่นจบ 3 เฟส ไม่มี console error
- [ ] **Step 2:** Review Focus 1: pause → Restart ในห้องบอส → intro เล่นใหม่, `document.querySelectorAll('#boss-hud').length === 1`
- [ ] **Step 3:** ทางปกติ: `?zone=stage3` เดินเข้าประตูโรงละคร → intro เล่น
- [ ] **Step 4:** แก้ docs + DEVLOG + Quest (Validation เขียนเฉพาะที่ตรวจจริง)
- [ ] **Step 5:** `npm test && npm run build` → PASS; Commit `docs(boss): update design doc, devlog, quest`
