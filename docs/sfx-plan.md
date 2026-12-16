# Last Sound – SFX Plan

Dec 16, 2026 · วางแผนด้วยสกิล `sfx-skill:sound-effects` (0.5.0) + `music-skill:music-production` (0.16.0) · ขยายจากส่วน "เสียง" ใน [design-doc.md](design-doc.md)

## 1. หลักการเสียงของเกม

เกมนี้ขายด้วย **ความเงียบ** เสียงทุกเสียงจึงต้องมีเหตุผล:

1. **ผู้เล่นคือแหล่งเสียงเดียวของโลก** เสียงดนตรี (บีท, คอมโบ) ดังที่สุดและมีหางก้องยาว ทุกอย่างอื่นเบากว่าและสั้นกว่า
2. **ปีศาจมีเสียง ทำจากเสียงที่มันขโมยไป** (เปลี่ยน 16 ธ.ค. ตามที่ทีมขอ) ปีศาจร้องเมื่อโดนตี ร้องเรียกเป็นระยะ ร้องตอนเกิดและตอนตาย เสียงเป็นคอเสียงบิดเบี้ยว เสียงเปียก และบางครั้งมีโน้ตที่ถูกกลืนสั่นอยู่ข้างใน เสียงตอนตีโดนยังมีประกายและโน้ตหลุดเหมือนเดิม (ดู 4.8)
3. **ความเงียบเป็นเอฟเฟกต์** Muffler ไม่มีเสียงของตัวเอง แต่ "กลืน" เสียงของเรา: เข้าวงแล้ว mix ทั้งหมดโดน low-pass + ลดดัง (runtime) ท่าเตือนของปีศาจใช้การ **ดูดเสียงหาย** (duck ทั้ง mix สั้น ๆ) แทนเสียงร้อง
4. **ทุกเสียงที่มีโทนอยู่ใน C major** (ตรงกับ I–V–vi–IV) เสียงเก็บ Song, เลเวลอัป, UI จึงไม่มีทางชนกับคอร์ดที่ผู้เล่นกด
5. **โลกที่เงียบได้เสียงคืนทีละชั้น** นก → ลม → เมือง เป็น loop ที่เปิดเฉพาะในบอสและฉากจบ ด่านปกติไม่มี ambience เลย ยกเว้นเสียงฮัมของทางออก

## 2. แบ่งงาน: เรนเดอร์ล่วงหน้า vs สังเคราะห์สด

ทุกเสียงยัง "สังเคราะห์ด้วยโค้ด" ตาม design doc และ rule doc: sfx-skill สร้างเสียงจากค่าพารามิเตอร์ใน `sfx/project.json` (oscillator, FM, noise, modal, filter, envelope) ไม่มีไฟล์จากคลังเสียง ไม่มีโมเดล AI

| ชั้น | ทำด้วย | ทำไม |
| --- | --- | --- |
| **A. One-shot ที่เรนเดอร์** (WAV → OGG ใน `public/sfx/`) | sfx-skill `render` + `export --target web` | ออกแบบเป็นชั้นได้ละเอียด มี variant กันซ้ำ วัดค่า loudness/true-peak ได้ ฟังบน audition page ได้ |
| **B. เสียงเครื่องดนตรี 12 เสียง** (3 เครื่อง × 4 คอร์ด) + คอร์ดคอมโบ | เรนเดอร์ **แบบ dry** ด้วย sfx-skill (layers เขียนเอง) | คอร์ดตายตัว 4 ตัว เรนเดอร์ได้ ฟังเทียบทั้งชุดได้ reverb ใส่ทีหลังแบบ runtime |
| **C. Runtime Web Audio** | `src/audio/` | reverb เมืองร้างต่อโซน, วงเงียบ Muffler (low-pass), duck ตอนปีศาจเตือน, pitch ของ Song pickup ที่ไล่ขึ้น, เพลง 3 ชั้นที่ประกอบจาก sample ของชั้น B, panning ตามตำแหน่งบนจอ |

ข้อดีของการ dry + reverb สด: ด่านถนน / รถไฟใต้ดิน / ลาน / โรงละคร ก้องต่างกันได้จากไฟล์ชุดเดียว และตอนอยู่ในวง Muffler หางก้องหดได้จริง

## 3. Palette (เขียนลง `sfx/project.json` ก่อนออกแบบเสียง)

- **`style.space`:** ไม่ใส่ห้องให้เสียงเกมเพลย์ (`"style": false` ทั้งชุด A/B) เพราะ reverb มาจาก runtime ยกเว้น ambience ของฉากจบที่มี space ของตัวเอง
- **`style.tilt_db`: -1.5** โลกเทาซีด เสียงโดยรวมอุ่นและมืดเล็กน้อย ให้ความสว่างเป็นของเสียงดนตรีและรางวัล
- **คีย์:** C major. โน้ตที่ใช้ได้กับ SFX ที่มีโทน: C D E G A (pentatonic) ไม่ชนกับคอร์ดใดเลย
- **วัสดุ:** ไม้ (กีตาร์, ขลุ่ย), หนังกลอง + สแนร์, แก้ว/กระดิ่ง (โน้ต Song, รอยแตกแสง), ผ้าสักหลาด (Muffler: เสียงทึบที่ถูกตัดความสูง), กำมะหยี่ (บอส: ความมืด, sub ต่ำ), คอนกรีต/ขี้เถ้า (โลก, พุ่งหลบ)
- **Mono/stereo:** เสียงในโลกเป็น mono (pan ตามตำแหน่งบนจอด้วย StereoPannerNode), UI / เพลง / ambience เป็น stereo
- **ลำโพงเล็ก:** เกมเล่นบนคอม แต่ลำโพงโน้ตบุ๊กเล็ก: เช็ก `small_speaker_db` ของเสียงที่หนักด้านต่ำ (กลอง, บอส) ให้มี harmonic ด้วย `saturation`

### ลำดับความดัง (one-shot set ปรับ loudness เท่ากันแล้วใช้ `trim_db` วางชั้น)

| ชั้น | trim_db | เสียง |
| --- | --- | --- |
| Hero | 0 | คอมโบ, ท่าไม้ตาย, หัวใจบอสแตก, ท้องบอสแตก |
| สูง | -3 | บีทเครื่องดนตรี, โดนตี (player hurt), เลเวลอัป |
| กลาง | -6 | โล่กัน, สลับเครื่อง, ผ่านด่าน, เตือน 30 วิ |
| ต่ำ | -10 ถึง -14 | ตีโดน, ปีศาจแตก, เก็บ Song, พุ่งหลบ, UI |
| พื้น | -18 ถึง -24 | loop ฮัมทางออก, ambience ฉากจบ |

## 4. รายการเสียง

ความถี่: ★★★ ได้ยินหลายครั้งต่อวินาที · ★★ ทุกไม่กี่วินาที · ★ นาน ๆ ครั้ง. Event คือชื่อใน `events.emit` ที่มีแล้ว ช่องที่เขียน **(ใหม่)** ต้องเพิ่ม emit

### 4.1 เครื่องดนตรี (ชั้น B, dry, mono, หัวใจของเกม)

| id | event | ความถี่ | ออกแบบ (transient / body / low / tail) | variant |
| --- | --- | --- | --- | --- |
| `gtr_C` `gtr_G` `gtr_Am` `gtr_F` | `beat` (guitar) | ★★★ | ดีดสาย: noise click 3 ms ผ่าน high-pass · body = 6 สายแบบ pluck (osc saw + low-pass ไล่ลง ทำนอง Karplus-Strong) เรียง strum ห่างกัน 12 ms · โหนกไม้กล่อง (modal wood, base 110 Hz) เบา ๆ · ยาว ~1.2 s | 4 (strum เร็ว/ช้า, pitch ±6 cents) |
| `drm_C` `drm_G` `drm_Am` `drm_F` | `beat` (drum) | ★★★ | ไม้ตีขอบ 2 ms · ทอม membrane ตั้งเสียง C3/G2/A2/F2 + pitch ตก 1 semitone · สแนร์ = noise band-pass 3–6 kHz 120 ms · sine thump ใต้ · saturation เพื่อลำโพงเล็ก | 4 |
| `flt_C` `flt_G` `flt_Am` `flt_F` | `beat` (flute) | ★★★ | ลมหายใจ noise high-pass ก่อนโน้ต 30 ms · body = sine+triangle เมโลดี้ 2–3 โน้ตในคอร์ด (เช่น C: E5–G5) vibrato 5 Hz เริ่มช้า · ลมค้างท้ายเบา ๆ | 3 |
| `gtr_combo` `drm_combo` `flt_combo` | `cast` (ทุกคอมโบ) | ★★ | ชั้นเสริมทับบีทที่ 3: คอร์ดเดิม "เต็มกว่าปกติ" = ดีด/ตี 2 ครั้งเป็นแฟลม + ชั้น octave บน + sub swell | 2 |
| `combo_wave` `combo_shield` `combo_echo` `combo_finale` | `cast` (ตาม `id`) | ★★ | ชั้นเอฟเฟกต์ไม่มีเครื่อง ใช้ร่วม 3 เครื่อง: wave = whoosh กวาด 300→2 kHz · shield = กระดิ่งอุ่น major 3 โน้ตขึ้น (ทำนอง `magic.heal`, base C5) · echo = โน้ตเดียว + delay 3 ครั้งไล่ลง (C→A→F) · finale = cadence F→G→C แบบ brass-ish FM + sub boom + ประกายยาว 1.5 s | 2 |
| `band_bonus` | `cast` ที่ `band` = true | ★ | ประกาย 3 ชั้น (3 สีเครื่อง) กวาดขึ้นทับคอมโบ | 1 |
| `whiff` | `attack` ที่ไม่โดนอะไร | ★★ | ใช้ไฟล์บีทเดิม เล่นเบาลง 6 dB + low-pass 2 kHz แบบ runtime ไม่ต้องเรนเดอร์ | — |

> สลับเครื่องกลางคอมโบ: บีทที่ 3 เล่นเสียงของเครื่องที่ถืออยู่ตามกติกา design doc

### 4.2 การต่อสู้ (ชั้น A)

| id | event | ความถี่ | ออกแบบ | variant |
| --- | --- | --- | --- | --- |
| `hit_spark` | `hit` | ★★★ | ไม่ใช่เสียงเนื้อ: tick แก้วสั้น (`impact.glass_tink` base 2.4 kHz, hardness 0.6) + ฟู่ noise 40 ms ทึบ · สั้นมาก < 120 ms · จำกัดเล่นพร้อมกัน 4 เสียง | 6 |
| `hit_spark_heavy` | `hit` damage ≥ 2 | ★★ | tink ต่ำลง + thump `impact.punch` base 80 Hz เบา | 4 |
| `stun_ring` | `hit` ที่มี stun **(ส่ง flag)** | ★★ | กระดิ่งเล็ก 2 โน้ตสั่น (E6) tremolo ช้า | 3 |
| `enemy_burst` | `kill` (Stalker) | ★★★ | "เสียงที่ถูกปล่อย": swell ย้อนกลับ 80 ms → pop แก้ว + โน้ต C/E/G สุ่ม 1 ตัวลอยขึ้นสั้น | 6 |
| `enemy_burst_big` | `kill` (Muffler) | ★ | ผ้าฉีก = noise band-pass ทึบ 600 Hz · แล้วเสียงที่ถูกขังทะลักออก: arpeggio 5 โน้ตขึ้น (`magic.cast` base C4) | 3 |
| `shield_block` | `shieldBlock` | ★★ | กระดิ่งโลหะอุ่น (`impact.metal_clang` base 523, ring 0.4) + whump ต่ำ | 3 |
| `shield_break` | **(ใหม่)** `shieldEnd` | ★ | กระดิ่งเดิมกลับทิศ ลงคู่ 4 | 1 |
| `player_hurt` | `playerHit` | ★★ | **ความเงียบกัดเข้ามา:** duck ทั้ง mix -12 dB 250 ms (runtime) + thump หนักกลาง ๆ + เสียงสายขาด (pluck สั้นที่ pitch bend ลง) · ไม่ใส่ tremolo หยาบ (ไม่ใช่ศัตรูส่งเสียง) | 3 |
| `heart_last` | **(ใหม่)** hp เหลือ 1 | ★ | เต้นหัวใจต่ำ 2 ครั้ง loop เบา ๆ จนกว่าจะเติม | loop |
| `dash` | **(ใหม่)** `dash` | ★★ | `impact.swing` peak 700 Hz length 0.22 + ฝุ่นขี้เถ้า noise เบา | 4 |
| `dash_ready` | **(ใหม่)** cooldown หมด | ★★ | tick ไม้เบามาก (`impact.wood_knock` base 600, -18 dB) ปิดได้ถ้ารก | 2 |
| `fizzle` | `fizzle` | ★★ | ไม่เล่นเสียงแยก (บีทที่ 3 เป็นการโจมตีปกติอยู่แล้ว) + UI tick ต่ำ `ui_deny` เบา | — |
| `switch_gtr` `switch_drm` `switch_flt` | `switch` | ★★ | ลายเซ็นเครื่อง 150 ms: สายเปิด 1 เส้น / ไม้กระทบกัน 2 ที / ลมเป่า 1 โน้ต | 2 |

### 4.3 ศัตรู: สัญญาณเตือน (เสียงร้องของแต่ละตัวอยู่ใน 4.8)

| id | event | ออกแบบ |
| --- | --- | --- |
| `telegraph_stalker` | **(ใหม่)** `enemyWindup` (อ้าปาก 0.5 วิ) | **ดูดเสียง:** reverse noise swell เบามาก 0.45 s ไปจบที่ "ความว่าง" (cut) + runtime duck 3 dB · เล่นเฉพาะตัวที่อยู่ในจอใกล้สุด 2 ตัว ไม่งั้นรก |
| `telegraph_muffler` | **(ใหม่)** `enemyWindup` Muffler (ยกแขน 1 วิ) | ลมหายใจเข้ายาวต่ำ (noise low-pass ไล่ขึ้น 200→900 Hz) แล้วตัด |
| `muffler_slam` | **(ใหม่)** `enemySlam` | thud ทึบ `impact.thud` base 55 Hz hardness 0.15 (เสียงผ้า ไม่มีโลหะ ไม่มีหาง) |
| วงเงียบ | runtime | ผู้เล่นอยู่ในวง: bus ดนตรี low-pass 900 Hz, -6 dB, reverb send -12 dB · การโจมตีที่เข้าวงเล่นผ่าน filter เดียวกัน (ตรงกับ "เบาลงครึ่งหนึ่ง") · ขลุ่ยทะลุวง = เสียงไม่โดน filter (ผู้เล่นได้ยินว่าทะลุ) |

### 4.4 ความก้าวหน้า

| id | event | ความถี่ | ออกแบบ | variant |
| --- | --- | --- | --- | --- |
| `song_pickup` | **(ใหม่)** `songPickup` | ★★★ | `magic.pickup_chime` base 784 (G5) gap 0.06 ขนาดเล็ก · runtime ไล่ขั้นโน้ตขึ้นตาม pentatonic ทุกครั้งที่เก็บติดกันภายใน 0.6 s (C D E G A C') รีเซ็ตเมื่อหยุด | 6 ขั้นโน้ต (เรนเดอร์แยก แทน playbackRate เพื่อให้ timbre คงที่) |
| `song_magnet` | โน้ตเริ่มลอยเข้าตัว | ★★ | ไม่ใส่ (เก็บความเงียบไว้) | — |
| `levelup` | **(ใหม่)** `levelUp` | ★ | `magic.cast` base 262 (C4) length 1.0 + arpeggio C–E–G–C · เกมหยุด จึงยาวได้ | 1 |
| `card_hover` `card_pick` | **(ใหม่)** | ★ | hover = tick ไม้ · pick = โน้ต C–G ขึ้น (ทิศขึ้น = ยืนยัน) | 2 / 1 |
| `combo_unlock` | **(ใหม่)** เลือกการ์ดคอมโบใหม่ | ★ | ทำนอง 3 โน้ตของคอมโบนั้นเล่นด้วยเครื่องที่ถืออยู่ (ไฟล์ชั้น B ต่อกันแบบ runtime) | — |

### 4.5 ด่าน ทางออก เวลา

| id | event | ออกแบบ |
| --- | --- | --- |
| `exit_hum` | loop, positional | **เสียงของโลกที่ยังเหลือ:** drone C2+G2 sine อ่อน ๆ + ลมเบา + beating ช้า 0.2 Hz · loop 8 s mono · runtime gain ตามระยะ (ได้ยินจาก ~45 ม., ดังสุดที่ 0 ม.) + pan ตามทิศ · `trim_db` -20 |
| `exit_reveal` | **(ใหม่)** เข้าใกล้ 25 ม. | swell กระดิ่งไกล ๆ 1 ครั้ง |
| `timer_warn` | **(ใหม่)** เหลือ 30 วิ | ระฆังต่ำ 1 ครั้ง (`impact.metal_clang` base 130, ring 1.2) + runtime: tick ต่ำเบาทุก 5 วิ · หมอกดำ = low-pass ทั้ง mix ค่อย ๆ ลงถึง 3 kHz |
| `stage_clear` | **(ใหม่)** เดินเข้าทางออก | คอร์ด C เต็มด้วยเครื่องที่มี |
| `instrument_get` | **(ใหม่)** ได้กลอง/ขลุ่ย | เครื่องใหม่เล่นคอร์ด C → G → C ช้า ๆ (ชั้น B ต่อกัน) |
| `stage_fail` | **(ใหม่)** หมดเวลา / หัวใจหมด | ทุกเสียงถูกดูดหาย: reverse swell 0.6 s → เงียบสนิท 1 วิ → `ui_deny` ต่ำ (ทิศลง) |
| `door_practice` | ประตูห้องซ้อมเปิด | `impact.wood_knock` base 140 + เสียงบานพับ (osc ไล่ pitch ช้า สั้น) |

### 4.6 บอส

| id | event | ออกแบบ |
| --- | --- | --- |
| `boss_reveal` | **(ใหม่)** | ไม่มีเสียงบอส: ความเงียบลึกลง = sub 35 Hz swell ที่แทบไม่ได้ยิน + reverb send ของทั้ง mix ตัดลงครึ่ง (โรงละครที่เคยดังที่สุดตอนนี้ไม่ก้อง) |
| `boss_arm_warn` | **(ใหม่)** เงาแขนบนพื้น 1 วิ | `telegraph_muffler` แบบใหญ่กว่า pitch ต่ำลง 1 octave |
| `boss_arm_slam` | **(ใหม่)** | thud ใหญ่ base 40 Hz + saturation (ให้ลำโพงเล็กได้ยิน) + เศษหินร่วงเบา |
| `boss_heart_hit` | `hit` ที่หัวใจ | กระจกร้าว: `impact.glass_tink` 3 ครั้งถี่ + โน้ตของหัวใจดวงนั้น (นก = E6, ลม = A4, เมือง = C3) |
| `boss_heart_break` | **(ใหม่)** | Hero: กระจกแตก (noise bursts + modal glass หลายโหมด) → เสียงของโลกชั้นนั้นทะลักออก (นก / ลม / เมือง เฟดเข้า 4 วิ) |
| `boss_inhale` | **(ใหม่)** เฟส 2 ลมดูด | noise low-pass ไล่ขึ้นยาว 1.5 s + runtime pan เข้ากลาง |
| `boss_steal` | **(ใหม่)** กลืนเครื่อง | เสียงเครื่องที่ถูกขโมย (บีท C) ผ่าน low-pass ไล่ปิดจนเงียบใน 0.8 s (runtime จากไฟล์ชั้น B) |
| `phase3_enter` | **(ใหม่)** ถูกกลืน | ตัดทุกอย่างเงียบ 1.5 วิ เหลือแค่ลมหายใจเด็กเบา ๆ (noise สั้น 2 ครั้ง) |
| `phase3_crack` | **(ใหม่)** กดคอร์ดถูก | บีทของคอร์ดนั้น (ชั้น B) + crack แสง `impact.glass_tink` base 3 kHz + ชั้นเพิ่มทุกครั้ง (8 ขั้น: เพิ่ม octave/ประกาย) |
| `phase3_wrong` | **(ใหม่)** กดผิด | คอร์ดผิดผ่าน low-pass + ความมืดบีบ = duck -6 dB ชั่วครู่ ไม่ลงโทษหนัก |
| `belly_burst` | **(ใหม่)** F→G→C สุดท้าย | Hero ยาวสุดในเกม: cadence ทั้ง 3 เครื่อง + กระจกแตกใหญ่ + white-out = high shelf สว่างขึ้น + reverb ยาว 4 s |

### 4.7 เสียงของโลก (ambience loops, stereo, ฉากบอสและจบเท่านั้น)

| id | ใช้ตอน | ออกแบบ |
| --- | --- | --- |
| `world_birds` | หัวใจดวง 1 แตก → จบ | สังเคราะห์: chirp oscillator FM สั้น ๆ สุ่มเวลา หลายตัว pan กว้าง · loop 16 s (ยาวพอไม่ให้ได้ยินจังหวะซ้ำ) |
| `world_wind` | หัวใจดวง 2 → จบ | `ambience.breeze` band 250 gust 0.12 · loop 16 s |
| `world_city` | ฉากจบ | drone ต่ำ + noise กรองเหมือนจราจรไกล + `ambience.wind_gusty` เบามาก · ทดสอบตาม checklist design doc "ฟังเป็นเมือง ไม่ใช่ noise" |

### 4.8 เสียงมอนสเตอร์ (`src/audio/monsters.js`, ลงเกมแล้ว)

ตอนนี้สังเคราะห์ทั้งหมด: คอเสียงคือ saw/pulse ผ่าน band-pass formant หลายชั้นบนเส้น pitch เดียวกัน ฟองโคลนคือ sine ที่ pitch ไต่ขึ้น ถังโลหะคือ modal steel · รอบถัดไปจะซ้อนเสียงจริง CC0 จาก FSD50K ไว้ใต้ synth (ดู "เสียงจริง" ข้างล่าง)

| ตัว | prefix | hurt (โดนตี) | call (ร้องเรียก) | spawn / die |
| --- | --- | --- | --- | --- |
| Stalker | `stk` | กรีดสั้น 0.22 s pitch ขึ้นแล้วร่วง หยาบด้วย tremolo 38 Hz | เสียงจิ๊กจั๊กเปียกจากปากกลม หายใจเข้า และโน้ต G4 ที่ถูกกลืนสั่นอยู่ข้างใน | หอบขึ้นแล้วกลืน / กรีดที่ขาดกลางคัน |
| Muffler | `muf` | ฮึดต่ำผ่านผ้าสักหลาด 95 Hz | ครางยาว 1.6 s ปากไม่เปิด formant ไหลจาก "อู" ไป "อา" และกลับ | หายใจเข้าลึก / ครางทรุด 1.1 s |
| Sludge | `slg` | โคลนแฉะ + ฟองแตก 3 ลูก | ครืดในคอที่จมโคลน + ฟอง 6 ลูก · `slg_spit` สำหรับท่าถ่ม | คลานจากท่อ / ยุบตัวเปียก |
| Leaker | `lkr` | ถังเหล็กบุบ + ฉี่สารเคมีพุ่ง | ฉี่รั่ว หยด และน้ำในถังกระฉอก | ถังตั้ง / ถังแตกแล้วไหลหมด |
| Woofer | `wfr` | ลำโพงขาด: กรวยกระแทกจนแตก | เสียงเบสบิดเบี้ยวไม่มีคำ เหมือนวิทยุสุดท้ายของเมือง | ลำโพงเปิด / ดับลง |

runtime: `hit` ของตัวที่ยังรอด เล่น hurt (throttle 2 เสียงต่อ 80 ms) · `kill` เล่น die ใต้ `enemy_burst` · `enemySpawn` (ส่งจาก `enemies.js`) เล่น spawn · ตัวที่อยู่ในรัศมี 20 m สุ่มร้อง call ทุก 1.2–2.7 s (ฝูงใหญ่ถี่ขึ้น) แต่ละตัวพัก 3–7 s · ทุกเสียงมีตำแหน่ง (pan + ระยะ)

### 4.9 บรรยากาศกดดัน (tension bed, สังเคราะห์สดใน `audio.js`)

ค่า `intensity` 0..1 คิดจากระยะปีศาจตัวที่ใกล้สุด จำนวนที่อยู่ใน 10 m และหัวใจที่เหลือ ขึ้นเร็ว (1.5/s) ลงช้า (0.25/s) หลังรอดมาได้ความกดดันจึงค้างอยู่สักพัก แต่ละโซนมีเพดานของตัวเอง (`ZONE.tension`: tutorial 0.3, ด่าน 2 = 1)

- **pedal C:** saw C2 สองเส้นห่างกัน 0.4 Hz (เสียงตีกันช้า ๆ) + sine C1 ผ่าน low-pass ที่เปิดกว้างขึ้นตาม intensity · ใช้ C เพื่อให้คอร์ดของผู้เล่นยังเข้ากัน
- **เมืองหายใจ:** noise band-pass 420 Hz พองยุบที่ 0.11 Hz และเร็วขึ้นเมื่อกดดัน
- **tritone:** F#5 (ห่างจาก C ครึ่ง octave) สองเส้นตีกัน 5.6 Hz + flutter 47 Hz ซึ่งเป็นช่วงที่หูฟังเป็นเสียงเตือน (roughness) · ดังเฉพาะตอน intensity > 0.35
- **หัวใจเต้น (`amb_heart`):** เมื่อ intensity > 0.5 หรือเหลือหัวใจ ≤ 2 ดวง เต้น 72–152 bpm
- **เสียงที่ถูกกลืน:** ทุก 18–40 s เสียงเครื่องดนตรีของเด็กเล่นถอยหลัง ช้าครึ่งหนึ่ง และทึบ ลอยมาจากที่ไกล (`stolen_*`) เหมือนได้ยินจากในท้องปีศาจ
- **เพลง background (16 ธ.ค.):** ทีมเลือกไฟล์ `public/sfx/music/arpmedia-dark-tension-569513.mp3` (1:53) วนเบา ๆ ตลอดด่าน ต่อรอบด้วย crossfade 6 s ทับช่วง fade เข้า/ออกของไฟล์ ความดัง `BG_GAIN` 0.32 (ประมาณ -33 LUFS) ดังขึ้นเล็กน้อยตาม intensity และลดลงตอนพัก · เมื่อมีไฟล์นี้ pedal C และเมืองหายใจจะปิด เหลือ tritone หัวใจเต้น และเสียงที่ถูกกลืนซ้อนบน · ไฟล์ปลอดค่าลิขสิทธิ์ ผู้จัดอนุญาตแล้ว (ทีมแจ้ง 16 ธ.ค.)
- อยู่บน `tensionBus` ไม่ผ่านวงเงียบ เข้าวง Muffler แล้วโลกเงียบ แต่ความกดดันยังอยู่

### เสียงจริง (FSD50K, CC0) · ผู้จัดอนุญาตแล้ว (16 ธ.ค.)

ทีมเลือกใช้เสียงจริงจากคลัง FSD50K (CC0 ไม่ต้องให้เครดิต) ผ่าน sfx-skill: ตัดและแต่งเสียงด้วย Python แล้วส่งออกเป็นไฟล์ OGG ลงเกม · **กติกากำหนดว่าไฟล์จากคลังเสียงฟรีภายนอกต้องได้รับอนุญาตจากผู้จัดก่อน** ทำแล้ว (16 ธ.ค.): เสียงมอนสเตอร์ 21 เสียงจาก `sfx/monsters_real.py` → `sfx/render_m1` (ฟังที่ `sfx/render_m1/audition.html`) → ส่งออกเป็น OGG ที่ `public/sfx/monsters/` (1.1 MB) · `manifest.json` เก็บรายชื่อไฟล์ต้นฉบับ FSD50K ทุกไฟล์ที่ใช้ · `audio.js` โหลดไฟล์เหล่านี้แทนเสียงสังเคราะห์ แล้วปรับความดังให้เท่ากับชุดสังเคราะห์

| ตัว | วัตถุดิบจริง (CC0) |
| --- | --- |
| Stalker | หมูร้องแหลม (pitch ขึ้น 5 semitone ให้ตัวเล็ก), แมวขู่, เสียงเคี้ยวเปียก, หมูฟุดฟิด, หายใจหอบ |
| Muffler | หมาขู่ (ลง 10 semitone ผ่าน low-pass ผ้าสักหลาด), สัตว์ป่าคำราม (ช้าลง), ลมหายใจม้า |
| Sludge | โคลน/ของเหลวกระเด็น, ฟองน้ำ (ช้าลง), น้ำสาด |
| Leaker | ถังเหล็กโดนตี, ไอน้ำ/โลหะฉี่, น้ำหยด |
| Woofer | เสียงคำรามต่ำผ่าน saturation หนัก (ลำโพงขาด), เสียงแตกเปรี๊ยะ |

ไม่ใช้เสียงคนเลย · **ถ้าต้องการกลับไปใช้เสียงสังเคราะห์:** ลบโฟลเดอร์ `public/sfx/monsters` เกมจะกลับไปใช้เสียงสังเคราะห์ (4.8) เองโดยไม่ต้องแก้โค้ด · เทียบสองแบบได้ด้วย `?synthmonsters`

ข้อความที่ใช้ขออนุญาต (ผู้จัดอนุญาตทั้ง FSD50K และเพลง background แล้ว, ทีมแจ้ง 16 ธ.ค.):

> ทีม Last Sound ขออนุญาตใช้เสียงจากคลัง FSD50K (Freesound Dataset 50k, Fonseca et al. 2022, เฉพาะไฟล์สัญญาอนุญาต CC0 1.0) เป็นวัตถุดิบเสียงประกอบ เช่น เสียงร้องสัตว์ โคลน และโลหะ เสียงจะถูกตัด แต่ง และซ้อนกับเสียงสังเคราะห์ก่อนใส่ในเกม ทีมจะเก็บรายชื่อไฟล์ต้นฉบับทุกไฟล์ที่ใช้ไว้ใน repo

## 5. เพลง (Music Skill)

Design doc กำหนด: เพลงทั้งหมดใช้เสียง 3 เครื่องในเกม ไม่มีไฟล์เพลง

- **เพลงหน้าเมนู / คลอ / เต็มวง** = sequencer ใน `src/audio/music.js` เล่นไฟล์ชั้น B (คอร์ด 4 ตัว × 3 เครื่อง) ตามโน้ตที่เขียนไว้ ไม่ต้องเรนเดอร์เพลงทั้งเพลง ขนาดไฟล์จึงเล็ก
- **ใช้ music-production ทำอะไร:** เขียนเพลงเป็น `song.json` (tempo 84, C–G–Am–F, 3 parts: guitar / drum / flute) ให้ความยาว ฟอร์ม และ harmony ชัด แล้ว `sfx.py music song.json --track flute --bars 1-2` ดึงโน้ตธีมมาใส่ sting (`levelup`, `stage_clear`, `belly_burst`) ให้ SFX อ้างธีมเดียวกับเพลง
- **ไม่ติดตั้ง Surge XT / instrument banks** (ใช้ 1–12 GB และเวลา setup) เพราะเวลาแข่ง 29.5 ชม. และ instrument banks เป็นไฟล์ sample จากภายนอก ซึ่ง rule doc บอกให้ถามผู้จัดก่อน ทุกอย่างในแผนนี้ทำจาก synthesis ล้วน
- **ไม่ใช้ FSD50K** (คลังเสียงอัดจริง) ด้วยเหตุผลเดียวกัน
- `doctor` ตอนนี้: Python/NumPy/FFmpeg ผ่าน, music-production พบที่ plugin cache แต่ยังไม่มี configuration (ไม่จำเป็นสำหรับแผนนี้), ไม่มี sample library (ไม่ใช้)

## 6. โครงสร้างโค้ด runtime (`src/audio/`)

```
src/audio/
  audio.js      AudioContext (resume ตอนกดปุ่มแรก), buses: master → [music, sfx, ui, world]
                reverb send ต่อโซน (ConvolverNode, IR สังเคราะห์ตอนโหลด: noise × exp decay)
                filter วงเงียบ / หมอก 30 วิ / duck
  bank.js       โหลด public/sfx/manifest.json + OGG, เลือก variant แบบสุ่มไม่ซ้ำติดกัน,
                voice limit ต่อ id (hit_spark 4, enemy_burst 4, song_pickup 3)
  sfxRouter.js  events.on(...) → เล่นเสียง + pan จากตำแหน่งบนจอ
  music.js      sequencer เพลง 3 ชั้น, world loops เฟดเข้าทีละชั้น
```

Reverb ต่อโซน (decay ของ IR):

| โซน | decay | pre-delay | หมายเหตุ |
| --- | --- | --- | --- |
| ห้องซ้อม | 0.6 s | 5 ms | ห้องเล็ก แห้ง |
| ถนนรถติดร้าง | 2.8 s | 40 ms | ก้องสะท้อนตึก "เมืองว่างเปล่า" |
| รถไฟใต้ดิน | 3.5 s | 20 ms | อุโมงค์ มืด high damping |
| ลานโรงละคร | 2.2 s | 60 ms | โล่ง เปิดกว้าง |
| ในโรงละคร | 4.0 s | 30 ms | ฮอลล์ (ตอนบอสเผย: send ลดครึ่ง) |
| ท้องบอส | 1.2 s | 0 | ใกล้และอึดอัด |

Event ใหม่ที่ต้องเพิ่ม: `dash`, `dashReady`, `songPickup`, `levelUp`, `cardHover`, `cardPick`, `shieldEnd`, `enemyWindup`, `enemySlam`, `timerWarn`, `exitReveal`, `stageClear`, `stageFail`, `instrumentGet`, `bossReveal`, `bossArmWarn`, `bossArmSlam`, `bossHeartBreak`, `bossInhale`, `bossSteal`, `phase3Enter`, `phase3Crack`, `phase3Wrong`, `bellyBurst` และ flag `stun`, `heavy`, `heart` ใน payload ของ `hit`

## 7. ขั้นตอนทำงาน (sfx-skill)

รันจากโฟลเดอร์เกม `S` = `C:/Users/Lenovo/.claude/plugins/cache/sfx-skill/sfx-skill/0.5.0/skills/sound-effects/scripts/sfx.py`

1. เขียน `sfx/project.json` (palette ข้อ 3 + เสียงข้อ 4 + `flows`) → `python S validate sfx/project.json`
   - flows ที่ต้องฟังต่อกัน: `gtr_C → gtr_G → gtr_C + combo_wave` (คลื่นผลัก), `hit_spark ×4 → enemy_burst`, `song_pickup ×6`, `card_hover → card_pick`, `player_hurt → heart_last`
2. **รอบ 1: ชั้น B ก่อน** (เครื่องดนตรี 12 + combo) เพราะเป็นตัวตัดสิน identity ของเกม → `python S render sfx/project.json --output sfx/render_1 --sound gtr_C ...`
3. อ่าน `check render_1 --traits` และ `readout` (เช็กโทนของคอร์ดตรงโน้ต, หางไม่มีคลิก) → เปิด `audition.html` ฟัง เลือก keep/change/drop
4. **รอบ 2: ชั้น A ทั้งหมด** + ambience loops → render ทั้ง project → audition
5. แก้ตาม feedback ด้วย `--previous render_N --round notes.json`
6. **ลงเกม (JS ล้วน ไม่มีไฟล์เสียง):** `python S expand sfx/project.json --output sfx/project_expanded.json` แล้วคัดลอก `sounds` เป็น `src/audio/sounds.json` เกมสังเคราะห์ทุกเสียงเองตอนโหลดด้วย `src/audio/synth.js` (OfflineAudioContext) และเล่นผ่าน `src/audio/audio.js` (reverb ต่อโซน) · ไม่ใช้ `export` เป็น OGG · เสียงในเกมใกล้เคียงหน้า audition แต่ไม่เหมือนทุกตัวอย่าง (ตัวสังเคราะห์คนละตัว)
7. `clean sfx --keep render_N` (ย้ายเข้า `.sfx-trash` เมื่อยืนยัน)
8. บันทึกใน Dev Log: เสียงทั้งหมดสังเคราะห์จากพารามิเตอร์ใน `sfx/project.json` ด้วย sfx-skill ไม่มีไฟล์เสียงจากคลัง ไม่มี AI generative audio

ข้อจำกัด: ผู้ช่วยวัดค่าเสียงได้แต่ฟังไม่ได้ การตัดสินว่าเสียงใช้ได้มาจากการฟังบน audition page เท่านั้น

## สถานะ (16 ธ.ค.)

- **ลงเกมแล้ว (เล่นจาก event ที่มีอยู่):** ชั้น B ทั้งหมด, `hit_spark(_heavy)`, `stun_ring`, `enemy_burst(_big)`, `player_hurt` + duck, `muffler_slam`, `shield_block`, `shield_break`, `dash`, `dash_ready`, `ui_deny`, `switch_*`, `exit_hum` (สังเคราะห์สดตามระยะ), `exit_reveal`
- **ออกแบบและสังเคราะห์แล้ว รอระบบเกมส่ง event:** `enemyWindup` → telegraph, `songPickup` (ไล่ขั้น 6 โน้ต), `levelUp`, `cardHover`, `cardPick`, `timerWarn`, `timerTick`, `stageFail`, `doorOpen`
- **รอบเสริม (ขั้น 0–4) ลงเกมแล้ว:** แผง `?sfx`, pan + ระยะ, kill chain 8 ขั้น, `multi_kill`, `combo_glint`, Lv5 ซ้ำ octave, ท่าไม้ตาย duck, room tone ต่อโซน, เสียงไกล 4 แบบ, วงเงียบ Muffler, กีตาร์ Karplus-Strong ดีดลง/ขึ้น + แรง, กลองสลับมือ/แฟลม/ghost, ขลุ่ย legato · ยังไม่ได้ทำ: room tone มืดลงใน 30 วิสุดท้าย (รอระบบตัวจับเวลา)
- **ลงเกมแล้ว (16 ธ.ค. รอบ 2):** เสียงมอนสเตอร์ 5 ชนิด (4.8), บรรยากาศกดดัน (4.9)
- **ยังไม่ทำ:** บอส (4.6), เสียงของโลก (4.7), `heart_last`, `whiff`, เพลง, Rammer

## รอบเสริม: ให้เสียงมีชีวิต (ข้อ 2–5)

เป้า: เสียงตอบสนองต่อการเล่นมากขึ้น ไม่ซ้ำเดิมทุกครั้ง และความเงียบมีเนื้อ ไม่ทำเพลงตาม streak (ตัดออก)

สองที่ที่เสียงถูกสร้าง: **(py)** = ออกแบบใน `sfx/layer_*.py` ฟังบนหน้า audition ได้ แล้วลงเกมผ่าน `sounds.json` · **(js)** = สังเคราะห์หรือคุมสดใน `src/audio/` ฟังได้ในเกมเท่านั้น

### ขั้น 0. แผงฟังเสียงในเกม (dev) · ~30 นาที

- `src/audio/devPanel.js` เปิดด้วย `?sfx` (เฉพาะ `import.meta.env.DEV`): ปุ่มเล่นทุก id ใน `sounds.json`, ปุ่มจำลอง event (ตีโดน 8 ตัว, ฆ่าติดกัน, เข้าวง Muffler), สลับโซนเพื่อฟัง reverb
- เหตุผล: เสียง (js) ฟังบนหน้า audition ไม่ได้ ต้องมีที่ฟังในเกม

### ขั้น 1. ตำแหน่งเสียง (ข้อ 5) · ~30 นาที · (js)

| เรื่อง | ทำ |
| --- | --- |
| pan ตามจอ | `play(id, { at: position })` ฉาย world → NDC ด้วย `iso.camera` แล้ว pan = clamp(x × 0.8, -0.8, 0.8) |
| ระยะ | gain = 1 / (1 + d / 12) และ low-pass ไล่ลงจาก 18 kHz ถึง 3 kHz ระหว่าง 15–30 ม. |
| ใช้กับ | เสียงที่เกิดที่ศัตรู: `hit_*`, `stun_ring`, `enemy_burst*`, `muffler_slam`, telegraph |
| ไม่ใช้กับ | เสียงของเด็ก: เครื่องดนตรี, `player_hurt`, `dash`, UI (อยู่กลางเสมอ) |

แก้: `audio.update()` รับ `camera` เพิ่ม · payload `hit` / `kill` มี `enemy.position` อยู่แล้ว

### ขั้น 2. รางวัลที่ไต่ขึ้น (ข้อ 3) · ~45 นาที

| id | ที่ | ออกแบบ |
| --- | --- | --- |
| `enemy_burst_1`…`_8` | (py) | แทน `enemy_burst` ตัวเดียว: โน้ต pop ไล่ C5 D5 E5 G5 A5 C6 D6 E6 · ฆ่าห่างกันไม่เกิน 1.2 วิ ขั้นขึ้น 1, หยุดเกินนั้นกลับขั้น 1 · ขั้น 8 ค้างและเพิ่มประกาย |
| `multi_kill` | (py) | การโจมตีเดียวฆ่า ≥ 3 ตัว: arpeggio C–E–G–C เร็ว + ประกาย เล่นหลังเสียงแตก 60 ms |
| `combo_glint` | (py) | ชั้นประกายทับคอมโบ เบาที่ Lv2 ดังขึ้นทีละ 2 dB ถึง Lv5 |
| Lv5 ปล่อยซ้ำ | (js) | ครั้งที่สองเล่นเอฟเฟกต์คอมโบสูงขึ้น 1 octave ผ่าน delay (ต้องเพิ่ม event `castRepeat` ใน `combat.js` ตอนปล่อย `pending`) |
| ท่าไม้ตายกดเสียง | (js) | duck ทั้ง mix -10 dB 80 ms ก่อนกระแทก (sidechain) แล้วปล่อยกลับ ให้ C ตัวสุดท้ายดังกว่าที่เป็น |

แก้: `kill` payload เพิ่ม `attackId` (นับฆ่าต่อการโจมตี) ใน `combat.js`

### ขั้น 3. ความเงียบที่ได้ยิน (ข้อ 4) · ~1 ชม.

| เรื่อง | ที่ | ออกแบบ |
| --- | --- | --- |
| room tone ต่อโซน | (js สด) | brown noise low-pass + gust LFO ช้า ระดับ ~-45 dBFS · ห้องซ้อม: เสียงจี่ตู้แอมป์ 60 Hz เบามาก · ถนน: ลมต่ำ 150 Hz · รถไฟใต้ดิน: ฮัมอุโมงค์ 50 Hz + ลมลึก 90 Hz · ลาน: ลมกว้าง 250 Hz · โรงละคร: เกือบเงียบ |
| เหตุการณ์ไกล ๆ | (py) | `dist_creak` เหล็กลั่นต่ำยาว, `dist_debris` เศษหินร่วง, `dist_bang` ประตูกระแทกไกล, `dist_gust` ลมกระโชก · สุ่มทุก 8–20 วิ pan สุ่ม ส่ง reverb เต็ม low-pass 2 kHz ระดับ trim -22 · ไม่ตั้งโน้ต (ไม่ใช่ดนตรี) |
| วงเงียบ Muffler | (js) | ผู้เล่นอยู่ใน `domeRadius` ของ Muffler ที่ยังมีชีวิต: bus เสียงทั้งหมด low-pass 900 Hz, -6 dB, reverb send -12 dB, room tone ดับ (เงียบจริงในวง) เลื่อน 150 ms · เสียงขลุ่ยที่ `piercesDome` ข้าม filter (ได้ยินว่าทะลุ) |
| 30 วิสุดท้าย | (js) | room tone มืดลง (low-pass ทั้ง bed ลงครึ่ง) ระหว่างหมอกดำบีบเข้า |

แก้: `audio.update()` รับ `enemies` เพื่อเช็กวง · `attack` payload บอกว่าเครื่องที่ใช้ทะลุวงได้ไหม (มีใน `config.js` แล้ว)

### ขั้น 4. เสียงเครื่องดนตรีมีชีวิต (ข้อ 2) · ~1.5 ชม. · (js)

| เรื่อง | ออกแบบ |
| --- | --- |
| กีตาร์ Karplus-Strong | source ใหม่ `pluck` ใน `synth.js` คำนวณเองใน Float32Array: ต่อสาย delay line ยาว SR/f, low-pass เฉลี่ย 2 จุด × decay, กระตุ้นด้วย noise burst กรองตามแรงดีด, comb ตามตำแหน่งดีด (1/7 ของสาย) · body กล่องไม้: peak 100 / 200 / 400 Hz + modal เดิม |
| ดีดลง / ดีดขึ้น | สลับทุกบีท: ลง = สายต่ำ→สูง ครบทุกสาย · ขึ้น = สูง→ต่ำ ข้าม 1–2 สายล่าง เบากว่า 2 dB สว่างกว่า |
| แรง (dynamics) | กดใหม่ = แรงเต็ม · กดรอคิว = 0.85 · กดค้างตีซ้ำ = 0.7 (เบา -3 dB + มืดกว่า) |
| กลอง | สลับมือซ้าย/ขวา (pitch ±15 cents, ความสว่างต่างนิด) · กดค้าง = ghost note เบา · กดใหม่หลังว่าง > 1 วิ = แฟลม |
| ขลุ่ย | กดค้าง = legato ไม่มี chiff ต่อจากโน้ตก่อน · กดใหม่ = chiff เต็ม |
| buffer | 4 คอร์ด × 2 ทิศ × 2 แรง × 3 variant = 48 ต่อกีตาร์ สร้างตอนโหลด (KS ถูกมาก ~ไม่กี่ ms ต่อตัว) |

แก้: `attack` payload เพิ่ม `kind: 'press' | 'queued' | 'held'` ใน `combat.js` · Python audition ฟังกีตาร์ใหม่ไม่ได้ (sfx-skill ไม่มี `pluck`) ต้องฟังผ่านแผงขั้น 0

### ลำดับและเวลา

0 แผงฟัง → 1 ตำแหน่ง → 2 รางวัล → 3 ความเงียบ → 4 เครื่องดนตรี · รวม ~4.3 ชม.
เริ่มจากที่ทำเร็วและได้ผลชัด (pan, ไล่โน้ตตอนฆ่า) ก่อนงานยาว (กีตาร์ใหม่) จะได้มีของให้ฟังทุก ~45 นาที

ไฟล์ที่แตะ: `src/audio/*`, `sfx/layer_a.py`, `src/combat/combat.js` (payload 3 จุด: `attack.kind`, `kill.attackId`, event `castRepeat`), `src/main.js` (ส่ง `camera`, `enemies` ให้ `audio.update`)

## 8. ลำดับความสำคัญ (ถ้าเวลาไม่พอ ตัดจากล่างขึ้นบน)

1. เครื่องดนตรี 12 เสียง + combo 4 ชั้น + reverb โซน (ไม่มีอันนี้ = ไม่มีเกม)
2. `hit_spark`, `enemy_burst`, `player_hurt`, `song_pickup`, `levelup`, `exit_hum`, `timer_warn`
3. เพลงเมนู + เพลงเต็มวง (เกณฑ์ "มีเพลง")
4. บอส: `boss_heart_break`, world loops 3 ชั้น, `phase3_crack`, `belly_burst`
5. วงเงียบ Muffler, telegraph, `dash`, `shield_*`, `switch_*`
6. UI การ์ด, `dash_ready`, `heart_last`, เพลงคลอ

ประมาณเวลา: ออกแบบ + render 2 รอบ ~2 ชม., `src/audio/` + ต่อ event ~1.5 ชม. (ตรงกับงาน #3 และ #11 ใน scope 20 ชม.)
