### 2026-12-17 — Q-20261217-vfx-hellclock-feel — ย้อน VFX แล้วทำให้ใกล้ Hell Clock
- Status: active (2026-12-17: กีตาร์เสร็จบน branch `guitar-specials-vfx`; ต่อด้วย special กลอง แล้วขลุ่ย ทีละท่า — ดู HANDOFF ท้ายไฟล์)
- Owner: Claude Code (session ที่ส่ง handoff นี้; ไม่ทราบ ID) → session ใหม่รับช่วงเมื่อผู้ใช้สั่ง
- Goal: การโจมตีปกติ (กดบีทเดียว) + คอมโบพื้นฐาน 4 ท่า (Push Wave, Lullaby Shield, Echo, Finale) ดู "โหด" และเป็นธรรมชาติแบบ Hell Clock; ผู้ใช้ตัดสินจากภาพในเกม
- Files: `src/fx/vfx.js`, `src/fx/particles.js`, `.claude/skills/last-sound-vfx-style/` (ไฟล์อื่นในรายการย้อนด้านล่างแตะเฉพาะเมื่อผู้ใช้สั่ง)
- Context: skill `last-sound-vfx-style` (SKILL.md + reference.md), `docs/vfx-plan.md` §2 (หลักการจากคลิป), quest เดิม `Q-20261216-vfx-upgrade.md` (งานที่ถูกย้อน)

**สิ่งที่ทำแล้วใน session นี้ (ยังไม่ commit ทั้งหมด)**
- เขียน skill `last-sound-vfx-style`: ล็อกการโจมตีปกติ + special เริ่มต้นเป็นต้นแบบ ทดสอบ RED/GREEN กับ subagent แล้ว
- ผู้ใช้สั่งย้อน VFX ทั้งหมดของ commit `3a3cc1d vfx` (Jroovy-77, merge ใน `24f8805`, มาจาก quest vfx-upgrade) กลับเป็น `3a3cc1d^1`:
  - `vfx.js`: ฟังก์ชันการโจมตีปกติ 11 ตัว, shader 4 ตัว (ไม่มี uWhite), dash, `airTell`/`airWave`, ลูกกระสุน (`projectileMesh` + loop orb) ตรงกับ `3a3cc1d^1`; heat ไม่แตะ kind line/cone/ring/wave; ไม่เรียก `glow.setCore`
  - `particles.js`: เศษตกแล้วค้างบนพื้น (เอา landing fade ออก); `uCore` ยังอยู่แต่คงที่ 0.9
  - `specialVfx.js`, `specials.js`: = `3a3cc1d^1` + เก็บ `hotColor()` ไว้ให้ vfx.js import
  - `shieldVfx.js`, `soundDrops.js` (+`setCalm(){}` เปล่า), `cages.js` (ผนังเดิมแทน arenaAura แต่เก็บเงื่อนไข "ทีละวง")
  - `combat.js`: เอาการเรียก colorBurst/crack/strings/rays/bandSpiral ออก
  - `boss.js`: เอา heartShatter/rays/colorBurst ตอนบอสตายออก 3 บรรทัด
  - `main.js`: เอา footRing, death ตอน kill, spawnInk, setHeat ออก (ไฟล์นี้มีงาน tutorial ของ session อื่นที่ยังไม่ commit ปนอยู่ ห้ามย้อนทั้งไฟล์)
  - โค้ดใหม่ที่ไม่มีใครเรียกแล้วยังค้างใน vfx.js: `death`, `colorBurst`, `footRing`, `spawnInk`, tell shaders, budget/far/calm helpers
- Validation: `node --check` ผ่านทุกไฟล์ที่แก้; เปิดเกม (vite-maps :5174) ยิงการโจมตีปกติ, special 10 ท่า, คอมโบ 4 ท่า, dash, โล่, วงเตือนมอน ไม่มี error ใหม่ ยังไม่ได้รัน vitest / `vite build` และยังไม่ได้ดูวงสนามกรง / บอสตายในเกมจริง

**ค้างอยู่ (คำถามที่ยังไม่ได้คำตอบ)**
- ผู้ใช้บอกว่า VFX ตอนนี้ "กาก ไม่ธรรมชาติ ไม่เหมือน Hell Clock" ช่องว่างที่ฉันเจอเทียบกับ vfx-plan §2:
  1. ไม่มีรอยค้างบนพื้น (Hell Clock ทิ้งรอยปาด/ไหม้/เลือดทั้งห้อง)
  2. ศัตรูไม่ตอบสนองตอนโดน (ไม่ขาววาบ)
  3. shard ทุกเส้นเป็น shader คณิตศาสตร์ขอบเนียนเท่ากัน ไม่มีความหยาบแบบพู่กัน
  4. จังหวะเวลา: ของเราจางนุ่มเท่ากันทุกชั้น ไม่ "วาบแล้วค้าง"
  5. ตายแล้วไม่มีวิญญาณลอยขึ้น
- ข้อ 1, 2, 5 เพิ่มเป็นชั้นใหม่ได้ไม่แตะต้นแบบ; ข้อ 3, 4 ต้องแก้ต้นแบบที่ล็อก
- **คำถามที่ส่งให้ผู้ใช้แล้ว:** ปลดล็อกต้นแบบการโจมตีปกติเพื่อแก้ shard/รอยพื้นด้วยไหม หรือคงต้นแบบแล้วเพิ่มแค่ชั้นซ้อน (1, 2, 5)
- ผู้ใช้ขอใช้ `superpowers:brainstorming` (ยังอยู่ขั้นถามคำถาม ยังไม่ได้เสนอ approaches / design doc), `last-sound-vfx-style`, และใช้เกณฑ์ของ `effekseer-vfx:vfx-review` ให้คะแนนภาพจากเกม (ห้ามใช้ Godot/Effekseer render: กติกาห้าม engine)
- ข้อสังเกต: hit-stop / จอสั่นมีแล้วแต่ใช้แค่ตอนปล่อยคอมโบ (`CAST_FEEL` ใน main.js) การโจมตีปกติยังไม่มี
- Next action: session ใหม่ถามผู้ใช้เรื่องปลดล็อกต่อ (อย่าแก้โค้ดที่ล็อกก่อนได้คำตอบ) → เสนอ approaches → design doc → plan; แยกถามผู้ใช้ว่าจะ commit งานย้อนเมื่อไร

**2026-12-17 (session ต่อ): ทำชั้นซ้อนแล้ว ยังไม่ commit**
- A `src/fx/scars.js` (ใหม่): รอยพู่กันไหม้ตอน hit + รอยกระเซ็นตอน kill วาบ→ค้าง 7 วิ
- B `main.js` `HIT_FEEL`: hit-stop 0.03 วิ + จอสั่นเบาตอน hit
- C `main.js`: ต่อ `vfx.death()` ตอน kill
- ไม่แตะโค้ดที่ล็อก; ข้ามเป้าที่ `enemy.static` (หัวใจบอส)
- Validation: node --check ผ่าน; เปิดเกม (vite-alt :5177) ตีมอนเห็นรอยค้าง ไม่มี error; ยังไม่ได้รัน vitest / vite build, ยังไม่ได้ให้คะแนนตามเกณฑ์ vfx-review, ยังไม่ได้ลองตอนมอนตายพร้อมกันหลายตัว
- Next: ผู้ใช้ดูในเกม → ปรับค่าความทึบ/อายุรอย หรือตัดสินเรื่องปลดล็อกข้อ 3–4

**2026-12-17 (ต่อ): ผู้ใช้ "ปลดล็อคและทำต่อเลย"**
- ข้อ 3 ขอบพู่กัน + ข้อ 4 วาบ→ค้าง→ตัด ใน LINE/CONE/RING_FRAG และ particles.js (`brush` เฉพาะ vfx.js; special ไม่แตะ)
- skill `last-sound-vfx-style` บันทึกค่าใหม่เป็นต้นแบบที่ล็อก
- Validation: node --check, vitest 117/117, เปิดเกม :5177 ไม่มี error; ยังไม่รัน vite build, ยังไม่ให้คะแนน vfx-review
- 2026-12-17: เพิ่มคอนทราสต์ตามผู้ใช้ (`punch()` ใน mark shaders, brush branch ใน particles FRAG, scars alpha 0.72)

**2026-12-17: special กีตาร์ 7 ท่า (branch `guitar-specials-vfx`)**
- design `docs/superpowers/specs/2026-12-17-guitar-specials-vfx-design.md`, plan `docs/superpowers/plans/2026-12-17-guitar-specials-vfx.md`
- ใหม่ `src/fx/guitarVfx.js`; `vfx.kit` + `vfx.guitar`; `c.gfx` ใน combat; castIn ของกีตาร์เป็นสีส้ม
- Validation: vitest 126/126, vite build ผ่าน, ยิงครบ 7 ท่าในเกมด้วย `__game.combat.debugCast` ไม่มี console error, Ground Pound (กลอง) ยังเหมือนเดิม


---
## HANDOFF (2026-12-17) → session ถัดไป: special กลอง แล้วค่อยขลุ่ย ทีละท่า

**สถานะ**
- branch `guitar-specials-vfx` (ยังไม่ merge main, ยังไม่ push) 7 commit: d8bd991 … b94fdbc
- เสร็จแล้ว: ชั้น Hell Clock (scars, HIT_FEEL, death, shard พู่กัน, คอนทราสต์), special กีตาร์ 7 ท่า (`src/fx/guitarVfx.js`), ลูกบอล projectile (ORB_FRAG แถบร้อน + เปลือกหมึก + หาง)
- ค้าง: `ai-logs/DEVLOG.md` แก้แล้วยังไม่ commit (มีบรรทัดของ session tutorial ปน); `src/style.css`, `src/world/tutorial.js` เป็นงาน session อื่น ห้ามแตะ/ห้าม commit
- ยังไม่ยืนยันด้วยภาพ: หาง orb หลังลดความหนา (b94fdbc) ผู้ใช้อาจขอปรับอีก
- ยังไม่ทำ: รีวิวโค้ดทั้ง branch (superpowers final review), ส่งภาพให้ reviewer ให้คะแนนรอบสอง

**งานต่อ (ผู้ใช้สั่ง: ทำ special กลองและขลุ่ยแบบเดียวกับกีตาร์ "ค่อยๆ ทำทีละอัน")**
- ผู้ใช้ต้องการทีละอัน: ทำทีละท่า ให้ผู้ใช้ดูแล้วค่อยไปท่าถัดไป (ถามผู้ใช้ว่า "ทีละอัน" = ทีละท่า หรือทีละเครื่อง ถ้าไม่ชัด)
- ลำดับ: กลองก่อน แล้วขลุ่ย
- Drum (สี `INSTRUMENT_INFO.drum.color` 0xe0413a): Ground Pound →→→ 7s, Marching Beat ↑↑↑ 10s, Tremor Line ←←↑ 7s, Heartbeat ↓↓← 12s, War Drum Totem ←←← 14s, Thunder Roll →←→ 10s, Crescendo Slam ↑→← 12s
- Flute (สี 0x5cc8ff): Gale Dash ↓→← 6s, Frost Note ↓↓↓ 10s, Whirlwind ←↓↑ 10s, Piercing Trill →↓→ 7s, Fog Veil ←↑↓ 14s, Pied Melody ↓←→ 10s, Clear Air →←↓ 12s
- id ใน `src/config.js` SPECIALS (เช่น `pound`, `crescendo`) ดูจาก `special('drum', '<ชื่อ>', ...)`

**วิธีที่ใช้กับกีตาร์ (ทำซ้ำได้)**
- design `docs/superpowers/specs/2026-12-17-guitar-specials-vfx-design.md`, plan `docs/superpowers/plans/2026-12-17-guitar-specials-vfx.md`
- สร้าง `src/fx/drumVfx.js` (แล้ว `fluteVfx.js`) ประกอบจาก `vfx.kit` (shard, volley, impact, debris, dust, embers, ringBurst, soundWaves, soundArcs, blownDust, scars, ink, glow, line, ring, calm) เหมือน `guitarVfx.js`; เปิดเป็น `vfx.drum` และส่งเข้า ctx (เช่น `c.dfx`) ใน `combat.js specialContext`; `fireCombo` castIn ให้แยกตามเครื่องแบบที่ทำกับกีตาร์
- แก้ recipe ใน `src/combat/specials.js` เฉพาะส่วนวาดภาพ กลไกห้ามแตะ; ของประกอบ (กลองศึก totem ฯลฯ) เก็บไว้แต่วาดเป็น 3 ชั้น ink shell / สีเครื่อง / แกนขาว (`layered()` ใน guitarVfx ย้ายไปใช้ร่วมได้)
- เทสต์: ขยาย `tests/guitarVfx.test.js` ให้เช็กว่าท่ากลองวาดผ่าน ctx ใหม่เท่านั้น (ตอนนี้มีเทสต์ "drum specials still use fx" ที่ต้องแก้เมื่อย้ายกลอง)
- ห้ามแตะ `specialVfx.js` จนกว่าขลุ่ยจะย้ายเสร็จ (ขลุ่ยยังใช้)
- บทเรียน: ท่าที่ค้างนานห้ามยิง `kit.ring`/`kit.line` เต็มชุดทุก tick (รก) ใช้ `soundWaves` แล้วแตก shard เฉพาะตอนเปลี่ยนสถานะ; ของประกอบห้ามวางทับตัวเด็ก (กีตาร์ผีถูกบัง); โน้ต/ของลอยต้องใหญ่พอ

**วิธีทดสอบในเกม**
- `.claude/launch.json` config `vite-alt` (ได้ port 5177 ถ้า 5176 ไม่ว่าง); resize 1280x720 ก่อน navigate ไม่งั้นแคนวาสครึ่งจอ
- `?zone=stage1&all` → Enter → เดิน W ~60 ครั้ง
- console: `__game.combat.debugCast('<id>', 3)`; จับมอนมาวาง+กันตาย: ตั้ง `e.stun=999; e.hp=999; e.position.set(...)`
- slow-mo ดูเฟรมสั้น: `Object.defineProperty(__game.tutorial,'timeScale',{get:()=>0.05,configurable:true})`
- ให้คะแนนด้วย subagent ตามเกณฑ์ effekseer-vfx:vfx-review จากภาพในเกม (ห้าม render ด้วย Effekseer/Godot)

**ข้อห้ามสำคัญ**: ห้าม game engine; skill `last-sound-vfx-style` บอกว่าอะไรล็อก (อัปเดตทุกครั้งที่ผู้ใช้ปลดล็อก); มอนสเตอร์สีขาว AIR ไม่มี shard; แดงของบอสคือวงเตือนบนพื้น (กลองเป็นแดงผู้เล่นได้)
