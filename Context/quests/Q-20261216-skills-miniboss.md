### 2026-12-16 — Q-20261216-skills-miniboss — สกิลเฉพาะเครื่อง, มินิบอส, กรงนักดนตรี
- Status: active
- Owner: Claude Code (session skill-design implementation, เริ่มจาก session manager)
- Goal: ตามสเปก skill-design-v1: 21 สกิลเฉพาะ + VFX, ผู้คุมเงียบ, 3 กรง, เควส+ทางออก; test/build/preview ผ่าน
- Files: src/config.js, src/main.js, src/style.css, src/combat/, src/fx/, src/entities/, src/ui/, src/audio/audio.js, src/world/mapBuilder.js, tests/, docs/ui-design.md (เติมท้ายจุดเดียว), ai-logs/DEVLOG.md
- Context: แผนที่ผู้ใช้อนุมัติ 16 ธ.ค. (ทางออก = ฆ่ามินิบอสพอ, วงเงียบเฉพาะมินิบอส)
- Validation: npm test + npm run build ผ่าน (16 ธ.ค.); browser: ร่าย 21 ท่า Lv1/Lv5 ไม่มี error, เคลียร์กรง+การ์ด, ฆ่ามินิบอส, ทางออกไปด่าน 2; ยังไม่ได้เล่นจริงด้วยมือ ไม่ได้ฟังเสียง ไม่ได้ลอง stage 3
- Next action: ผู้ใช้ลองเล่น ปรับสมดุลใน config; ต่อไอคอนจาก Image Skill ทีหลัง
