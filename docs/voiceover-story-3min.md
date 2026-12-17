# Last Sound – บทพากย์คลิปเล่าเรื่อง (สำหรับเจนเสียง)

Dec 17, 2026 · ใช้กับ `pitch-media/final/Last_Sound_story_3min.mp4` (ยาว 3:15 ตัดต่อด้วย HyperFrames)
เอกสารนี้ใช้แทน `docs/voiceover-3min.md` สำหรับคลิปตัวใหม่

## วิธีส่งไฟล์กลับมา

- เจน **1 ไฟล์ต่อ 1 บรรทัด** ตั้งชื่อตามคอลัมน์ "ไฟล์" (`v00.mp3` ถึง `v10.mp3`) ใช้ .mp3 หรือ .wav ก็ได้
- ใช้ข้อความในคอลัมน์ **"ข้อความสำหรับเจน"** ตามตัวอักษร
- ไม่ต้องตัดช่วงเงียบหัวท้ายไฟล์ ฉันจัดการตอนประกอบ
- **ห้ามยาวเกินคอลัมน์ "ยาวสุด"** ถ้าเกิน สคริปต์ประกอบคลิปจะแจ้ง FAIL และไม่ render ถ้าเจนแล้วยาวเกิน ให้เร่ง Speed เฉพาะบรรทัดนั้น
- cutscene เปิดเรื่อง (0:03–0:22) กับฉากจบ (2:49–3:10) **ไม่ต้องพากย์** เพราะมีเสียงพากย์ของเกมอยู่แล้ว
- ช่วงเกมเพลย์ยาว ๆ กับช่วงสู้บอส ตั้งใจเว้นไว้ไม่ให้มีพากย์ ให้เสียงเกมกับเพลงเล่นเต็มที่

## Prompt เสียง

> A calm, warm narrator in American English, like the voice of a storybook trailer for an indie game. Low-to-mid pitch, clear and unhurried, about 150 words per minute. Quietly confident, never shouty or salesy. A touch of wonder on the story lines; short, punchy delivery on the stage names.

ค่าเริ่มต้นที่แนะนำบน ElevenLabs: Stability ประมาณ 50, Similarity ประมาณ 75, Style ประมาณ 15, Speed 1.0

## Timeline

| ไฟล์ | เริ่มที่ | ยาวสุด | บนจอตอนนั้น | ข้อความสำหรับเจน | น้ำเสียง |
| --- | --- | --- | --- | --- | --- |
| — | 0:00–0:03 | — | หน้าดำ "Once, the city was all music." | — | — |
| — | 0:03–0:22 | — | **cutscene เปิดเรื่อง (ไม่ต้องพากย์)** | — | — |
| v00 | 0:24.4 | 3.4 วิ | ไตเติล LAST SOUND | One sound is left. And it's yours. | ช้า อบอุ่น |
| v01 | 0:28.2 | 2.7 วิ | เข้าเกม ด่าน Gridlock | Stage one. Gridlock. | สั้น หนักแน่น |
| v02 | 0:31.2 | 3.95 วิ | คำใบ้ในเกม: ลูกศร แล้ว Shift พุ่ง | Arrow keys play the beat. Shift, to dash. | ชัด เรียบ |
| v03 | 0:35.4 | 3.5 วิ | หลอด Sound ใกล้เต็ม แล้วภาพหยุดที่การ์ด | Fill the Sound bar, and pick your next move. | เรียบ |
| v04 | 0:44.3 | 3.8 วิ | ได้สกิล Echo แล้วกดคอร์ด | Three beats in a row, and it becomes a skill. | ไล่ขึ้นนิดตอน "skill" |
| v05 | 0:53.2 | 3.5 วิ | คอมโบกีตาร์ (ฟุตเทจที่เล่นเอง) | The more you hit, the bigger the music gets. | มันขึ้น |
| v06 | 1:08.6 | 4.3 วิ | ป้ายด่าน Subway | Stage two. The Subway. Switch instruments. | สั้น หนักแน่น |
| v07 | 1:28.3 | 3.5 วิ | หน้า "A page of music" | Break a music chest, and learn a special move. | ลึกลับนิด ๆ |
| v08 | 1:39.5 | 5.3 วิ | ป้ายด่าน Plaza | Stage three. The Plaza. Every monster, and the whole band. | ตึงขึ้น |
| v09 | 2:17.3 | 3.4 วิ | หน้าคั่น "The final act" | Then, the one that swallowed the city's music. | ช้า หนัก |
| v10 | 2:41.0 | 4.0 วิ | ถูกบอสกลืน กดคอร์ดในที่มืด | Swallowed whole, play your way out. | เบาลง แล้วไปจบที่ "out" |
| — | 2:49.0–3:10.5 | — | **cutscene ตอนจบ (ไม่ต้องพากย์)** | — | — |
| — | 3:10.5–3:15.0 | — | หน้าปิด "LAST SOUND · The city sings again." | — | — |

## ถ้าอยากแก้บท

บอกฉันว่าจะแก้บรรทัดไหน ฉันจะเจนเสียงชั่วคราวใหม่ ตรวจเวลา และ render ให้
