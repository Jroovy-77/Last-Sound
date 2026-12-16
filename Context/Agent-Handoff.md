# Agent-Handoff — Active Quest Board

Board คือโฟลเดอร์ [quests/](quests/) หนึ่งไฟล์ต่อหนึ่ง Quest ที่ยังไม่ปิด
ไม่มีตารางรวม เพื่อไม่ให้ agent เขียนทับกัน แต่ละ agent แก้เฉพาะไฟล์ Quest ของตัวเอง

## ดู Board
อ่านหัวเรื่อง สถานะ เจ้าของ และ scope ของทุก Quest เปิดก่อน แล้วค่อยเปิดไฟล์ที่เกี่ยว:

```
rg -N "^(###|- Status:|- Owner:|- Files:)" Context/quests/
```

ถ้าไม่มี `rg`:

```
grep -E "^(###|- Status:|- Owner:|- Files:)" Context/quests/*.md
```

## สถานะ
| สถานะ | ความหมาย |
| --- | --- |
| `active` | กำลังทำงาน |
| `waiting` | รอข้อมูล การตัดสินใจ หรือการรับช่วง |
| `blocked` | ไปต่อไม่ได้ ต้องระบุ blocker และ next action |
| `ready-to-close` | ผ่านเกณฑ์และบันทึก Log แล้ว รอผู้ใช้ยืนยันปิด |

Quest ที่ปิดแล้วย้ายไป [archive/quests/](archive/quests/) ไม่มีสถานะ closed ค้างใน Board

## สร้าง Quest
- ID: `Q-YYYYMMDD-short-name` (ตัวเล็ก ตัวเลข ขีด) ตรวจใน `quests/` และ `archive/quests/` ว่าไม่ชน
- ชื่อไฟล์: `Context/quests/<Q-ID>.md`
- Owner: ชื่อ agent / chat หรือ thread ID ที่ทราบจริง ถ้าไม่ทราบให้เขียนว่าไม่ทราบ ห้ามแต่ง
- Files: path ที่รับผิดชอบชัดเจน ห้ามใช้คำว่า all
- ยาวประมาณ 8–12 บรรทัด หลักฐานยาวเก็บแยกแล้วลิงก์

## Template
```
### YYYY-MM-DD — Q-ID — ชื่องาน
- Status: active
- Owner: ชื่อ agent / chat หรือ thread ID ที่ทราบจริง
- Goal: ผลลัพธ์และเกณฑ์ตรวจรับ
- Files: path ที่รับผิดชอบอย่างชัดเจน
- Context: ลิงก์เอกสารหรือหลักฐานที่จำเป็น
- Validation: ผลตรวจจริง หรือระบุว่ายังไม่ได้ตรวจ
- Next action: ขั้นตอนถัดไปและสิ่งที่ต้องรอ
```

## รับช่วง / ปิด
- รับช่วง: เมื่อผู้ใช้สั่งเท่านั้น แก้ `Owner:` แล้วอ่าน `Next action:` ต่อ
- ปิด: ทำตาม [Rules.md §4](Rules.md#4-ขั้นตอนจบงาน)
