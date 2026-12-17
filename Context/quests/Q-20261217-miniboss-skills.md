### 2026-12-17 — Q-20261217-miniboss-skills — สกิล mini-boss (The Hush / Iron Bellow) + บัฟบอสสุดท้าย
- Status: ready-to-close
- Owner: Claude Code (session ไม่ทราบ ID)
- Goal: The Hush ปัดเสี้ยวกว้างด้านหน้า, Iron Bellow กลิ้งวนรอบผู้เล่น (storm ring + dash), ใช้ใน stage 3, และบอสสุดท้ายเลือดเยอะ/เร็วขึ้น (แก้เฉพาะตัวเลข) เกณฑ์: npm test ผ่าน และ VFX ใช้แค่ AIR/ฝุ่นเทาตามกติกา
- Files: src/config.js, src/entities/minibossSkills.js, src/entities/miniboss.js, src/fx/minibossVfx.js, src/fx/vfx.js (บรรทัด wiring เดียว), tests/bossSkills.test.js, tests/minibossSkills.test.js, tests/minibossVfx.test.js, ai-logs/
- Context: spec [docs/superpowers/specs/2026-12-17-miniboss-skills-boss-buff-design.md](../../docs/superpowers/specs/2026-12-17-miniboss-skills-boss-buff-design.md), plan [docs/superpowers/plans/2026-12-17-miniboss-skills-boss-buff.md](../../docs/superpowers/plans/2026-12-17-miniboss-skills-boss-buff.md)
- Validation: npm test 172/172 ผ่าน, build ผ่าน; ลองในเกม (worktree, port 5191): ด่าน 1 ปัด tell+hit, ด่าน 2 storm tell/roll/วงปิด/dash/daze, ด่าน 3 มีทั้งสองตัว ไม่มี error; คะแนน VFX รอบ 1: ปัด 6.75, กลิ้ง 7.0 → แก้แล้ว (8aded4a) ยังไม่ได้ให้คะแนนซ้ำ (pane ซ่อน เรนเดอร์ ~2 fps)
- Next action: ผู้ใช้ลองเล่น/ดูท่าปัดหลังแก้ แล้วตัดสินใจ merge branch miniboss-skills เข้า main; export log session นี้ลง ai-logs/
