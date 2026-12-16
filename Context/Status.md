# Status — บริบทปัจจุบัน

ไม่ใช่ backlog งานค้างอยู่ใน [quests/](quests/) แก้ไฟล์นี้เมื่อบริบทเปลี่ยนจริง พร้อมวันที่และหลักฐาน

- ตรวจล่าสุด: 2026-12-16 โดย Claude Code (Q-20261216-ai-setup)
- หลักฐาน: `git log` (ล่าสุด `6e1541b pre-sfx`), `package.json`, หัวข้อใน `docs/*.md`
- ข้อจำกัด: ยังไม่ได้รัน `npm test` / `npm run dev` ในการตรวจนี้ ข้อมูลด้านล่างไม่ยืนยัน runtime

## โปรเจกต์
- เกม 3D บนเบราว์เซอร์ three.js `^0.187` + Vite `^8`, tests ด้วย Vitest `^5` (`tests/`)
- งานแข่ง: เดดไลน์ส่ง 17 ธ.ค. 2026 15:00 น. ห้าม Game Engine ต้องเก็บ AI log ใน `ai-logs/` — รายละเอียด [docs/rule-doc.md](../docs/rule-doc.md)
- โค้ดแยกตามระบบใน `src/`: `audio/`, `combat/`, `core/`, `entities/`, `fx/`, `ui/`, `world/`
- เสียงสังเคราะห์ด้วย Web Audio ในโค้ด ไม่มีไฟล์เสียง (ตาม [ai-logs/DEVLOG.md](../ai-logs/DEVLOG.md))

## Snapshot สถานะงาน (จากเอกสาร 16 ธ.ค. ไม่ได้ตรวจ runtime)
- แอนิเมชัน: ดูตารางสถานะใน [docs/animation-handoff.md](../docs/animation-handoff.md)
- เสียง / VFX / ภาพ: แผนอยู่ใน `docs/sfx-plan.md`, `docs/vfx-plan.md`, `docs/visual-plan.md` ความคืบหน้าจริงต้องดูจากโค้ด
