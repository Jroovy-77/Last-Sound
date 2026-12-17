### 2026-12-17 — Q-20261217-vfx-hellclock-feel — ย้อน VFX แล้วทำให้ใกล้ Hell Clock
- Status: waiting (2026-12-17: ผู้ใช้ตอบแล้ว "เพิ่มชั้นซ้อนก่อน" ไม่ปลดล็อกต้นแบบ; งานย้อน commit แล้วใน `8e46677`; ทำชั้นซ้อน A/B/C + ผู้ใช้ปลดล็อกแล้วทำข้อ 3–4; รอผู้ใช้ดูในเกม ยังไม่ commit)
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
