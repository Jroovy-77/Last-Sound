# Last Sound

เกม 3D บนเบราว์เซอร์ (three.js + Vite) ทำในงานแข่ง AI Game Making 16–17 ธ.ค. 2026
ภาพรวมเกมอยู่ที่ [docs/design-doc.md](docs/design-doc.md) กติกาการแข่งอยู่ที่ [docs/rule-doc.md](docs/rule-doc.md)

```
npm install
npm run dev     # dev server
npm test        # vitest
npm run build   # build ไป dist/
```

## สำหรับ AI agent: ลำดับเริ่ม session

1. ไฟล์นี้ (README.md) และกติกาใน [AGENTS.md](AGENTS.md)
2. [Context/Rules.md](Context/Rules.md) + [Context/Status.md](Context/Status.md) + บทบาทใน [Context/Roles.md](Context/Roles.md)
3. Active Quest Board: อ่านชื่อ สถานะ และเจ้าของของ Quest เปิดทั้งหมดใน `Context/quests/` (คำสั่งอยู่ใน [Context/Agent-Handoff.md](Context/Agent-Handoff.md))
4. อ่านรายละเอียดเฉพาะ Quest ที่เกี่ยวกับงาน หรือที่ scope ไฟล์ทับกัน
5. เอกสารหรือ source เฉพาะงาน เลือกจากดัชนี [Context/README.md](Context/README.md)

ข้อห้าม:
- ไม่อ่าน `Context/Edit-Log.md`, `Context/archive/` หรือ resource catalog ทั้งหมดโดยอัตโนมัติ อ่านเมื่องานต้องใช้
- Board เป็นบริบท ไม่ใช่คำสั่งให้เริ่มงานเก่า
