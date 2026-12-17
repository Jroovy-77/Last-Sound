# Last Sound – สคริปต์พูดนำเสนอ (TH / EN)

อิงสไลด์ `LAST SOUND Pitch.pdf` (12 หน้า) และ [design-doc.md](design-doc.md)
เวลานำเสนอตามกติกา 5–10 นาที รวมเกมเพลย์ ([rule-doc.md](rule-doc.md)) สคริปต์นี้พูดประมาณ 5 นาที ไม่รวมคลิปหน้า 10

---

## ส่วนที่ 1: ของที่ควรเพิ่มบนสไลด์

### Hook (เลือก 1 อันเป็นประโยคแรกของการนำเสนอ)

| # | TH | EN | ใช้ตอนไหน |
| --- | --- | --- | --- |
| A ⭐ | *(เงียบ 3 วิ แล้วกดคอร์ดกีตาร์จากในเกม 1 ครั้ง)* "เสียงที่คุณเพิ่งได้ยิน คือเสียงสุดท้ายของโลกนี้" | *(3 sec of silence, then one guitar chord from the game)* "That sound you just heard is the last sound left in this world." | แนะนำ สร้างบรรยากาศ และสื่อธีมทันที |
| B | "ถ้าดนตรีคืออาวุธชิ้นสุดท้ายที่มนุษย์เหลืออยู่ คุณจะเล่นเพลงอะไร" | "If music were humanity's last weapon, what would you play?" | ถ้าเปิดเสียงในห้องไม่ได้ |
| C | "ทุกการโจมตีคือโน้ต ทุกคอมโบคือเพลง" | "Every hit is a note. Every combo is a song." | ใช้เป็น tagline ใต้ชื่อเกมได้ด้วย |
| D | "โลกที่ไม่มีเสียง ไม่ใช่โลกที่สงบ แต่คือโลกที่ถูกขโมยไป" | "A silent world isn't peaceful. It's been robbed." | เปิดหน้าเนื้อเรื่อง |

### หน้า 1 (Title) แนะนำให้มี

- **ชื่อเกม:** LAST SOUND
- **Tagline:** *Every hit is a note. Every combo is a song.* / ทุกการโจมตีคือโน้ต ทุกคอมโบคือเพลง
- **ป้ายแนวเกม (chips):** `3D Action` · `Survivors-like` · `Music Combat` · `Browser · Keyboard Only`
- **บรรทัดเล็ก:** Built in 29.5 hours · JavaScript + three.js · No game engine

> แนวเกมในหนึ่งประโยค
> TH: เกมแอ็กชันแนว survivors 3D มุมมองไอโซเมตริก ที่คุณต่อสู้ด้วยการเล่นดนตรี
> EN: An isometric 3D action survivors game where you fight by playing music.

### หน้า 3 (Mechanic) แนะนำให้มีบรรทัดสรุป core loop

`Move → Play notes → Combo → Collect notes → Upgrade → Beat the miniboss → Exit`
`เดิน → กดโน้ต → คอมโบ → เก็บโน้ต → อัปสกิล → ล้มมินิบอส → ไปทางออก`

---

## ส่วนที่ 2: สคริปต์พูด

> `[ACTION]` = สิ่งที่ต้องทำบนเวที · เวลาเป็นเวลาสะสมโดยประมาณ

### หน้า 1 — Title (0:00–0:25)

**TH**
[ACTION: ปิดไฟ/เงียบ 3 วิ แล้วกดคอร์ดกีตาร์ 1 ครั้ง]
เสียงที่คุณเพิ่งได้ยิน คือเสียงสุดท้ายของโลกนี้
สวัสดีครับ/ค่ะ พวกเราคือทีม `[ต้องให้คนเติม: ชื่อทีม]` และนี่คือ **Last Sound**
เกมแอ็กชันแนว survivors 3D บนเบราว์เซอร์ ที่คุณไม่ได้ต่อสู้ด้วยดาบหรือปืน แต่ต่อสู้ด้วยดนตรี

**EN**
[ACTION: 3 seconds of silence, then play one guitar chord]
That sound you just heard is the last sound left in this world.
Hi, we're team `[fill in: team name]`, and this is **Last Sound**:
a 3D action survivors game in your browser, where you don't fight with swords or guns. You fight with music.

### หน้า 2 — Story: A City Without Sound (0:25–0:55)

**TH**
ลองนึกถึงเมืองที่เต็มไปด้วยสีสันและเสียงเพลง
วันหนึ่ง ปีศาจที่เกลียดเสียงบุกเข้ามา แล้วกลืนเสียงทั้งหมดไปขังไว้ในท้อง เมืองทั้งเมืองเงียบสนิท และสีก็ซีดเป็นสีเทา
มีนักดนตรีหนุ่มคนหนึ่งถูกเลือกให้นำเสียงเหล่านั้นกลับมา
และนักดนตรีคนนั้นก็คือ… **คุณ**

**EN**
Imagine a city full of color and music.
One day, demons that hate sound invade and swallow every sound into their bellies. The whole city goes silent, and its colors fade to grey.
One young musician is chosen to bring the sound back.
And that musician is… **you**.

### หน้า 3 — Mechanic (0:55–1:10)

**TH**
แกนของเกมเรียบง่าย: เดินหลบปีศาจ กดโน้ตเพื่อโจมตี ต่อโน้ตเป็นคอมโบ เก็บโน้ตเพลงมาอัปสกิล แล้วฝ่าไปให้ถึงทางออกก่อนเวลาหมด
เราออกแบบให้คนที่ไม่เคยเล่นเกม เข้าใจได้ภายใน 30 วินาที

**EN**
The core loop is simple: dodge the demons, play notes to attack, chain notes into combos, collect music notes to upgrade your skills, and reach the exit before time runs out.
We designed it so someone who has never played games can understand it within 30 seconds.

### หน้า 4 — Keyboard Controls (1:10–1:35)

**TH**
เล่นได้ด้วยคีย์บอร์ดอย่างเดียว ไม่ต้องมีจอย
W A S D เดิน, Shift แดชหลบ, ปุ่มลูกศรคือการเล่นโน้ต และ Q กับ E สลับเครื่องดนตรี
ที่สำคัญคือ การโจมตีล็อกเป้าให้อัตโนมัติ ผู้เล่นไม่ต้องเล็ง โฟกัสแค่การเคลื่อนที่กับจังหวะเพลงที่ตัวเองเล่น

**EN**
You can play the whole game with just a keyboard. No controller needed.
WASD to move, Shift to dash, the arrow keys play notes, and Q or E switch instruments.
Attacks auto-target enemies, so you never have to aim. You only focus on movement and the music you're making.

### หน้า 5 — Dash Movement (1:35–1:45)

**TH**
ปีศาจเกิดรอบตัวไม่หยุด การเดินและแดชจึงเป็นทักษะหลัก Shift ใช้ทั้งหลบท่าโจมตีและหนีออกจากวงล้อม

**EN**
Demons keep spawning around you, so movement is your core skill. Shift lets you dash through attacks and break out when you're surrounded.

### หน้า 6 — Combo Hit (1:45–2:10)

**TH**
กดลูกศรหนึ่งครั้ง คือการโจมตีปกติหนึ่งโน้ต
กดต่อกันตามแพทเทิร์น คือคอมโบสกิล
และนี่คือจุดที่เราภูมิใจที่สุด: **ทุกเสียงดนตรีในด่านมาจากปุ่มที่ผู้เล่นกดเอง** ยิ่งคอมโบต่อเนื่อง เพลงยิ่งมีชั้นเสียงเพิ่ม และการโจมตียิ่งแรงขึ้น
พูดง่าย ๆ คือ ยิ่งเล่นเก่ง เพลงยิ่งเพราะ

**EN**
One arrow key is one note, a normal attack.
Press them in a pattern and you unleash a combo skill.
And this is what we're proudest of: **every piece of music in a stage comes from the keys the player presses**. Keep the combo going and the music gains more layers while your attacks hit harder.
In short: the better you play, the better it sounds.

### หน้า 7 — Event Point / Miniboss (2:10–2:25)

**TH**
บนแมพมีจุดสองแบบ จุดขาวคืออีเวนต์ จุดแดงคือมินิบอส "ผู้คุมเงียบ" ผู้เล่นเลือกเองว่าจะเสี่ยงเข้าไปเพื่อรางวัล หรือวิ่งหาทางออกให้ทันเวลา

**EN**
The map has two kinds of markers: white points are events, red points are minibosses called the "Silent Wardens". You choose: take the risk for the reward, or race for the exit before time runs out.

### หน้า 8 — Area Event / Music Note Box (2:25–2:40)

**TH**
เมื่อเข้าอีเวนต์ พื้นที่จะถูกปิดล้อม ต้องกำจัดศัตรูให้หมดจึงออกได้ ส่วนกล่องบนแมพ ทุบแล้วได้โน้ตเพลง ซึ่งใช้ปลดสกิลใหม่

**EN**
Enter an event and the area locks down until you clear every enemy. Boxes around the map drop music notes when you break them, and you use those notes to learn new skills.

### หน้า 9 — Upgrade Skill (2:40–2:55)

**TH**
เก็บค่าประสบการณ์จนเต็มหลอด เกมจะหยุดให้เลือกการ์ด 1 ใน 3 ใบ จะอัปคอมโบเดิม หรือรับเครื่องดนตรีใหม่ก็ได้ ทำให้แต่ละรอบเล่นไม่เหมือนกัน
เรามีเครื่องดนตรี 3 ชิ้น: กีตาร์, กลอง และขลุ่ย แต่ละชิ้นเปลี่ยนรูปแบบการโจมตีไปคนละแบบ

**EN**
Fill the EXP bar and the game pauses so you can pick one of three cards: upgrade a combo, or unlock a new instrument. Every run plays out differently.
There are three instruments: guitar, drums and flute, and each one changes how your attacks behave.

### หน้า 10 — Gameplay Footage (2:55–?)

**TH**
พูดมาพอแล้ว ไปดูของจริงกันดีกว่า
[ACTION: เปิดคลิป / เล่นสดจากโน้ตบุ๊ก]
*(ระหว่างคลิป พูดสั้น ๆ เฉพาะจุด)*
- "ตรงนี้คือคอมโบ ฟังเพลงที่เพิ่มชั้นขึ้นมา"
- "นี่คือมินิบอส ผู้คุมเงียบ"
- "และนี่คือบอสใหญ่ ผู้กลืนเสียง ในโรงละคร"
- *(ตอนจบ)* "ฟังสิ… เสียงของโลกกลับมาแล้ว"

**EN**
Enough talking, let's see it in action.
[ACTION: play the video / play live on the laptop]
*(Short callouts only)*
- "Here's a combo. Listen to the music add a new layer."
- "This is a miniboss, a Silent Warden."
- "And this is the final boss, The Sound Swallower, in the theater."
- *(at the ending)* "Listen… the world's sound is back."

### หน้า 11 — Development: Where our tokens went (+0:40)

> ตัวเลขวัดจาก log ของ Claude Code 18 session บนเครื่องเดียวของทีม (16–17 ธ.ค.) session บนเครื่องอื่นไม่ได้นับ
> Input รวม cache read · หมวด: Pitch & trailer 186M (34%) · 3D rigging & animation 150M (28%) · Gameplay code 104M (19%) · VFX 75M (14%) · Skill icons & design 29M (5%)

**TH**
เกมนี้สร้างใน 29.5 ชั่วโมง ด้วย JavaScript และ three.js ไม่ใช้ game engine
เราวัดการใช้ token จาก log ของ Claude Code 18 session AI อ่านไปประมาณ 543 ล้าน token แต่เขียนออกมาแค่ 2.3 ล้าน ไม่ถึง 1% และ 98% ของที่อ่าน คือการอ่านบริบทเดิมของตัวเองซ้ำทุกครั้งที่คุยต่อใน session ยาว ๆ
ส่วนที่ใช้มากที่สุดไม่ใช่โค้ดเกม แต่เป็นงานสื่อสำหรับนำเสนอ 34% กับงาน rig และทำแอนิเมชันโมเดล 3D 28% โค้ดเกมจริงใช้แค่ 19%

**EN**
We built this game in 29.5 hours with JavaScript and three.js, no game engine.
We measured token use from 18 Claude Code sessions. The AI read about 543 million tokens but wrote only 2.3 million, less than 1%. And 98% of that reading was the AI re-reading its own context on every turn of a long session.
The biggest spend wasn’t game code. It was pitch media at 34% and 3D rigging and animation at 28%. Gameplay code took only 19%.

### หน้า 11b — Development: Problems (+0:40)

**TH**
แล้วปัญหาคืออะไร มี 4 อย่าง
1. session ยาวเกินไป ทุกครั้งที่คุยต่อ AI ต้องอ่านบทสนทนาทั้งหมดซ้ำ แค่ 3 session ที่ยาวที่สุดก็ใช้ไป 53% ตอนนี้แยกงานละ session สั้น ๆ
2. ภาพหน้าจอกิน token มาก งาน rig โมเดลบนเว็บ 3D ใช้ภาพหน้าจอ 202 ภาพใน session เดียว 102 ล้าน token ตอนนี้ให้อ่านข้อความบนหน้าเว็บแทน ถ่ายภาพเฉพาะตอนตรวจ
3. context เต็ม 2 session ยาวจนเต็ม ต้องเริ่มใหม่จากสรุป รายละเอียดหาย ตอนนี้ส่งต่องานด้วย brief สั้น ๆ
4. งานซ้ำซ้อน งานคลิป showcase เดียวกันรันใน 2 session พร้อมกัน เสีย 44 ล้าน token ได้ผลงานชิ้นเดียว ตอนนี้งานหนึ่งมีเจ้าของคนเดียว

**EN**
So what went wrong? Four things.
1. Long sessions. Every turn re-reads the whole conversation, so our top three sessions alone used 53% of all tokens. Now it’s one task per short session.
2. Screenshots. Rigging models in a web 3D tool took 202 screenshots in a single session, 102 million tokens. Now the AI reads page text and screenshots only to check.
3. Context ran out. Two sessions hit the limit and restarted from a summary, losing detail. Now we hand off with a short brief.
4. Duplicate work. The same showcase task ran in two sessions at once, 44 million tokens for one result. Now every task has one owner.

### หน้า 12 — AI Tools (+0:25) และปิด

**TH**
เราใช้ AI ในทุกส่วน: เขียนโปรแกรม, โมเดล 3D ของตัวละครและเครื่องดนตรี, ภาพคัตซีนและไอคอนสกิล และเสียงพากย์ `[ต้องให้คนเติม: ชื่อเครื่องมือแต่ละตัว ตามที่อยู่บนสไลด์]`
แต่ AI เป็นแค่เครื่องดนตรี คนที่แต่งเพลงคือพวกเรา
Last Sound — ทุกการโจมตีคือโน้ต ทุกคอมโบคือเพลง ขอบคุณครับ/ค่ะ

**EN**
We used AI in every part: game programming, 3D character and instrument models, cutscene art and skill icons, and voice lines. `[fill in: tool names from the slide]`
But AI was just the instrument. We wrote the song.
Last Sound — every hit is a note, every combo is a song. Thank you.

---

## ส่วนที่ 3: เตรียมตอบคำถามกรรมการ

| คำถาม | TH | EN |
| --- | --- | --- |
| ต่างจาก Vampire Survivors ยังไง | ไม่มีการตีอัตโนมัติ ทุกการโจมตีมาจากโน้ตที่ผู้เล่นกด และเพลงในด่านสร้างจากการเล่นของผู้เล่นเอง | No auto-attacks. Every hit is a note you play, and the stage music is built from your own input. |
| ต้องกดตรงจังหวะไหม | `[ต้องให้คนเติม: ตอบตามที่เกมทำจริง]` | `[fill in]` |
| เล่นจบใช้เวลาเท่าไหร่ | ตั้งเป้าให้คนที่ไม่ค่อยเล่นเกมจบได้ประมาณ 15 นาที (ค่าเป้าหมายจากดีไซน์ ไม่ใช่ค่าที่วัด) | Designed for a casual player to finish in about 15 minutes (a design target, not measured). |
| ถ้าเล่นไม่ผ่านทำไง | แพ้ด่านเดิม 2 ครั้ง ด่านนั้นได้เวลาเพิ่ม 30 วิ | Lose the same stage twice and you get 30 extra seconds. |
| ทำไมต้องคีย์บอร์ดอย่างเดียว | เปิดเบราว์เซอร์แล้วเล่นได้ทันที ไม่ต้องติดตั้ง ไม่ต้องมีจอย | Open a browser and play. No install, no controller. |
| AI ทำส่วนไหน คนทำส่วนไหน | คนออกแบบเกม ตั้งกติกา ตัดสินใจ และทดสอบ AI ช่วยเขียนโค้ดและสร้าง asset ภายใต้กติกาที่เราตั้ง | Humans designed, set the rules, made decisions and playtested. AI wrote code and generated assets under our rules. |
| ถ้ามีเวลาเพิ่มจะทำอะไร | `[ต้องให้คนเติม]` | `[fill in]` |

## เช็กลิสต์ก่อนขึ้นเวที

- [ ] ทดสอบเสียงลำโพงในห้อง (Hook A ต้องได้ยินชัด)
- [ ] เปิดเกมค้างไว้บนโน้ตบุ๊ก + คลิปสำรองพร้อมเล่น
- [ ] แบ่งคนพูด: `[ต้องให้คนเติม]` หน้า 1–3 / หน้า 4–9 / คลิป / หน้า 11–12
- [ ] ซ้อมจับเวลา ทั้งหมดต้องไม่เกิน 10 นาที
