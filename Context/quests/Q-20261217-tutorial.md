### 2026-12-17 — Q-20261217-tutorial — tutorial เป็นเควสเริ่มต้นในรั้วกลาง Gridlock
- Status: active
- Owner: Claude Code (desktop session)
- Goal: ตาม spec docs/superpowers/specs/2026-12-17-tutorial-quest-design.md (เดิน → dash → ตีมอน 2 → การ์ดสกิล → คอมโบ+มอน 3 → การ์ดอาวุธ → Q/E แล้วเล่นด่านต่อ; ไม่มี slow-mo) — แทนเป้าหมายเดิม (คำใบ้ครั้งแรก + โลกช้า)
- Files: src/world/tutorial.js, src/world/tutorialQuest.js, src/fx/tutorialFence.js, src/main.js, src/ui/levelUp.js (cards/grant/hold), src/entities/player.js (minHearts 1 บรรทัด), src/style.css, tests/tutorialQuest.test.js, tests/tutorialFence.test.js
- Context: คำขอผู้ใช้ 2026-12-17; plan docs/superpowers/plans/2026-12-17-tutorial-quest.md; branch `tutorial-quest`
- Validation: vitest 152/152, vite build ผ่าน; เบราว์เซอร์: title→Start→cutscene→เควสครบ 7 ขั้น, Restart กลางเควสเริ่มใหม่, จบแล้วหัวใจเต็ม เลเวล 2 Sound 0 มินิบอสออก ไม่มี console error
- Next action: ผู้ใช้เล่นจริงตรวจความรู้สึก/ข้อความ แล้วตัดสินใจ merge branch `tutorial-quest`
