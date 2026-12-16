# ล็อกต้นแบบ: VFX การโจมตีปกติ (ห้ามเปลี่ยน)

ที่มา: หลักการที่ศึกษาจาก Hell Clock (`docs/vfx-plan.md`) ใช้แค่หลักการ ไม่ได้ก็อปเอฟเฟกต์
โค้ดต้นแบบอยู่ใน git commit `45238fb` (`src/fx/vfx.js`, `particles.js`, `outline.js`)
ค่าที่จดด้านล่างตรวจกับ `src/fx/vfx.js` ณ 2026-12-17 แล้วตรงกัน ถ้าโค้ดกับไฟล์นี้ไม่ตรงกัน ให้ถือ commit `45238fb` เป็นหลัก แล้วแจ้งผู้ใช้

## ค่าคงที่

| ชื่อ | ค่า |
| --- | --- |
| `Y` (ความสูงรอยพื้น) | 0.06 |
| `INK` | `0x0b0910` |
| `SMOKE` | `0x1a1620` |
| ฝุ่น | `0x3a3028` |
| ฝุ่นซีดใน `blownDust` | `0xd8cfc0` |
| `AIR` (มอนสเตอร์) | `0xf4f2ee` |

## FLAVOR (นิสัยของแต่ละเครื่อง)

| เครื่อง | w | len | stretch | life | drag | debris | dust | wisp |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| guitar (สายตึงบาง) | 0.12 | 0.28 | 0.03 | 0.42 | 7 | 5 | 1 | 0.3 |
| drum (สั้นหนัก เศษเยอะ) | 0.17 | 0.3 | 0.028 | 0.34 | 9 | 12 | 6 | 0.2 |
| flute (ยาวบางมาก ลม) | 0.075 | 0.45 | 0.045 | 0.5 | 4.5 | 1 | 0 | 0.7 |

## ink twin (`shard()`)

เงาดำเทียบกับ shard สว่าง: life ×1.08, w ×1.75, len ×1.3, stretch ×1.2, สี `INK`, alpha 0.75, ช้ากว่า 0.014 s
ชั้น ink วาดก่อน (renderOrder 5, Normal blend) ส่วน glow วาดทับ (renderOrder 6, Additive) ทั้งสองชั้นมีที่ 3500 ชิ้น

## Recipe

- **`line`**: รอยเส้น scale (width×1.4, range) อยู่ได้ 0.26 s opacity 0.55, จำนวน shard = 6 + range×1.4 + width×6 กระจาย 0.12 rad,
  `soundArcs` ×2 (ระยะ min(range,8)×0.7), `blownDust` 8 ชิ้น
- **`cone`**: รอยเสี้ยวพระจันทร์อยู่ได้ 0.28 s opacity 0.5, shard = 8 + angle/5 + range×1.5, `soundArcs` ×3, `blownDust` 14 ชิ้น
- **`ring`**: ขอบวง uThick = clamp(0.22/r, 0.03, 0.16) อยู่ได้ 0.34 s opacity 0.7, `ringBurst` shard = 14 + r×9 ระยะห่างไม่เท่ากัน,
  `soundWaves` ×2 รัศมี r×1.15, `blownDust` 10 + r×5 ชิ้น
- **`volley`**: ความสูงสุ่ม 0.45–1.05, ระยะ ×0.65–1.08, ความเร็ว = ระยะ×drag, ค่าของแต่ละเส้นสุ่ม ×0.7–1.3, delay 0–0.07 s,
  ควันดำ (wisps) = count×wisp, `embers` ×3
- **`impact`**: ป๊อปขาว w 1.1 อยู่ได้ 0.09 s, bloom สีเครื่อง w 1.7 อยู่ได้ 0.2 s, ควัน w 1.6 alpha 0.35, shard 7 เส้น ความเร็ว 7–13
  (w = f.w×0.8, len 0.15), debris = debris×0.6+1, `embers` ×3
- **`debris`**: ก้อน CHUNK พุ่งขึ้น 3–7.5 แรงโน้มถ่วง 22 อยู่ได้ 0.7–1.2 s alpha 0.95
- **`cast`** (ปล่อยคอมโบ): แฟลชขาว w 2.2, bloom w 3.2, `soundWaves` ×3 รัศมี 3.6 (ถ้าเป็น band ใช้ 1 วงต่อสีเครื่อง), `blownDust` 36 ชิ้น swirl 1.4

## Shader

- **LINE**: ปลายแหลมสองข้าง `w = pow(sin(pi*pow(v,0.7)),0.8)`, แกนขาว 70%, หัววิ่งออก (progress×4) แล้วหางกินตาม
- **CONE**: หน้าวงวิ่งออก ความหนา 0.12 ตรงกลาง → 0.02 ด้านข้าง, มีเส้นจาง ๆ ด้านหลัง, แกนขาว 80%
- **RING**: ขอบบางขยายออก มี wash 0.15 ด้านใน, แกนขาว 80%
- **WAVE**: ขอบสั่นแบบ waveform สองความถี่ (0.7 / 0.3, ×2.37), มี echo ด้านหลัง 0.4, แกนขาว 75%
- **ORB**: ตัวสีเข้ม ×0.45 + ขอบ fresnel ×1.4 + จุดขาวตรงกลาง pow 10
- **particles**: shard ผอมลงตามอายุ `1 - age*0.7`, แกนขาว `1 - smoothstep(0, 0.5, d)` ×0.9, จางหายช่วง age 0.55–1

## Outline

เส้นขอบ screen-space: thickness 1 CSS px, สี `0x0b0910`, VFX วาดหลัง pass (ไม่มีเส้นขอบแต่ยังโดนกำแพงบัง)

## สกิลเริ่มต้น (special) — ล็อกเช่นกัน

VFX ของ special ทั้ง 3 เครื่องตามโค้ดก่อน commit `3a3cc1d` (คือ `3a3cc1d^1`) ถือเป็นต้นแบบ ห้ามแก้ ไฟล์ที่ล็อก: `src/fx/specialVfx.js`, `src/combat/specials.js` และ `TINT` ใน `src/config.js`
- สี special: `TINT` guitar `0xd9a35b`, drum `0xc0645a`, flute `0x8fb4c4` (หม่นตั้งใจ ไม่ใช่สีเครื่องดนตรีของการโจมตีปกติ)
- ฝุ่นและแสง: `DUST 0x8a8478`, `ASH 0x6d6a66`, `RUST 0xa8432f`
- เศษ (`debris()`) ใช้สี `0x38322c` ตั้งใจไว้
- `hotColor()` ใน specialVfx.js เป็น helper ที่เพิ่มทีหลังให้ vfx.js ใช้ special เองไม่ได้เรียก

## ประวัติ
- 2026-12-17: commit `3a3cc1d vfx` (merge เข้า main ใน `24f8805`) เคยแก้ทั้งการโจมตีปกติและ special ผู้ใช้สั่งย้อนกลับเป็นแบบก่อน commit นั้น ตัวเลขในไฟล์นี้คือค่าหลังย้อน
