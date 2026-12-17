### 2026-12-17 — Q-20261217-instrument-elements — Element ประจำเครื่องแบบ Hades (ก้อน 3 ของ keepdetail-4-8)
- Status: active (กีตาร์, กลอง ผู้ใช้โอเค; ขลุ่ยเสร็จ รอผู้ใช้ดู)
- Owner: Claude Code (desktop session, ทำบน main ใน checkout เดียวกับ Q-20261217-keepdetail-4-8)
- Goal: คอมโบติดแล้วทิ้งสถานะตามเครื่อง: กีตาร์สายฟ้าชิ่ง, กลองรอยแยกเต้นตามบีท, ขลุ่ยน้ำแข็งสะสม→แข็ง→แตก; VFX ดูเป็นของจริงในสไตล์เดิม
- Files: `src/combat/elements.js` (ใหม่), `tests/elements.test.js` (ใหม่), `src/fx/elementVfx.js` (ใหม่), `src/combat/combat.js` (hook ใน `hit()` + `band` ใน spec + clear), `src/config.js` (บล็อก `ELEMENTS` เท่านั้น), `src/fx/vfx.js` (wiring 3 บรรทัด ไม่แตะฟังก์ชันที่ล็อก); กลอง: `src/audio/audio.js` (`untilBeat()` + import GROOVE), `src/main.js` (1 บรรทัด `untilBeat` ใน createCombat); ขลุ่ย: `src/entities/enemies.js` (บรรทัดแฟลชตีโดน รองรับ `e.ice` ย้อมฟ้า); ไม่แตะ `enemyBars.js` / `style.css`
- Context: [แผน](../../docs/superpowers/plans/keepdetail-4-8/03-instrument-traits.md); ทับ scope กับ Q-20261217-keepdetail-4-8 (มีงาน ก้อน 00 ที่ยังไม่ commit ใน `config.js`, `main.js`, `style.css` ห้ามย้อน) และ Q-20261216-skills-miniboss (`src/combat`, `src/fx`)
- Validation: ดูท้ายไฟล์
- Next action: ผู้ใช้ดูน้ำแข็งขลุ่ย; มินิบอส: ไม่แข็ง น้ำแข็งเกาะไม่เกินครึ่ง (ผู้ใช้สั่ง); โล่สายฟ้าเสร็จ (ผู้ใช้ผ่าน), โล่น้ำแข็งเสร็จ (ผู้ใช้ผ่าน), เสียง element 8 เสียงผ่าน; ทดสอบคอมโบวงแล้ว (ติดครบสาม, CPU 4.9 ms/เฟรม) ผู้ใช้ผ่าน; งานใน Quest นี้ครบ รอ commit ตามที่ผู้ใช้สั่ง; เสียง element, ทดสอบ band combo

**ผลตรวจ (กีตาร์)**
- `npx vitest run` 22 ไฟล์ 243 tests ผ่าน, `npx vite build` ผ่าน (หลังย่อสายฟ้าตามที่ผู้ใช้ขอ)
- คะแนน vfx-review (subagent): รอบ 1 เดี่ยว 2.5 / คอมโบ 1.7 → รอบ 2 เดี่ยว 2.7 / คอมโบ 2.0; จากนั้นผู้ใช้ขอให้เล็กลง (เส้นสายฟ้าเล็ก) ย่อแล้ว ยังไม่ได้ให้คะแนนซ้ำ
- ในเกม: Browser pane ถูกซ่อน เลยจับภาพด้วย iframe ที่เดินเฟรมเอง (ภาพใน scratchpad ของ session) — สายฟ้าชิ่งออกจริง, hit event 12 ครั้งกับ Power Chord

**ผลตรวจ (กลอง)**
- vitest 22 ไฟล์ 246 ผ่าน, build ผ่าน; ในเกม (iframe): Push Wave กลองทิ้งรอย 3 จุด เต้น 3 บีทแล้วดับ, ดาเมจจากรอยเข้าจริง

**ผลตรวจ (ขลุ่ย)**
- vitest 23 ไฟล์ 251 ผ่าน, build ผ่าน; ในเกม: flute combo 4 ครั้ง → ชั้น 1, 2, แข็ง, แตก ตามสเปก
