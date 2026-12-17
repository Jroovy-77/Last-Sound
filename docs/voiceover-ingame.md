# Last Sound – prompt เจนเสียงพากย์ผู้บรรยายในเกม

Dec 17, 2026 · ร่างโดย Claude Code · บทมาจาก [src/world/story.js](../src/world/story.js) (ร่างโดย AI รอคนแก้ [ต้องให้คนเติม])

ใช้กับฉากกล้องตอนเข้าด่าน, ช็อตประตูโรงละคร, intro บอส และกล่องเรื่องเครื่องดนตรีใหม่ (ไม่ใช่คลิปแนะนำเกม คลิปใช้ [voiceover-story-3min.md](voiceover-story-3min.md))

## วิธีเจน
- ใช้ ElevenLabs เสียงเดียวกับ cutscene เปิด/ปิดเรื่อง (`public/cutscene/vo/`) ให้ผู้บรรยายเป็นคนเดียวกันทั้งเกม ถ้าหาเสียงเดิมไม่เจอให้ใช้ prompt ข้างล่างแล้วเจนใหม่ทั้งชุดรวม cutscene
- ค่าแนะนำ: Stability ~55, Similarity ~75, Style ~20, Speed 1.0
- เจนทีละบรรทัด 1 ไฟล์ต่อ 1 บรรทัด ตั้งชื่อตามคอลัมน์ "ไฟล์" เป็น `.mp3` ส่งมาไว้ที่ `public/vo/game/`
- ไม่ต้องตัดช่วงเงียบหัวท้าย ฉันวัดและตั้งจังหวะเอง แล้วจะยืดเวลาช็อตกล้องให้ยาวเท่าเสียง
- ถ้าบรรทัดไหนยาวเกิน "ยาวสุด" ให้เร่ง Speed เฉพาะบรรทัดนั้น (ไม่เกิน 1.15) หรือบอกฉันให้ตัดคำ เพราะฉากกล้องยิ่งยาวยิ่งขัดจังหวะเล่น

## Prompt เสียง (Voice Design)

> An old storyteller's voice in American English, low and warm with a little grain, like someone telling a legend by a fire in a city that has gone silent. Slow and deliberate, about 135 words per minute, with small pauses before names. Hushed but clear, never theatrical or shouty. A faint sadness on the city lines, a quiet dread on the lines about the monsters and the Sound Swallower, and tenderness on the instrument memories.

## ลำดับกล้องตอนเข้าด่าน (อัปเดต 17 ธ.ค. ตามที่ผู้ใช้สั่ง)
- ด่าน 1: บรรทัดด่าน → ซูม The Hush (ชื่อ + epithet)
- ด่าน 2: บรรทัดด่าน → ซูม Iron Bellow
- ด่าน 3: บรรทัดด่าน → ซูม The Hush → ซูม Iron Bellow → ซูมหน้าโรงละคร (ประตู)
- ไม่มีช็อตโรงละครในด่าน 1–2 และไม่มีตัวบอสในช็อตไหน บอสเห็นครั้งแรกตอน intro ในห้องบอส
- บรรทัดด่านกับ epithet มินิบอสจะพูดต่อกัน ฉากกล้องรวมของด่าน 1–2 จะยาวราว 10–12 วิ ถ้าอยากให้สั้นลง ให้ตัดชื่อมินิบอสหน้าประโยคออก หรือย่อบรรทัดด่าน

## บรรทัดที่ต้องเจน

| ไฟล์ | เล่นตอนไหน | ข้อความสำหรับเจน | น้ำเสียง | ยาวสุด |
| --- | --- | --- | --- | --- |
| vo_stage1 | เข้าด่าน 1 ขณะกล้องเคลื่อนไปหามินิบอส The Hush | Every sound left in the city drifts one way... to the Theater, and the one who swallows it. | เศร้า ลึกลับ เว้นจังหวะก่อน "to the Theater" | 6.5 วิ |
| vo_stage2 | เข้าด่าน 2 (ใต้ดิน) ขณะกล้องเคลื่อนไปหา Iron Bellow | Closer now. Even down here, the last echoes are pulled toward the Theater. | กระซิบมากขึ้น ใกล้อันตราย | 5.5 วิ |
| vo_stage3 | เข้าด่าน 3 (ลานหน้าโรงละคร) ขณะกล้องเคลื่อนไปหามินิบอสตัวแรก | The square before the Theater... where the whole city once came to listen. | คิดถึงอดีต อ่อนโยน | 5.5 วิ |
| vo_hush | กล้องค้างที่ The Hush (ด่าน 1 และ 3) ต่อจากบรรทัดด่าน | The Hush. The one who wraps every song in felt, and never gives it back. | เย็น เบา น่าขนลุก | 5 วิ |
| vo_bellow | กล้องค้างที่ Iron Bellow (ด่าน 2 และ 3) | Iron Bellow. The one born from the jam's last horn. It knows only one note... crash. | หนักขึ้น "crash" สั้นกระแทก | 5.5 วิ |
| vo_doors | ช็อตสุดท้ายของด่าน 3: กล้องลดมุมดูหน้าโรงละคร | Behind these doors waits the one who wanted to be the only voice in the world. | ช้า เสียงต่ำลงเรื่อย ๆ | 5.5 วิ |
| vo_boss | intro บอส (บอสกระโดดลงเวที) | The Sound Swallower. Once king of every stage... he swallowed every other sound, to be the only one left. | ชื่อบอสหนักแน่น ที่เหลือหวาดหวั่น | 4.4 วิ* |
| vo_guitar | ได้กีตาร์ | Found in the rehearsal room under the tower, still in tune. Its first chord was the first sound the world had heard in a long time. | อบอุ่น มีหวัง | 6 วิ |
| vo_drum | ได้กลอง | The street drummer at the crossing kept the whole city on the beat. They swallowed his sound. His drum was still waiting. | เล่าเรื่อง ประโยคท้ายช้าลง | 6 วิ |
| vo_flute | ได้ขลุ่ย | A girl played it on the platform for the last train, every night. Her song was the last thing the tunnels heard. | อ่อนโยน เศร้านิด ๆ | 6 วิ |

\* intro บอสยาว 4.4 วิ ถ้าเสียงยาวกว่านี้ เสียงจะพูดต่อไปตอนเริ่มสู้ (ยอมได้ถึงราว 7 วิ) หรือจะให้ฉันยืด intro ก็ได้

- ชื่อมินิบอส (The Hush, Iron Bellow) ฉันใส่ไว้หน้าประโยคให้ผู้บรรยายเรียกชื่อด้วย ถ้าไม่อยากให้พูดชื่อ ตัดออกได้ ข้อความบนจอไม่เปลี่ยน
- จุด "..." คือให้เว้นจังหวะ ถ้า ElevenLabs อ่านจุดออกมาแปลก ใช้ `<break time="0.4s" />` แทน
- เครื่องดนตรีตอนนี้ขึ้นเป็นกล่องเล็กมุมจอ เกมไม่หยุด เสียงพากย์จะลดเสียงเกมลงนิดหน่อยระหว่างพูด

## ยังไม่ได้ทำในเกม
- ยังไม่ได้ต่อไฟล์เสียงเข้าเกม รอไฟล์ก่อน แล้วฉันจะ: โหลดจาก `public/vo/game/`, เล่นพร้อม subtitle, ยืดช็อตกล้องตามความยาวเสียง, ลดเสียงเพลงระหว่างพูด
