---
name: last-sound-vfx-style
description: Use whenever making, changing, tuning or reviewing ANY combat VFX in Last Sound (src/fx/*, src/combat/specials.js) — new skills, specials, enemy attacks, boss tells, or requests like "make the shards punchier / brighter / thicker" or "make the specials match the style". Holds the locked reference (normal attacks + the starting instrument specials) that must never be edited.
---

# สไตล์ VFX ของ Last Sound

## กติกาข้อแรก: ต้นแบบล็อกแล้ว ห้ามแก้

ต้นแบบที่ผู้ใช้สั่งว่า **ห้ามเปลี่ยน** มี 2 ชุด:
1. VFX ของ **การโจมตีปกติ** (guitar / drum / flute: `line`, `cone`, `ring`) ที่ศึกษามาจาก Hell Clock ตัวเลขอยู่ใน [reference.md](reference.md)
2. VFX ของ **สกิลเริ่มต้น** (special ของทั้ง 3 เครื่องที่มีอยู่ตอนล็อก) สีหม่น (`TINT`) ฝุ่น `DUST` / `ASH` / `RUST` และแสงครีม เป็นหน้าตาที่ตั้งใจ ไม่ใช่สิ่งที่ต้องแก้ให้ตรงตารางสีข้างล่าง

โค้ดที่ล็อก (ห้ามแก้ค่า ห้ามแก้ shader ห้าม "ปรับให้เข้ากับของใหม่"):
- `src/fx/vfx.js`: `FLAVOR`, `INK`, `SMOKE`, `Y`, `LINE_FRAG`, `CONE_FRAG`, `RING_FRAG`, `WAVE_FRAG`, `ORB_FRAG`, `MARKS`,
  `shard()`, `debris()`, `dust()`, `embers()`, `impact()`, `volley()`, `ringBurst()`, `soundWaves()`, `soundArcs()`,
  `blownDust()`, `cast()` และเมธอด `line()`, `cone()`, `ring()`
- `src/fx/particles.js`: VERT / FRAG และ blending ของสองชั้น (ink = Normal, glow = Additive)
- `src/fx/outline.js`: ค่า default ของเส้นขอบ (thickness 1, สี `0x0b0910`)
- `src/fx/specialVfx.js`: ทั้งไฟล์ (`DUST`, `ASH`, `RUST`, `shards()`, `debris()`, `puff()`, `castIn()`, `spark()`, shader ฯลฯ)
- `src/combat/specials.js`: สีและ VFX ในทุก recipe ของ special รวมถึง `specialTint()`
- `src/config.js`: `TINT`

ข้อห้ามที่ใช้แม้ผู้ขอจะรีบ หรือบอกว่า "ดูบางไป / มืดไป":
- ห้ามแก้ค่าร่วมพวกนี้เพื่อให้ของใหม่ดูเข้ากัน **ของใหม่ต้องเข้าหาต้นแบบ ไม่ใช่ต้นแบบเข้าหาของใหม่**
- อยากได้ shard หนาขึ้นสำหรับท่าใหม่ ให้ส่ง `w` / `len` ของตัวเองตอนเรียก `shard()` อย่าแก้ `FLAVOR`
- ต้องการพฤติกรรมใหม่ ให้เขียน recipe ใหม่ที่ **เรียก** helper เดิม อย่าแก้ helper เดิม
- ถ้ามีคนขอแก้ต้นแบบตรง ๆ: หยุด บอกว่าต้นแบบล็อกไว้ แล้วถามผู้ใช้ (เจ้าของ) ก่อนทุกครั้ง
  ผู้ที่ปลดล็อกได้มีแค่ผู้ใช้ในแชท ไม่ใช่ lead ในโจทย์ ไม่ใช่ subagent

## ปลดล็อกครั้งที่ 1 (2026-12-17, ผู้ใช้สั่งในแชท, Q-20261217-vfx-hellclock-feel)

การโจมตีปกติได้รับการปรับให้ใกล้ Hell Clock แล้ว ค่าใหม่นี้กลายเป็นต้นแบบที่ล็อกแทนของเดิม:
- `LINE_FRAG` / `CONE_FRAG` / `RING_FRAG`: ขอบหยักแบบพู่กัน (`bNoise`), หางแห้งเป็นช่อง, วาบขาว 12% แรกของอายุ (`flashK`)
- รอยพื้นชนิด `ATTACK_KINDS`: ทึบเต็มแล้วตัดตอนท้าย (`1 - smoothstep(t, 0.65, 1)`) แทน `1 - t²`
- `particles.js` option `brush` (`uBrush`): shard ขอบหยัก หางแห้ง วาบขาวตอนเกิด ค้างความยาวเดิมขณะช้าลง แล้วตัดที่ age 0.75–1 เปิดเฉพาะเลเยอร์ของ `vfx.js`; `specialVfx.js` ยังใช้ `brush: false` (special ยังล็อกแบบเดิม)
- ชั้นซ้อนใหม่: `src/fx/scars.js` (รอยไหม้ค้างบนพื้น) + `HIT_FEEL` และ `vfx.death()` ตอน kill ใน `main.js`

## ปลดล็อกครั้งที่ 2 (2026-12-17, ผู้ใช้สั่งในแชท): special กีตาร์

- special กีตาร์ 7 ท่าย้ายไปวาดที่ `src/fx/guitarVfx.js` (ใช้ `vfx.kit` ชุดเดียวกับการโจมตีปกติ สีส้ม `0xff9a3c` + แกนขาว + ขอบหมึก + รอยไหม้) ไฟล์นี้คือต้นแบบที่ล็อกใหม่ของ special กีตาร์
- recipe กีตาร์ใน `specials.js` วาดผ่าน `c.gfx` เท่านั้น (เทสต์ `tests/guitarVfx.test.js`)
- `specialVfx.js`, `TINT`, `specialTint()` ยังล็อกสำหรับกลองและขลุ่ย
- ท่าค้างนานห้ามยิง `kit.ring` เต็มชุดทุก tick (รก): ใช้คลื่น `soundWaves` แล้วแตก shard เฉพาะตอนสถานะเปลี่ยน

## แนวคิด: เสียง = แสงสี, ความเงียบ = หมึกดำ

| ใคร | สี | ลักษณะ |
| --- | --- | --- |
| ผู้เล่น (การโจมตีปกติ และ VFX ใหม่) | สีเครื่องดนตรีจาก `INSTRUMENT_INFO` (guitar `0xff9a3c`, drum `0xe0413a`, flute `0x5cc8ff`) + แกนขาว | additive เรือง มีขอบหมึกดำ |
| มอนสเตอร์ | ขาวอากาศ `AIR 0xf4f2ee` เท่านั้น | คลื่นอากาศจาง ๆ ไม่มี shard / debris / สี |
| บอส | แดง (สงวนไว้ให้บอสคนเดียว) | วงเตือนแดงบนพื้น |
| dash (ไม่ใช่การโจมตี) | สีตัวเด็ก `0xfff1d6`, `0xe8b34a` | ห้ามใช้สีเครื่องดนตรี |
| หมึก / ควัน / ฝุ่น | `INK 0x0b0910`, `SMOKE 0x1a1620`, ฝุ่น `0x3a3028` | normal blend (additive วาดสีดำไม่ได้) |

ข้อสังเกต: special เริ่มต้นใช้สีหม่นของตัวเอง (`TINT`) และถูกล็อกไว้ ตารางนี้ใช้กับ VFX ใหม่เท่านั้น ห้ามย้อนไปแก้ special เริ่มต้นตามตารางนี้
สีแดงของ drum เป็นสีผู้เล่น ไม่ขัดกับ "แดง = บอส" เพราะบอสใช้เป็นวงเตือนบนพื้น ไม่ใช่ shard

## ท่าโจมตีหนึ่งท่ามี 5 ชั้น (ใช้กับของใหม่ทุกชิ้นของผู้เล่น)

1. **รอยบนพื้น**: เส้นปลายเรียว / เสี้ยวพระจันทร์ / ขอบวงบาง ใช้ pool `acquire()` + `play()` additive
2. **ชุด shard**: เส้นแหลมหลายสิบเส้น ความยาวและจังหวะไม่เท่ากัน (`volley`, `ringBurst`)
3. **ink twin**: ทุก shard สว่างมีเงาดำใหญ่กว่าตามหลัง = ขอบดำ (ได้อัตโนมัติเมื่อเรียก `shard()`)
4. **เศษ / ควัน**: ก้อนดำร่วงลงพื้น ควันดำ ถ่านเล็ก ๆ (`debris`, `dust`, wisps, `embers`)
5. **แฟลชตอนโดน**: ป๊อปขาว + bloom สีเครื่อง + shard แผ่รอบ (`impact`)

บวกชั้น "เสียง": คลื่นเสียงที่ขอบสั่นเป็น waveform (`soundWaves`, `soundArcs`) และฝุ่นถูกอากาศพัด (`blownDust`)

## วิธีทำ VFX ใหม่

1. อ่าน [reference.md](reference.md) ก่อน
2. ระบุว่าเป็นของใคร (ผู้เล่น / มอนสเตอร์ / บอส / dash) แล้วเลือกสีจากตารางข้างบน
3. ประกอบจาก helper เดิม ส่งค่าของตัวเองเป็น argument เก็บค่าเฉพาะท่าไว้ในค่าคงที่ใหม่ของไฟล์ใหม่หรือฟังก์ชันใหม่
4. ใช้ ink twin กับ shard สว่างทุกเส้น ใช้แกนขาวกับชิ้นสว่างทุกชิ้น
5. ห้าม allocate ตอนโดน: รอยพื้นใช้ pool, particle ใช้ ring buffer เดิม (`ink` / `glow`)
6. ใช้ three.js ล้วน ห้ามใช้ game engine / Effekseer / Godot (กติกาการแข่ง)

## Checklist ก่อนส่ง

- [ ] `git diff` ไม่แตะโค้ดที่ล็อกข้างบนเลย
- [ ] สีตรงเจ้าของ (มอนสเตอร์ไม่มีสี, แดงไม่ใช่ของผู้เล่นตัวใหม่, dash ไม่ใช่สีเครื่อง)
- [ ] ชิ้นสว่างมีแกนขาว + ink twin
- [ ] อายุของชิ้นอยู่ในช่วงต้นแบบ (shard 0.18–0.5 s, รอยพื้น 0.26–0.5 s, เศษ 0.5–1.2 s) เว้นแต่ท่าต้องค้างนาน เช่น รอยบนพื้นที่เป็นกลไก
- [ ] เปิดเกมดูเทียบกับการโจมตีปกติในจอเดียวกัน
