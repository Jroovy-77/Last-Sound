### 2026-12-18 — Q-20261218-controller — จอย Xbox / PS5 + ปรับปุ่ม
- Status: waiting (โค้ดเสร็จ รอผู้ใช้ลองจอยจริง)
- Owner: Claude Code (desktop session "Joy Controller")
- Goal: เล่นด้วยจอยได้ทั้งเกม ปรับปุ่มได้ (หน้าคีย์บอร์ดกับหน้าจอยแยกกัน) ปุ่มบนจอเปลี่ยนตาม
- Files: src/core/bindings.js, src/ui/glyphs.js, src/ui/controlsArt.js (ใหม่), src/core/input.js, src/main.js, src/config.js (CHORD_ACTION), src/style.css, src/ui/ (screens, levelUp, hud, bossUi, cutscene, questTracker, hazeArt), src/world/ (tutorial, tutorialQuest, cinematic), src/combat/combat.js, src/entities/ (boss, bossIntro, cages), src/audio/audio.js (unlock), index.html, tests/
- Context: [แบบ](../../docs/superpowers/specs/2026-12-18-controller-rebind-design.md)
- Validation: vitest 292 ผ่าน, vite build ผ่าน; ตรวจในเบราว์เซอร์ด้วยจอยจำลอง Xbox / DualSense (เมนู, ปรับปุ่ม, tutorial ถึงขั้นร่ายคอมโบ, HUD, pause, จอยหลุด, คัตซีน, ป้าย QTE) ยังไม่ได้ลองจอยจริงหรือ itch
- Next action: ผู้ใช้ลองจอยจริงทั้งสองแบบ; เขียน Edit Log (เครื่องนี้ไม่มี Python จึงรัน log-edit.py ไม่ได้)
