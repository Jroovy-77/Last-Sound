### 2026-12-17 — Q-20261217-tutorial — คำใบ้สอนเล่นในเกม (ครั้งแรกที่เจอ)
- Status: active
- Owner: Claude Code (desktop session)
- Goal: (+ สปอตไลต์ จอมืด โลกช้า 0.3x Enter ไปต่อ) หลัง cutscene ด่าน 1: สอนกดบีท → บอกภารกิจ → อธิบายจุดบนมินิแมพ; ครั้งแรกที่ประตูเปิด / การ์ดขึ้น / ได้สกิล ขึ้นคำใบ้ แต่ละอันขึ้นครั้งเดียว (localStorage, ?tutreset รีเซ็ต)
- Files: src/world/tutorial.js, src/main.js, src/ui/levelUp.js (event cardsOpen), src/style.css
- Context: คำขอผู้ใช้ 2026-12-17 (เปลี่ยนจากห้อง Studio เป็นสอนในด่านจริง)
- Validation: npm test ผ่าน; เบราว์เซอร์ ?zone=stage1&tutreset ลำดับคำใบ้ถูก การ์ดไม่โดนบัง; ยังไม่ได้เล่นจริงตั้งแต่ title→cutscene
- Next action: ผู้ใช้เล่นจริงตรวจข้อความและจังหวะ
