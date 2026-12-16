# Context — ดัชนีเอกสาร

เลือกอ่านตามงาน ไม่ต้องอ่านทุกไฟล์ เรื่องหนึ่งมีเอกสารเจ้าของหลักแห่งเดียว ที่อื่นใช้ลิงก์

## ระบบการทำงานของ AI
| ไฟล์ | หน้าที่ | อ่านเมื่อ |
| --- | --- | --- |
| [Rules.md](Rules.md) | workflow ขอบเขตงาน เกณฑ์จบ กติกาหลาย agent | ทุก session |
| [Status.md](Status.md) | บริบทปัจจุบัน วันที่ตรวจ หลักฐาน ข้อจำกัด | ทุก session |
| [Roles.md](Roles.md) | manager / researcher / coder และนิสัยที่ต้องมี | ทุก session |
| [References.md](References.md) | แหล่งอ้างอิงทางการ ลำดับความน่าเชื่อถือ | ก่อนหาข้อมูลภายนอก / ใช้ API ที่ไม่แน่ใจ |
| [Agent-Handoff.md](Agent-Handoff.md) | วิธีดู Active Quest Board สถานะ template | ทุก session (ส่วน Board) / ตอนสร้างหรือปิด Quest |
| [quests/](quests/) | Quest ที่ยังไม่ปิด หนึ่งงานต่อหนึ่งไฟล์ | อ่านชื่อ/สถานะ/เจ้าของทุกไฟล์ รายละเอียดเฉพาะที่เกี่ยว |
| [Edit-Log.md](Edit-Log.md) | การแก้ไขล่าสุด 10 งาน | เมื่อต้องรู้ว่าใครแก้อะไรล่าสุด |
| [archive/](archive/) | Quest ที่ปิดแล้ว Log เก่า snapshot | เมื่องานต้องใช้ประวัติเท่านั้น |

## เอกสารเกม (ของเดิมใน `docs/`)
| ไฟล์ | เนื้อหา | อ่านเมื่อ |
| --- | --- | --- |
| [docs/rule-doc.md](../docs/rule-doc.md) | กติกาการแข่ง เดดไลน์ เครื่องมือที่ใช้ได้ | ก่อนเพิ่ม library/เครื่องมือ หรือเรื่องส่งงาน |
| [docs/design-doc.md](../docs/design-doc.md) | Game design: ระบบ ศัตรู ด่าน UI เสียง asset | งาน gameplay / content |
| [docs/visual-plan.md](../docs/visual-plan.md) | แผนภาพ แสง วัสดุ | งาน visual / world |
| [docs/vfx-plan.md](../docs/vfx-plan.md) | แผน VFX | งาน effect |
| [docs/sfx-plan.md](../docs/sfx-plan.md) | แผนเสียง | งานเสียง (`src/audio/`) |
| [docs/animation-handoff.md](../docs/animation-handoff.md) | คลิปแอนิเมชันที่ต้องทำใน Tripo + สถานะ | งานโมเดล/แอนิเมชัน |
| [docs/animation-changes.md](../docs/animation-changes.md) | สรุปงานแอนิเมชันที่ทำแล้ว (snapshot 16 ธ.ค.) | แก้ `src/entities/models.js` |

## Log ตามกติกาการแข่ง
- [ai-logs/DEVLOG.md](../ai-logs/DEVLOG.md): library, license, AI sessions, `[MANUAL]` edits ต้องดูแลตามกติกาการแข่ง แยกจาก Edit-Log

## Resource catalog (ไม่อ่านทั้งหมดโดยอัตโนมัติ)
- `.claude/skills/`, `.agents/skills/`: skill ของ agent เปิดเฉพาะ skill ที่ใช้
- `Model 3d/`, `public/`, `sfx/`: asset
