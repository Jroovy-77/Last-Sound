# plandetail — แผนต่อยอดจาก keepDetail (Last Sound)

> **สำหรับ agent:** นี่คือ master plan ระดับเฟส ก่อนลงมือเฟสไหน ให้แตกเป็น plan ระดับโค้ดใน `docs/superpowers/plans/` ด้วย `superpowers:writing-plans` แล้วทำด้วย `superpowers:subagent-driven-development` หรือ `superpowers:executing-plans` ใช้ checkbox (`- [ ]`) ติดตามงาน

**Goal:** ทำให้คนเล่นครั้งแรก "ซื้อ" เกมใน 5 วินาที และรู้สึกว่า "กดเป็นจังหวะ = เพลง + พลัง" ตลอดทั้งเกม
**Architecture:** สร้างนาฬิกาจังหวะกลางตัวเดียว (BeatClock อิงเวลาเสียง) ให้ทุกระบบอ่านจากที่เดียว ได้แก่ ฉากสอน, quantize เสียง, โบนัสตีตรงจังหวะ, ท่าชาร์จ, VFX, ไฟในด่าน และ landmark บอส แล้ววางฟีดแบ็กการตีกับการเล่าเรื่องด้วยกล้องไว้บนนาฬิกานี้
**Tech Stack:** JavaScript บนเบราว์เซอร์, three.js, Web Audio API, Vite (ห้ามใช้ Game Engine ตาม `docs/rule-doc.md`)
**Spec:** `docs/keepDetail.md`

**สถานะเอกสาร:** ร่างแรก เขียนภายใต้เวลาจำกัด (ตัดที่ 20:10 วันที่ 17 ธ.ค. 2026) ดูหัวข้อ Handoff ท้ายไฟล์ ส่วนที่ติดป้าย **[ตรวจแล้ว]** เปิดดูไฟล์จริงแล้ว ส่วน **[คิดว่า]** ยังไม่ได้ตรวจ

---

## Global Constraints

- เกมเป็น JavaScript บนเบราว์เซอร์ ห้ามใช้ Game Engine (`docs/rule-doc.md`)
- VFX ใหม่ทุกชิ้นทำใน three.js และต้องผ่านสกิล `last-sound-vfx-style`
- ฟลุตห้ามเป็นธีมน้ำแข็ง
- เก็บ Log AI ทุก session ใน `ai-logs/`
- ข้อความที่คนเขียนมีน้ำหนักเหนือ AI ห้ามเขียนทับการแก้ของคน
- ระบบเดิมที่ต้องต่อยอด ไม่รื้อ **[ตรวจแล้วจาก keepDetail + config]**: ลูกศร 4 ปุ่ม = C / G / Am / F (`CHORD_KEYS`), `ATTACK_INTERVAL` 0.4 วิ, คอมโบ = 3 บีทล่าสุด (`comboTracker.js`), Groove (`groove.js`), `GROOVE.bpm` 100 ใน `src/config.js` ใช้ใน `src/audio/music.js` **[ตรวจแล้ว]**
- ไอเดีย "เพลงเปลี่ยนมอนกลับเป็นคน" พักไว้ ไม่อยู่ในแผนนี้

---

## หัวใจของแผน: "One Beat"

ฟีดแบ็ก 8 หัวข้อใน keepDetail ย่อลงได้เป็นประโยคเดียว: **จังหวะต้องเห็นได้ ได้ยินได้ และให้รางวัล** ถ้าแต่ละระบบนับจังหวะเอง (tutorial นับเอง, VFX กระพริบเอง, ชาร์จนับเวลาเอง) เพลงจะไม่ตรงกันและคนดูจะไม่รู้สึกว่าเป็นเพลง แผนนี้จึงเริ่มจากนาฬิกาเดียว แล้วให้ทุกฟีเจอร์ "เสียบ" เข้ามา

```
BeatClock (อิง AudioContext.currentTime, ไม่อิงเฟรม)
 ├─ quantize: กดตอนไหนก็ได้ เสียงคอร์ดลงบีทหรือครึ่งบีทถัดไป
 ├─ onBeat grade: Perfect / Good / Off → ตัวคูณดาเมจและสไตล์ตัวเลข
 ├─ bar (1-2-3-4): ฉากสอนห้องแรก, ปล่อยชาร์จบีท 4 = เต็ม, จบคอมโบ = จบประโยค
 ├─ pulse: ไฟพื้น, รั้วแสง, HUD, landmark บอส เต้นตามบีท
 └─ CameraDirector: ซูม/slow-mo/แพนเล่าเรื่อง ใช้ร่วมกับ bossIntro เดิม
```

## Approaches (วิธีสร้าง 3 แบบ)

| แบบ | เป็นยังไง | ได้ | เสีย |
| --- | --- | --- | --- |
| **A. Forgiving groove (แนะนำ)** | กดตอนไหนก็ตีได้ เสียงถูก quantize ลงบีท ตรงบีทได้โบนัส (แนว Hi-Fi Rush) | คนใหม่ไม่ท้อ เพลงเพราะเสมอ ตรงกับ keepDetail 3.2 "ไม่ลงโทษหนัก" | ต้องทำ latency calibration และระวังเสียงช้ากว่ากด |
| B. Strict rhythm | ต้องกดตรงบีทเท่านั้น ไม่ตรง = พลาด (แนว Crypt of the NecroDancer) | ทักษะลึก ชัดว่าเป็นเกมจังหวะ | สอนใน 5 วิไม่ได้ ขัดกับ "ไม่ลงโทษหนัก" |
| C. No grid, juice only | ไม่มีกริด เพิ่มแค่ juice กับชั้นเสียง | ถูกและเร็วที่สุด | ไม่ตอบเป้า "ขายจังหวะ" คนดูข้าง ๆ ไม่ได้ยินว่าเป็นเพลง |

**การเลือก:** ผู้ใช้เลือก **A** (17 ธ.ค. 2026 ~20:06) ถ้าเวลาเหลือน้อยมาก C คือทางถอย แต่เป้า 3.2 จะไม่ครบ

## เกณฑ์ระดับ Hades II (ผู้ใช้ขอ 17 ธ.ค. 2026 ~20:07)

ทุกเฟสต้องผ่านเกณฑ์นี้ ไม่ใช่แค่ "ใช้ได้" **[คิดว่า: กลไก Hades II ในตารางเขียนจากความรู้ ยังไม่ได้เปิดตรวจ]** คำค้น: "Hades II Omega moves", "Hades II elemental essence infusion", "Hades II duo boons"

| เรื่อง | Hades II ทำยังไง | เป้าของเรา |
| --- | --- | --- |
| ท่าชาร์จ (3.4) | Omega move: กดค้างปุ่มโจมตีหรือ special จ่าย Magick มีวงชาร์จรอบตัวละคร | ปุ่มชาร์จจ่ายจาก Groove เหมือนมานา ปล่อยตรงบีท 4 ได้เต็ม |
| พลังแต่ละสาย (3.6) | boon แต่ละเทพมีสี เสียง และสถานะบนตัวศัตรูของตัวเอง + ธาตุสะสมแล้วปลด Infusion | เครื่องดนตรี = ธาตุ สะสมการ์ดสายเดียวครบ N ใบปลดโบนัสสาย |
| ผสมสาย (3.6) | Duo boon รวม 2 เทพเป็นพลังใหม่ที่มีชื่อ | band bonus 3 เครื่องเป็น "Trio" มีชื่อ เสียง และ VFX ของตัวเอง |
| การ์ด (3.5) | หน้าเลือก boon มีสีความหายาก ตัวเลขชัด อัปเกรดแสดงก่อน → หลัง และมี Codex เปิดดูได้ | การ์ดมีระดับ + Combo Book แบบ Codex |
| เล่าเรื่อง (3.8) | คุยสั้น ๆ กลางรอบ ตัวละครพูดตามสิ่งที่เพิ่งเกิด | story beat 3-6 วิ ข้ามได้ |
| ฮับ (3.7) | Crossroads กลับมาทุกรอบ | ห้องซ้อมดนตรี (ทำท้ายสุด) |
| ความแรง (3.3) | ทุกการตีมีแฟลช เสียง ตัวเลข คริติคอลเด่นกว่าชัด | ตัวเลข 3 ระดับ + hit-stop + ทุกเสียงลงบีท |

---

## เฟสงาน (เรียงตามลำดับใน keepDetail หัวข้อ 4)

### Phase 0 — เก็บข้อมูลและตัดสินใจ (ก่อนเขียนโค้ด)

- [ ] ตอบคำถามค้างใน keepDetail หัวข้อ 6 โดยเฉพาะ: ปุ่มท่าชาร์จ, ยังยึด "ไม่มีบทพูด" ไหม, เวลาที่เหลือก่อนส่ง
- [ ] อ่านเหตุผลที่ตัด slow-mo **[ตรวจแล้ว]**: spec `docs/superpowers/specs/2026-12-17-tutorial-quest-design.md` เปลี่ยนจาก hint "เจอครั้งแรก + slow-mo" เป็นเควสบังคับทีละขั้น ความเร็วปกติ แผนนี้ใส่ slow-mo กลับเฉพาะ "บีทแรก" ไม่ใช่ทุก hint จึงไม่ขัดเหตุผลเดิมทั้งหมด [ต้องให้คนเติม: ยืนยันว่าโอเค]
- [ ] หาโค้ดระบบเสียง: ไฟล์ไหนเล่นคอร์ด ใช้ Web Audio ตรง ๆ หรือไลบรารี และใช้ `bpm: 100` ที่ไหน
- [ ] วัด baseline: จับเวลาคนใหม่ตั้งแต่ควบคุมได้จนตีครั้งแรก + อัดคลิป 15 วิไว้เทียบทีหลัง
- **เสร็จเมื่อ:** มีตัวเลข baseline และคำตอบคำถามค้างเขียนกลับใน keepDetail

### Phase 1 — BeatClock + quantize + โบนัสตรงจังหวะ (keepDetail 3.2)

- [ ] **[ตรวจแล้ว]** เพลงมีนาฬิกาอยู่แล้ว: `createMusic()` ใน `src/audio/music.js` ตั้งเวลาโน้ตล่วงหน้า (`LOOK_AHEAD` 0.15 วิ) บนเวลาของ AudioContext ที่ `GROOVE.bpm` 100, วน C-G-Am-F บาร์ละคอร์ด, เริ่มนับจาก `origin = ctx.currentTime + 0.1` และเพลงเงียบจนกว่าจะมี Hits ดังนั้น **ห้ามสร้างนาฬิกาใหม่แยก** ให้ดึง `origin` กับ `beatLen` จากเพลงตัวนี้มาเป็นจังหวะกลาง
- [ ] สร้าง `src/audio/beatClock.js` เป็นตัวห่อที่อ่านจาก `createMusic` มี `beatAt(t)`, `nextBeatTime(subdivision)`, `grade(t) → 'perfect'|'good'|'off'`, `onBeat(cb)` (ดู ref "A Tale of Two Clocks")
- [ ] ฉากสอนต้องได้ยินบีทก่อนตีครั้งแรก แต่เพลงตอนนี้เงียบที่ 0 Hits ต้องเปิดชั้นกลองเบา ๆ ตั้งแต่เริ่ม tutorial
- [ ] เสียงคอร์ดจากการกด schedule ลง `nextBeatTime(1/2)` แต่ดาเมจออกทันที (ไม่ให้มือรู้สึกหน่วง)
- [ ] หน้าต่างตัดสิน: perfect ±70ms, good ±140ms (ค่าตั้งต้น ปรับจาก playtest) ตัวคูณ 1.3 / 1.1 / 1.0
- [ ] เสียงโดนมอนเป็นเพอร์คัชชันที่ลงบีท, จบคอมโบเล่น "cadence" (เช่น F → C) ให้เหมือนจบประโยค
- [ ] metronome เบา ๆ (hi-hat) เปิดในฉากสอน ปิด/ลดเสียงในด่านปกติได้
- [ ] ตั้งค่า audio offset (calibration) ในเมนู เพราะลำโพง/บลูทูธหน่วงต่างกัน
- **ทดสอบ:** unit test ของ `grade()` และ `nextBeatTime()` ด้วยเวลาปลอม (ไม่ต้องมีเสียงจริง)
- **เสร็จเมื่อ (จาก keepDetail):** ปิดจอฟังคลิป 15 วิ ฟังออกว่าเป็นเพลงที่มีจังหวะ

### Phase 2 — เปิดเกม 5 วินาที (keepDetail 3.1)

- [ ] ปรับ `src/world/tutorialQuest.js` ให้ขั้นแรกคือ "ตีด้วยลูกศร" เดินได้ตั้งแต่แรกโดยไม่ต้องสอน
- [ ] Beat 1: มอนตัวแรกเดินเข้ามา → CameraDirector ซูม + `timeScale` 0.2 → ไอคอนลูกศร 1 ปุ่มเด้งตามบีท → กด → เวลากลับปกติ + คอร์ด + ตัวเลขใหญ่ + hit-stop
- [ ] Bar 1: มอน 4 ตัว ไฟ 1-2-3-4 ตามบีท กดตามได้เพลง C-G-Am-F สั้น ๆ
- [ ] พื้นหรือรั้วแสงกระพริบตาม BeatClock ให้ "เห็น" จังหวะก่อนอ่าน
- [ ] ย้ายการสอนการ์ด/คอมโบ/สลับเครื่องไปจุดที่ต้องใช้จริง
- [ ] slow-mo ต้องไม่ทำให้ BeatClock ช้า (นาฬิกาจังหวะเดินเวลาจริงเสมอ)
- **เสร็จเมื่อ (จาก keepDetail):** คนใหม่ตีครั้งแรกภายใน 5 วิ และหลังเล่น 30 วิตอบได้ว่า "กดลูกศรเป็นจังหวะเพื่อตี"

### Phase 3 — ฟีดแบ็กการตี 3 ระดับ (keepDetail 3.3)

- [ ] `src/ui/damageNumbers.js`: 3 สไตล์ ปกติ (เล็ก ขาว) / หลังอัปเกรด (มีสัญลักษณ์ ⬆ หรือสีการ์ด) / คริติคอลจบคอมโบ (ใหญ่ สีเครื่องดนตรี ขอบหนา เด้งแรง)
- [ ] รวมเลขที่ตีถี่เป็นยอดรวมนับขึ้น
- [ ] จบคอมโบ: hit-stop 60-90ms, จอสั่นเล็ก, VFX ใหญ่, เสียงหนัก
- [ ] ตีครั้งแรกหลังเลือกการ์ด: เลขกระพริบสีการ์ดนั้น 1 ครั้ง
- [ ] ตัวเลือก "ลดการสั่นจอ/แฟลช" ในเมนู
- **เสร็จเมื่อ:** คนดูคลิปแยกออกเองว่าครั้งไหนคือคอมโบสำเร็จ

### Phase 4 — การ์ดและ Combo Book อ่านออก (keepDetail 3.5)

- [ ] เปิดเกมดูการ์ดใน `src/ui/levelUp.js` ก่อน ว่าตอนนี้บอกปุ่มคอมโบและผลครบไหม (keepDetail ยังไม่ได้ตรวจ)
- [ ] การ์ดแสดงลูกศรคอมโบเป็นไอคอนใหญ่ + ไอคอนแพทเทิร์น (วง / ตรง / โซ่) + "ก่อน → หลัง" เมื่อเป็นอัปเกรด
- [ ] หน้า Combo Book ในเมนูหยุด: มีแล้ว / ล็อก / ปุ่มที่ต้องกด
- [ ] เลือกการ์ดเสร็จ ให้ลองท่านั้นได้ทันที (โชว์ไอคอนคอมโบกระพริบที่ `comboSlots.js`)
- **เสร็จเมื่อ:** คนใหม่อธิบายได้ว่าการ์ดที่เพิ่งเลือกทำอะไร โดยยังไม่ได้ลอง

### Phase 5 — ท่าชาร์จ + เอกลักษณ์แต่ละสาย (keepDetail 3.4 + 3.6)

- [ ] ปุ่มชาร์จ [ต้องให้คนเติม: Space หรือปุ่มอื่น] เลี่ยงชนกับ "กดค้างลูกศร = ตีซ้ำ"
- [ ] ชาร์จเป็นขั้นตามบีท: 1 / 2 / 3 / 4 บีท ปล่อยตรงบีท 4 = เต็ม + โบนัส perfect (แนว Power Shot ของธนูใน Hades)
- [ ] มิเตอร์วงรอบตัว + เสียงสูงขึ้นตามขั้น, แต่ละเครื่องชาร์จต่างกัน: กีตาร์ sustain, กลอง roll, ฟลุต ลมหายใจยาว
- [ ] ผลติดตัวตามสาย: กีตาร์ ชิ่ง, กลอง ผลัก/stun, ฟลุต ช้า/ดึง (ไม่ใช่น้ำแข็ง) + ไอคอนสถานะบนหัวมอน
- [ ] band bonus เดิม ทำให้เห็นชัด (VFX 3 สีรวมกัน + เสียงคอร์ดเต็มวง)
- **เสร็จเมื่อ:** ปล่อยที่ 30% กับ 100% เห็นและได้ยินต่างชัด ดาเมจต่างจริง และเห็นเอฟเฟกต์ปุ๊บรู้ว่าสายไหน

### Phase 6 — Landmark บอส + กล้องเล่าเรื่อง (keepDetail 3.7 + 3.8)

- [ ] แยก CameraDirector จาก `src/entities/bossIntro.js` ให้ใช้ซ้ำได้: `pan(target, hold, back)`, `zoom()`, `slowmo()`, ข้ามได้ด้วยปุ่มเดียว
- [ ] Landmark: โรงละครหรือเงา "ผู้คุมเงียบ" มองเห็นจากทุกด่าน มีหมอกดำหมุน ดูดแสงสีเข้าไป เต้นตาม BeatClock แบบช้าและผิดจังหวะ (ให้รู้สึกว่ามันกินเพลง)
- [ ] เริ่มด่านแรก แพนไปที่ landmark 2-3 วิ
- [ ] Story beats 3-6 วิ: ได้เครื่องใหม่ / เข้าด่านใหม่ / เจอมินิบอสครั้งแรก ใช้ภาพหมึกจาก `src/ui/cutscene.js` หรือข้อความ 1 บรรทัด ตามคำตอบเรื่อง "ไม่มีบทพูด"
- **เสร็จเมื่อ:** คนใหม่ชี้ได้ว่าบอสอยู่ทางไหนตั้งแต่ด่านแรก

### Phase 7 — Blockout ด่าน (keepDetail 3.7)

- [ ] วัดพื้นที่ว่าง: เวลาที่ผู้เล่นเดินในที่โล่งโดยไม่มีอะไร (ใส่ตัวจับเวลาโหมด debug)
- [ ] blockout กล่องเทาในข้อมูลโซน `src/world/zones.js` ทางแคบ-กว้างสลับ, จุดดึงสายตา (แสง, กรงเพลง, ของรางวัล) ตามทางหลัก
- [ ] โลกเทา จุดที่มีสีและเสียง = ทางที่ควรไป
- [ ] ฮับห้องซ้อมดนตรี: ทำเมื่อเฟสอื่นเสร็จเท่านั้น
- **เสร็จเมื่อ:** เวลาในที่โล่งลดลงเทียบ baseline Phase 0

### Phase 8 — Playtest และเก็บคลิปพรีเซนต์

- [ ] ให้คนที่ไม่เคยเล่นอย่างน้อย 3 คนลองตามเช็กลิสต์ของทุกเฟส จดตัวเลขจริง
- [ ] อัดคลิปก่อน/หลังให้ `docs/pitch-script.md` และ `docs/showcase-plan.md` ใช้

---

## Review Focus (จุดที่เทสต์ไม่ครอบแต่ผู้เล่นเจอแน่)

1. กดครั้งแรกก่อน AudioContext ถูกปลุก (autoplay policy) → ครั้งแรกเงียบ ผู้เล่นควรได้ยินคอร์ดตั้งแต่กดแรก
2. เฟรมตกหรือสลับแท็บ → นาฬิกาเพี้ยน ต้องอิงเวลาเสียง ไม่ใช่เฟรม
3. slow-mo หรือ hit-stop ไปยืด cooldown, BeatClock หรือ scheduler เสียง → เพลงหลุด
4. กดค้างลูกศร (ตีซ้ำ) กับปุ่มชาร์จทำงานพร้อมกัน → พฤติกรรมไม่ชัด
5. เครื่องกรรมการสเปกต่ำ / ลำโพงบลูทูธหน่วง → ต้องมีค่า offset และ VFX quality tier

---

## คลัง Reference (ดูอะไร ใช้กับหัวข้อไหน)

**สถานะลิงก์ (เปิดตรวจ 17 ธ.ค. 2026 ~20:05)**
- **[ตรวจแล้ว ตรงเนื้อหา]** Steam ทั้ง 5 ลิงก์ (Hi-Fi Rush, Crypt of the NecroDancer, Metal: Hellsinger, Rhythm Doctor, BPM), YouTube The Art of Screenshake (INDIGO Classes 2013), YouTube Juice it or lose it, The Level Design Book
- **[ตรวจแล้ว แก้แล้ว]** ลิงก์ Mario 1-1 เป็นช่อง Design Club ไม่ใช่ Extra Credits (เนื้อหาตรง)
- **[เปิดไม่ได้ เครื่องมือ fetch ปฏิเสธโดเมน]** web.dev, hades.fandom.com ทั้ง 2 หน้า ยังไม่ยืนยัน ให้คนเปิดเองในเบราว์เซอร์
- **[คิดว่า]** ลิงก์ที่เหลือ (supergiantgames, MDN, threejs) และทุกอันที่ให้เป็นคำค้น ยังไม่ได้ตรวจ

### จังหวะและการต่อสู้

| Ref | ดูอะไร | ใช้กับ | ลิงก์ / คำค้น |
| --- | --- | --- | --- |
| Hi-Fi Rush (Tango Gameworks) | ทุกอย่างในโลกเต้นตามบีท กดไม่ตรงก็ตีได้ ตรงได้เพิ่ม = แบบ A | 3.1, 3.2, 3.3 | store.steampowered.com/app/1817230 · คำค้น "Hi-Fi Rush GDC beat sync combat" |
| Crypt of the NecroDancer | rhythm แบบเข้ม, หัวใจเต้นที่ HUD บอกบีท = แบบ B | 3.2 | store.steampowered.com/app/247080 |
| Metal: Hellsinger | ยิงตรงบีทได้ตัวคูณ, เพลงเพิ่มชั้นตามคอมโบ (ใกล้ Groove ของเรา) | 3.2, 3.3 | store.steampowered.com/app/1061910 |
| Patapon (Sony) | คำสั่ง 4 บีทด้วยกลอง = ห้องดนตรี 1-2-3-4 สอนในไม่กี่วินาที | 3.1, 3.2 | คำค้น "Patapon rhythm command 4 beat" |
| Rhythm Heaven (Nintendo) | มินิเกมปุ่มเดียว สอนด้วยการลองเล่นทันที | 3.1 | คำค้น "Rhythm Heaven tutorial design one button" |
| Rhythm Doctor | onboarding ปุ่มเดียว กดบีทที่ 7 | 3.1 | store.steampowered.com/app/774181 |
| BPM: Bullets Per Minute | FPS roguelike ที่ต้องยิงตามบีท | 3.2, 3.7 | store.steampowered.com/app/1286350 |

### Hades (ref หลักของพี่)

| Ref | ดูอะไร | ใช้กับ | ลิงก์ / คำค้น |
| --- | --- | --- | --- |
| Hades | ภาพรวม roguelite, ฮับ House of Hades | 3.6, 3.7 | supergiantgames.com/games/hades |
| Boons | แต่ละเทพมีสีและสถานะบนตัวมอน (Zeus Jolted, Poseidon ผลัก, Ares Doom) | 3.6 | hades.fandom.com/wiki/Boons |
| Heart-Seeking Bow | ชาร์จ + Power Shot ปล่อยถูกจังหวะได้แรงกว่า | 3.4 | hades.fandom.com/wiki/Heart-Seeking_Bow |
| หน้าอัปเกรด (Pom of Power) | การ์ดแสดงค่า "ก่อน → หลัง" | 3.5 | คำค้น "Hades pom of power upgrade screen" |
| GDC: Breathing Life into Greek Myth (Greg Kasavin) | เล่าเรื่องสั้น ๆ ระหว่างรอบโดยไม่ตัดเกมเพลย์ | 3.8 | คำค้น "GDC Kasavin Hades dialogue" |
| Bastion (Supergiant) | ผู้บรรยายพูดตามสิ่งที่ผู้เล่นทำ เล่าเรื่องในเกมเพลย์ | 3.8 | supergiantgames.com/games/bastion |

### Game feel, ตัวเลข, hit-stop

| Ref | ดูอะไร | ใช้กับ | ลิงก์ / คำค้น |
| --- | --- | --- | --- |
| The Art of Screenshake (Jan Willem Nijman) | ใส่ juice ทีละชั้น เห็นผลก่อน/หลัง | 3.3 | youtube.com/watch?v=AJdEqssNZ-U |
| Juice it or lose it (Jonasson & Purho) | เกมเดียวกัน เปิด/ปิด juice ทีละตัว | 3.3 | youtube.com/watch?v=Fy0aCDmgnxg |
| Masahiro Sakurai on Creating Games | ตอนเรื่อง hitstop และความรู้สึกแรงของการตี | 3.3, 3.4 | คำค้น "Sakurai hitstop" |
| Game Feel (Steve Swink) | ทฤษฎี game feel ทั้งเล่ม | 3.3 | คำค้น "Steve Swink Game Feel book" |
| Monster Hunter Great Sword / Hollow Knight Nail Arts | ชาร์จหลายขั้นมีแฟลชบอก | 3.4 | คำค้น "Great Sword charge levels" |
| Slay the Spire | กดดูการ์ดเวอร์ชันอัปเกรดก่อนเลือก | 3.5 | คำค้น "Slay the Spire upgrade preview" |

### ด่าน, landmark, สอนเล่น

| Ref | ดูอะไร | ใช้กับ | ลิงก์ / คำค้น |
| --- | --- | --- | --- |
| Zelda: Breath of the Wild | เห็นปราสาทกับหมอกปีศาจหมุนตั้งแต่ออกจากถ้ำ (ใกล้ landmark บอสเรามากที่สุด) | 3.7 | คำค้น "GDC Breaking Conventions Breath of the Wild" |
| Elden Ring | Erdtree มองเห็นตลอด | 3.7 | คำค้น "Elden Ring Erdtree landmark level design" |
| Journey | ภูเขาปลายทางเห็นตลอด เล่าเรื่องไม่มีบทพูด | 3.7, 3.8 | คำค้น "Journey mountain landmark thatgamecompany" |
| Disney "weenie" | หลักดึงคนเดินด้วยสิ่งก่อสร้างเด่นปลายทาง | 3.7 | คำค้น "Walt Disney weenie theme park design" |
| The Level Design Book | blockout, เส้นทาง, การนำสายตา | 3.7 | book.leveldesignbook.com |
| Super Mario Bros 1-1 | สอนโดยไม่มีข้อความ | 3.1 | youtube.com/watch?v=ZH2wGpEZVgE (ช่อง Design Club) |

### เทคนิค (เบราว์เซอร์)

| Ref | ดูอะไร | ใช้กับ | ลิงก์ |
| --- | --- | --- | --- |
| A Tale of Two Clocks (Chris Wilson) | วิธีทำ scheduler เสียงแม่นด้วย lookahead = แกนของ BeatClock | Phase 1 | web.dev/articles/audio-scheduling |
| MDN `BaseAudioContext.currentTime` | นาฬิกาที่ใช้อ้างอิงบีท | Phase 1 | developer.mozilla.org/en-US/docs/Web/API/BaseAudioContext/currentTime |
| MDN Autoplay guide | ทำไมเสียงแรกเงียบ ต้อง resume ตอนกดแรก | Review Focus 1 | developer.mozilla.org/en-US/docs/Web/Media/Autoplay_guide |
| three.js docs | Clock, กล้อง, post-processing | Phase 2, 3, 6 | threejs.org/docs |

**หาต่อเองได้ที่:** GDC Vault (gdcvault.com), ช่อง YouTube "GDC", Game Maker's Toolkit, gamedeveloper.com (postmortem) ค้นด้วยชื่อเกม + "GDC" หรือ + "postmortem"

---

## ไม่จำกัดความคิด: ทางที่ยังเปิดอยู่

- **แทน metronome:** ให้มอนเดินเป็นบีท (ก้าวทุกบีท) จังหวะจะเห็นจากศัตรูเอง ไม่ต้องมี UI
- **แทน slow-mo:** "freeze on beat" หยุดโลกจนกว่าจะกดปุ่มแรก (แบบ SUPERHOT) ไม่ต้องคิดเรื่อง timeScale
- **Bar-based combo:** คอมโบ 4 บีทเต็มห้อง แทน 3 บีท ตรงกับคำพูด "1-2-3-4" ของพี่ แต่กระทบ balance ทั้งหมด
- **Call & response:** บอสเล่นวลี ผู้เล่นเล่นตอบ = เล่าเรื่อง + สอน + สู้ในช็อตเดียว
- **ห้ามลืม:** ทุกทางต้องผ่าน "เช็กว่าเสร็จ" ของ keepDetail ไม่ใช่แค่ดูเท่

---

## Handoff (ตัดงานที่ 20:10 วันที่ 17 ธ.ค. 2026)

**ทำแล้ว**
- อ่าน `docs/keepDetail.md` ครบ ตรวจ spec tutorial เรื่อง slow-mo และเจอ `bpm: 100` ใน `src/config.js`
- เขียนแผนแม่บท 9 เฟส (Phase 0-8), Approaches 3 แบบ, Review Focus, คลัง ref ~30 รายการพร้อมคำค้น

**ยังไม่ได้ทำ**
- deep-research ทำได้แค่ตรวจลิงก์ 12 อัน (ตรง 9, แก้ 1, เปิดไม่ได้ 3) ยังไม่ได้ค้นเชิงลึกหา ref ใหม่ เช่น GDC talk ของ Hi-Fi Rush, วิดีโอ Sakurai เรื่อง hitstop, GDC BOTW
- ยังไม่ได้อ่านโค้ดระบบเสียง, `comboTracker.js`, `groove.js`, `tutorialQuest.js`, `levelUp.js` ชื่อไฟล์ใหม่ใน Phase 1 จึงเป็น [คิดว่า]
- ยังไม่ได้แตกเป็น plan ระดับโค้ด (มี test, signature, คำสั่งรัน) ตาม `superpowers:writing-plans`
- ทีมยังไม่ได้เลือก Approach (AI เสนอ A)

**ขั้นถัดไป (เรียงตามความสำคัญ)**
1. ทีมตอบคำถามค้าง keepDetail หัวข้อ 6 + เลือก Approach
2. ทำ Phase 0: หาโค้ดเสียง วัด baseline
3. เขียน plan ระดับโค้ดของ Phase 1 + 2 ใน `docs/superpowers/plans/2026-12-XX-beat-clock-and-opening.md`
4. เปิดตรวจลิงก์ในคลัง ref แล้วเปลี่ยนป้ายเป็น [ตรวจแล้ว]

### อัปเดต handoff 17 ธ.ค. 2026 ~20:08 (หยุดตามเวลา 20:10)

- ผู้ใช้เลือกแบบ A แล้ว และขอเกณฑ์ระดับ Hades II (เพิ่มตารางด้านบนแล้ว)
- **[ตรวจแล้ว]** เทสต์ใช้ vitest (`npm test` = `vitest run`) ไฟล์อยู่ใน `tests/*.test.js` มี `comboTracker.test.js`, `groove.test.js`, `tutorialQuest.test.js` ให้ต่อยอด
- **[ตรวจแล้ว]** ขนาดไฟล์ที่ต้องอ่านก่อนเขียน plan ระดับโค้ด: `src/audio/audio.js` 869 บรรทัด, `src/combat/combat.js` 534, `src/combat/attacks.js` 104, `src/combat/comboTracker.js` 58, `src/combat/groove.js` 43, `src/world/tutorialQuest.js` 110, `src/core/input.js` 58
- ก่อนแก้โค้ดต้องสร้าง Quest ใน `Context/quests/` ตาม `Context/Agent-Handoff.md`
- `src/main.js` กับ `src/ui/hud.js` มีคนแก้ค้างอยู่ (ไม่ใช่ session นี้) ระวังชนกัน
- **ขั้นถัดไป:** อ่านไฟล์ข้างบน → เขียน `docs/superpowers/plans/2026-12-17-beat-clock-and-opening.md` (Phase 1 + 2) ตาม `superpowers:writing-plans` → ให้ผู้ใช้รีวิว → ลงมือ

### อัปเดต 17 ธ.ค. 2026 หลัง 20:10 (ผู้ใช้สั่งทำต่อ)

- เขียนแผนระดับโค้ด Phase 1 + 2 แล้ว: `docs/superpowers/plans/2026-12-17-beat-clock-and-opening.md` (10 task, มีเทสต์ vitest ของ beatClock / music stage / pressGrade / slowmo / tutorialQuest / tutorialFence)
- **[ตรวจแล้ว]** ระบบที่ต่อยอด: `play(id, { when })` ใน `audio.js` หน่วงเสียงได้อยู่แล้ว, `main.js` มี hit-stop และ shake อยู่แล้ว, `createCombat` มี `damageMult` ให้เพิ่ม `rhythm` แบบเดียวกัน, `iso.follow` รับ `{target, zoom, lerp}` จากกล้องบอส
- **ติดอยู่:** Quest `Q-20261217-tutorial`, `Q-20261216-skills-miniboss`, `Q-20261217-boss-fight` ยัง active และถือไฟล์ที่แผนนี้ต้องแก้ ต้องให้ผู้ใช้สั่งรับช่วงหรือปิดก่อน (Task 0)

### อัปเดต 17 ธ.ค. 2026 ~20:45 — ลงมือ 3.1 / 3.2 / 3.3 แล้ว (Quest `Q-20261217-beat-clock`)

- 3.2: `src/audio/beatClock.js` (จังหวะจากเพลงเดิม), เกรด perfect/good/off คูณดาเมจ 1.3 / 1.1 / 1.0, เสียงตีและคอมโบลงกริด 1/4 บีท (หน่วง ≤ 0.1 วิ), จุด 1-2-3-4 + ป้าย PERFECT/GOOD (`src/ui/beatPulse.js`), กลองเบาในฉากสอน
- 3.3: ตัวเลข 3 ระดับใน `src/ui/damageNumbers.js` (plain / beat ♪ / crit !) + ▲ หลังเลือกการ์ด + รวมเลขที่ตีถี่
- 3.1: ขั้นสอนใหม่ firstBeat → bar → dash → ... (`tutorialQuest.js`), slow-mo 0.2 + กล้องซูมเข้า (`src/core/slowmo.js`, `tutorial.js`), รั้วแสงและปุ่มเต้นตามบีท
- ตรวจแล้ว: 203 เทสต์ผ่าน, build ผ่าน, ลองใน preview แล้ว (รายละเอียดใน Quest) ยังไม่ได้ playtest กับคนจริง

---

## อัปเดต 2026-12-17 ~22:00: เปลี่ยนจาก Approach A เป็น "จังหวะ = เรียงคอร์ด"
ผู้ใช้ตัดสิน: ไม่วัดเวลากดแล้ว (ตัด ×1.3 ตีตรงบีท, แถบ 4 จุด, Perfect/Good, ตัวเลข ♪). จังหวะคือการเรียงคอร์ดเป็นสกิลต่อกัน: Hits นับการต่อสกิล เพิ่มชั้นเพลง และคูณดาเมจสกิล ×1.1 ต่อ Hit (สูงสุด ×2). มีแถวลูกศรแนะนำสกิลที่พร้อมใช้. เสียงยังเลื่อนลงจังหวะเพลงให้เองเพื่อให้ฟังเป็นเพลง. รายละเอียด: Context/quests/Q-20261217-beat-clock.md

## อัปเดต 2026-12-17 ~23:00: เอาระบบจังหวะออกทั้งหมด
ผู้ใช้ตัดสิน: ไม่มีระบบจังหวะ กลับเป็นแบบเดิม (ไม่มีแถวลูกศรแนะนำ, คอมโบโน้ต, ×1.1 ต่อ Hit, เสียงเลื่อนลงกริด, เพลง/รั้วเต้นตามบีท). Hits กลับเป็นตัวคูณตามขั้นเดิม. ฉากสอนเริ่มที่สอน 4 คอร์ดเลย มอนวางตามรูปท่าของแต่ละปุ่ม กดปุ่มละครั้ง. รายละเอียด: Context/quests/Q-20261217-beat-clock.md
