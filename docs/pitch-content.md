# Last Sound – เนื้อหาสำหรับสไลด์และบทพูด (นำเสนอ 10 นาที)

Dec 17, 2026 · ร่างโดย Claude Code จากโค้ดและเอกสารใน repo ตัวเลขทุกตัวตรวจจากโค้ดหรือคำสั่งจริง ยกเว้นช่องที่เขียนว่า `[ต้องให้คนเติม]`

- ข้อความบนสไลด์และบทพูดเป็นภาษาอังกฤษ ส่วนหมายเหตุสำหรับทีมเป็นภาษาไทย
- คลิปทั้งหมดอยู่ที่ `pitch-media/final/` (ไม่อยู่ใน git ต้องอัปโหลดขึ้นสไลด์เอง) ทุกคลิปเป็น 1280×720 มีเสียงเกม และไม่มีข้อความที่ใส่เพิ่ม
- `docs/pitch-clips.md` ฉบับเดิมล้าสมัยแล้ว (เช่น ห้องซ้อม ตัวจับเวลาด่าน และ "Zero audio files") ให้ใช้ไฟล์นี้แทน

## 1. ข้อเท็จจริงของเกม (ตามที่ทำเสร็จจริง)

### ภาพรวม

| หัวข้อ | รายละเอียด |
| --- | --- |
| ชื่อ | Last Sound |
| One-liner | *The city went silent. Play it back.* (ข้อความใต้โลโก้หน้าเมนู) |
| แนว | Action survivors 3D มุมกล้อง isometric เล่นบนเบราว์เซอร์ด้วยคีย์บอร์ด |
| ธีม Save the World | ปีศาจกลืนเสียงและสีของเมืองไปหมด เด็กคนหนึ่งใช้ดนตรีซึ่งเป็นเสียงสุดท้ายของโลกสู้ แล้วคืนเสียงให้เมือง |
| เทคโนโลยี | JavaScript, three.js, Vite, Web Audio API ไม่ใช้ game engine |
| โค้ด | 70 ไฟล์ใน `src/` ประมาณ 16,100 บรรทัด |
| ทดสอบ | vitest 13 ไฟล์ 117 tests ผ่านทั้งหมด (รันวันที่ 17 ธ.ค.) |

### เรื่อง (จาก cutscene มีเสียงพากย์และซับไทย/อังกฤษ)

- **Intro (~18 วิ):** "Long ago, this city sang with light and sound." → "Then the demons came, and swallowed the light." → "Doors closed. Streets fell silent." → "One sound remained. You were chosen."
- **Outro (~20 วิ):** "The last note breaks the darkness." → "Light pours back into the city." → "And the people come home to the streets." → "The city sings again."
- ภาพ cutscene เป็นลายหมึกสีเทา สีไหลออกตอนปีศาจมา แล้วไหลกลับมาตอนจบ

### การเล่นหลัก

| ระบบ | รายละเอียด |
| --- | --- |
| เดิน | WASD, Shift = พุ่งหลบ (ไม่โดนตีระหว่างพุ่ง) |
| ปุ่มลูกศร = คอร์ด | ↑ C · → G · ↓ Am · ← F กด 1 ครั้ง = โจมตี ล็อกเป้าให้เอง 4 คอร์ดนี้เรียงแบบไหนก็ฟังเพราะ |
| คอมโบ 3 บีท | กด 3 ลูกศรต่อกัน = สกิล มีคอมโบหลัก 4 ท่า: Push Wave ↑→↑, Lullaby Shield ↓←↓, Echo ↑↓←, Finale ←→↑ ไม่ต้องรีบ กดผิดก็กดต่อได้ ไม่ต้องเริ่มใหม่ |
| 3 เครื่องดนตรี | กีตาร์ / กลอง / ขลุ่ย สลับด้วย Q/E คอมโบเดิมแต่ได้ผลและเสียงต่างกัน กดคอมโบโดยใช้ 3 เครื่องต่างกันได้โบนัสวงดนตรี |
| Special 21 ท่า | เครื่องละ 7 ท่า เช่น Power Chord, Chain Strum (กีตาร์), Ground Pound, Tremor Line (กลอง), Piercing Trill, Whirlwind (ขลุ่ย) |
| Sound และการ์ด | มอนตายแล้วทิ้งโน้ต Sound เก็บจนหลอดเต็มแล้วเกมหยุด ขึ้นการ์ด 3 ใบให้เลือก 1 (สกิลใหม่ อัปเลเวลสกิล Lv1–5 เครื่องดนตรีใหม่ Louder) |
| กล่องโน้ต | ด่านละ 3 กล่อง เดินเข้าใกล้แล้ววงแสงปิดล้อม ต้องสู้ยาม ทุบกล่อง หน้าโน้ตลอยขึ้นมา แล้วเลือก special 1 ท่า |
| Hits = เพลงโตตามฝีมือ | ร่ายสกิลได้ 1 ครั้ง = +1 Hit เพลงในด่านเพิ่มทีละชั้น (pulse → เบส → กลอง → คอร์ด → เมโลดี้) ที่ 0 / 3 / 6 / 10 / 15 Hits ดาเมจคูณ ×1 ถึง ×1.8 ไม่ร่ายสกิลเกิน 10 วิสตรีคจะหาย |
| เป้าหมายด่าน | ฆ่ามินิบอส "ผู้คุมเงียบ" แล้วทางออกจะเปิด |
| หัวใจ | 5 ดวง หมดแล้วแพ้ มีหน้าแพ้และปุ่มเริ่มใหม่ |

### ด่าน

| ลำดับ | ด่าน | มอน | มินิบอส |
| --- | --- | --- | --- |
| 1 | Gridlock: ถนนรถติดร้าง | Stalker, Muffler | Muffler ตัวใหญ่ มีโดมเงียบ |
| 2 | Subway: สถานีใต้ดิน | Sludge, Rammer | Rammer พุ่งชน |
| 3 | Plaza: ลานหน้าโรงละคร | ครบทุกแบบ | Muffler |
| บอส | Theater: ผู้กลืนเสียง (The Sound Swallower) | Leaker, Woofer (บอสเสก) | – |

### บอส: The Sound Swallower

- เปิดตัว: กล้องแพนไปหา บอสกระโดดลงจากเวที ขึ้นป้าย "The Sound Swallower · Final Act"
- เฟส 1–2: เดินเข้าหา ใช้สกิล Golden Mic Slam, Sound Wave และ Mic Suction (เฟส 2) ทุกท่ามีพื้นเตือนสีแดงก่อน ต้องตีหัวใจในท้องตอนที่หัวใจเปิด
- เฟส 2: ป้าย "Phase II" บอสกลืนเครื่องดนตรีของเราไป 1 ชิ้น
- เฟส 3: เด็กถูกดูดเข้าท้อง จอหมุนเป็นวังวน ข้างในมืด กดคอร์ดตามที่ลอยขึ้นมา 8 ตัว จบด้วย F→G→C (cadence) เฟสนี้ตายไม่ได้
- ท้องแตก → แสงสว่าง → outro เมืองกลับมามีสีและเสียง

### ภาพและเสียง

- โลกเป็นสีเทาอมน้ำตาล มีฝุ่นลอย ตัวเด็กและเครื่องดนตรีเป็นของมีสีชิ้นเดียวในฉาก สกิลสีส้ม (กีตาร์) แดง (กลอง) ฟ้า (ขลุ่ย) ท่าเตือนของมอนเป็นคลื่นขาว ของบอสเป็นสีแดง
- เสียงส่วนใหญ่สังเคราะห์ด้วยโค้ด: ตอนโหลดเกมสร้างเสียง 108 เสียงด้วย Web Audio เช่น กีตาร์ (Karplus-Strong) กลอง ขลุ่ย และเพลงที่โตตาม Hits
- ไฟล์เสียงภายนอก (ผู้จัดอนุมัติแล้วตาม DEVLOG): เสียงมอน 21 เสียงจาก FSD50K (CC0), เพลงพื้นหลัง "dark tension" จาก Pixabay, และเสียงพากย์ 8 ประโยคจาก ElevenLabs
- **อย่าพูดว่า "Zero audio files"** เพราะไม่จริงแล้ว ให้พูดว่า *most sound is synthesized in code*

## 2. AI ทำอะไร และทีมทำอะไร

| ส่วน | AI / เครื่องมือ | งานของทีม |
| --- | --- | --- |
| โค้ดเกมทั้งหมด | Claude Code (token Starter Kit / Bedrock) 20 session มี log ทุก session ใน `ai-logs/` | design doc, สั่งงาน, ตรวจ, playtest, จูน |
| โมเดล 3D | Tripo: 11 โมเดล ได้แก่ เด็ก, เครื่องดนตรีวิญญาณ 3 ชิ้น, Stalker, Muffler, Rammer, Sludge, Leaker, Woofer, บอส พร้อม rig และท่า | เขียน prompt สูตรเดียวทั้งเกม และใช้รูป reference 4 มุม |
| ภาพ cutscene | Google Gemini (19 เลเยอร์) จาก prompt ที่เขียนใน Claude Code แล้ว key green screen ด้วยสคริปต์ | เลือกภาพ ตรวจ |
| ไอคอนสกิล 27 อัน | Gemini (บางส่วน Claude สั่งผ่าน Chrome บางส่วนคนทำเอง) | คุมสไตล์ |
| เสียงพากย์ | ElevenLabs จากบทที่เขียนใน Claude Code | เจนและเลือกเสียง |
| เสียงประกอบ | สังเคราะห์ด้วยโค้ด + FSD50K | ฟังและตัดสิน |

### วิธีทำงานกับ AI (จุดที่เล่าเรื่อง AI workflow ได้)

1. **Design ก่อนโค้ด:** `docs/design-doc.md` เขียนตาราง คอมโบ ศัตรู และ prompt Tripo ไว้ก่อนเริ่ม ทำให้สั่งงานชัดตั้งแต่ครั้งแรก ประหยัด token
2. **ตั้งกติกาให้ AI:** `AGENTS.md` กำหนดบทบาท manager / researcher / coder (`.claude/agents/`) ต้องเสนอแผนก่อนลงมือ และห้ามเขียนทับงานที่คนแก้
3. **Quest board:** งานใหญ่แต่ละชิ้นมีไฟล์ Quest ใน `Context/quests/` (skills และมินิบอส, VFX, บอส, tutorial) ระบุ scope ของไฟล์ไว้ ทำให้หลาย session ไม่แก้ไฟล์ทับกัน
4. **Skill ของเราเอง:** `last-sound-vfx-style` ล็อกสไตล์ VFX ไว้ ทุก session ที่สร้างเอฟเฟกต์ใหม่ต้องอ่าน skill นี้ก่อน เอฟเฟกต์ทั้งเกมจึงไปทางเดียวกัน
5. **Spec → Plan → Build:** บอสทำแบบมีขั้นตอน (`docs/superpowers/specs/2026-12-16-boss-fight-design.md` → plan → commit ย่อยรวม merge 16 ครั้ง ระหว่าง 23:51–01:27)
6. **ตรวจทุกครั้ง:** ทุกงานรัน `npm test`, `npm run build` และเปิดดูใน browser ปัจจุบันมี 117 unit tests
7. **ค่าจูนอยู่ที่เดียว:** ตัวเลขทั้งหมดอยู่ใน `src/config.js` ปรับความยากได้โดยไม่ต้องให้ AI เขียนโค้ดใหม่
8. **โปร่งใส:** 37 commits, 20 log (บัญชี Kit) + `[ต้องให้คนเติม: log บัญชีส่วนตัว]`, DEVLOG บันทึก library, ที่มาของเสียง และสัญญาอนุญาต

## 3. โครงนำเสนอ 10 นาที (11 สไลด์)

| # | เวลา | สไลด์ | ข้อความบนสไลด์ (EN) | คลิป |
| --- | --- | --- | --- | --- |
| 1 | 0:00–0:30 | Title | **LAST SOUND** · *The city went silent. Play it back.* · ชื่อทีม | `01_title` (วนเล่น) |
| 2 | 0:30–1:15 | The story | The demons swallowed every sound. One kid still has music. | `02_intro_story` |
| 3 | 1:15–1:45 | Theme | Save the world = give it back its sound · Gray world, color returns with music | ภาพนิ่งจาก `11_ending` |
| 4 | 1:45–4:00 | **Gameplay** | (เปิดคลิปเต็มจอ ไม่ต้องมีข้อความ) | `00_gameplay_reel` (2:02) |
| 5 | 4:00–4:45 | Every key is a chord | ↑ C · → G · ↓ Am · ← F · 3 beats = a skill · 3 instruments · 21 specials | `04` / `05` |
| 6 | 4:45–5:15 | Your music grows | Hits add layers: pulse → bass → drums → chords → melody · Damage ×1 → ×1.8 | `05_three_instruments` |
| 7 | 5:15–6:15 | How we built it | Design doc first → Claude Code → three.js + Web Audio → playtest | แผนภาพ |
| 8 | 6:15–7:45 | **Where AI helped** | ตารางส่วน 2 (Code · 3D · Art · Voice · Sound) | ภาพนิ่ง: โมเดล Tripo เรียงแถว |
| 9 | 7:45–8:45 | AI workflow | Rules (AGENTS.md) · Quests · Our own VFX skill · Spec → Plan → Build · Tests | ภาพนิ่ง: โฟลเดอร์ `ai-logs/`, `git log` |
| 10 | 8:45–9:30 | Proof | 37 commits · 20+ AI logs · 117 tests · 11 Tripo models · 16k lines of JS | `12_pause_lose_restart` |
| 11 | 9:30–10:00 | Thank you | The city sings again. · QR itch.io | `11_ending_world_sound_returns` |

- ถ้าเวลาเกิน ให้ตัดสไลด์ 3 และ 6 ก่อน
- คลิปอื่นที่มีไว้ใช้: `03_first_beats` (คำใบ้ในเกม), `06_levelup_cards`, `07_music_chest`, `08_minibosses`, `09_stages`, `10_boss_fight`

## 4. บทพูด (English, ~1,150 คำ ≈ 9:30 นาที)

**[1 · Title]** Hi, we're `[ต้องให้คนเติม: team name]`. This is **Last Sound**. *The city went silent. Play it back.*

**[2 · Story]** [ACTION: play `02_intro_story`] Demons came and swallowed every sound and every color in the city. One sound is left, and it belongs to a kid with a guitar. That is you.

**[3 · Theme]** The theme was Save the World. For us, saving the world means giving it back its sound. The whole world starts gray and silent. When you play music, color comes back around you, and at the end the birds, the wind and the people come home.

**[4 · Gameplay]** [ACTION: play `00_gameplay_reel`, talk only over the quiet parts] Let us show you one run. … You walk with W A S D and you fight with the arrow keys. … Three beats in a row is a skill. … Switch instruments with Q and E. … Collect notes, level up, pick a card. … Chests of music give you special moves. … Each stage has a mini-boss guarding the way out. … And at the end, the Sound Swallower. You get swallowed, and you play your way out from inside its belly.

**[5 · Every key is a chord]** The main idea: every arrow key is a chord, C, G, A minor and F. Those four chords sound good in any order, so a new player can never play a wrong note. Press one, you attack, and the game aims for you. Press three in a row and you cast a skill. You never need to rush, and a wrong key never resets the combo. The same keys work on guitar, drum and flute, but each instrument fights differently, and there are 21 special moves to discover.

**[6 · Your music grows]** The better you play, the more music you hear. Every skill you cast adds a Hit, and every few Hits the music in the level gains a layer: a pulse, then bass, drums, chords, and a melody. Your damage grows with it, up to 1.8 times. The music in this game is made by the player.

**[7 · How we built it]** We started with the design doc, not code. Every combo, every enemy and every Tripo prompt was written before day one, so each instruction to the AI was clear the first time. The game is plain JavaScript with three.js, no game engine. Most of the sound is synthesized in code with the Web Audio API, 108 sounds built when the game loads.

**[8 · Where AI helped]** AI did most of the making, and we did the directing. Claude Code wrote the game code, over 16,000 lines. Tripo made all 11 3D models with their rigs and animations, from one shared style recipe. Gemini painted the cutscenes and the 27 skill icons. ElevenLabs voiced the narration. Our job was the design, the prompts, testing, and deciding what was good enough.

**[9 · AI workflow]** To keep the AI on track we gave it rules. An AGENTS file sets roles: a manager that plans first, a researcher and a coder. Big features were quests with a fixed list of files, so sessions did not overwrite each other. We wrote our own skill that locks the visual style of every effect. The boss was built spec first, then a plan, then small commits. Every change was checked with tests, a build, and a real browser.

**[10 · Proof]** Everything is in the repo: 37 commits, `[ต้องให้คนเติม: จำนวน log รวม]` AI session logs, 117 unit tests, and a dev log with every library and sound source. It has a menu, pause, a lose screen and restart.

**[11 · Thank you]** [ACTION: play `11_ending_world_sound_returns` with sound up] The last note breaks the darkness, and the city sings again. Thank you. Scan the code to play it on itch.io.

## 5. เตรียมตอบคำถาม (Q&A)

1. **What did AI make, and what did you do?** AI wrote the code, the 3D models, the art and the voice. We wrote the design, the prompts, tested and tuned. Every session is in `ai-logs/`.
2. **How did you keep the Tripo models in one style?** One prompt recipe with the same style words for every model, plus 4-view reference images for the hard characters. Only the kid and the instruments have color.
3. **How did you save tokens?** Design doc first, one file of numbers (`config.js`) so tuning needs no AI, and quests with clear scope so sessions don't redo work.
4. **Is it a rhythm game? Browsers have audio delay.** No timing window, so it is not a rhythm game. A hit is decided on the key press, not on the sound.
5. **Can a new player learn it in 30 seconds?** In-game hints show the keys the first time. Playtest: first chord at `[ต้องให้คนเติม: วินาที]`.
6. **What if a judge can't finish?** Phase 3 of the boss can't be lost, and restart puts you back in the same stage.
7. **Did you use outside assets?** Most sound is code. Monster sounds are CC0 (FSD50K), the background track is from Pixabay, the narration is ElevenLabs. The organisers approved them, and they are listed in the DEVLOG.
8. **What next?** `[ต้องให้คนเติม: เลือก 1–2 ข้อ]`

## 6. ข้อควรระวังและสิ่งที่ต้องเติม

- `[ต้องให้คนเติม]` ชื่อทีม, จำนวน log รวมบัญชีส่วนตัว, เครดิต Tripo ที่ใช้, วินาทีที่ผู้เล่นใหม่กดคอร์ดแรก, งานต่อไป
- คลิปอัดด้วยโหมดทดสอบ (god mode, ปลดทุกท่า, ข้ามด่าน) ถ้ามีคนถามให้ตอบตามจริง
- ตอนอัดบนโน้ตบุ๊กเครื่องนี้ (Intel UHD 620) เสียง cutscene ตอนจบประมวลผลไม่ทัน ควรลองเล่นตอนจบบนเครื่องที่จะใช้นำเสนอก่อน
- ตัวเลข 37 commits นับตอนเช้าวันที่ 17 ถ้ามี commit เพิ่มก่อน 12:30 ให้นับใหม่ด้วย `git rev-list --count HEAD`
