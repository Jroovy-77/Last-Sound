# เนื้อหาหน้า itch.io: Last Sound

ร่างสำหรับวางที่ itch.io > Edit game. ข้อมูลเกมทั้งหมดมาจาก [design-doc.md](design-doc.md).
ส่วนที่ต้องเช็กก่อนวาง ทำเครื่องหมาย `[ต้องให้คนเติม]`

## 1. ช่อง Details

| ช่อง | ค่า |
| --- | --- |
| Title | Last Sound |
| Project URL | `last-sound` (ถ้าว่าง) |
| Short description / tagline | The world went silent. Your music is the last sound left. |
| Kind of project | HTML (เล่นในเบราว์เซอร์) |
| Classification | Games |
| Release status | Released |
| Genre | Action |
| Tags (สูงสุด 10) | `3D`, `isometric`, `survivors-like`, `rhythm`, `music`, `action`, `threejs`, `singleplayer`, `atmospheric`, `Short` |
| Pricing | $0 or donate (หรือ No payments) |
| Embed options | Click to launch in fullscreen / ขนาด viewport 1280x720 ติ๊ก Fullscreen button, ติ๊ก Mobile friendly **ไม่ติ๊ก** |
| Community | Disabled หรือ Comments (เลือกเอง) |
| AI disclosure | ติ๊กว่าใช้ generative AI ตามกติกาแข่งและนโยบาย itch.io `[ต้องให้คนเติม]` เช็กช่อง AI ใน Edit game |

## 2. Short description (ภาษาไทย ใช้ใน Details หรือโพสต์)

โลกเงียบสนิท เสียงดนตรีของคุณคือเสียงสุดท้ายที่เหลือ

## 3. คำอธิบายเกม (วางใน Description, รองรับ Markdown)

```markdown
## The world went silent. You are the last sound.

A giant music mogul swallowed every sound on Earth. The city is gray, silent, and
crawling with monsters that hate noise. One kid found a guitar in a basement
practice room. Every note he plays brings color back to the world.

**Last Sound** is a 3D isometric survivors-like that runs in your browser.
Dodge the horde, play beats to fight back, and win the world's sound back from the boss.
A full run takes about 10-15 minutes.

### How you fight
- **Arrow keys are chords.** Up = C, Right = G, Down = Am, Left = F. Any order sounds good, so you can't play a wrong note.
- **1 beat = an attack.** It auto-locks onto a monster. No aiming.
- **3 beats in a row = a combo skill.** Four combos, each with its own look for every instrument.
- **Color follows sound.** Each attack paints color back into the gray city. Your path stays colored.

### Three instruments
| Instrument | Style |
| --- | --- |
| Guitar | Balanced, mid-range waves |
| Drums | Ground slams, stuns enemies |
| Flute | Long piercing beams, slows enemies |

Swap instruments any time. Use all three in one combo for a band bonus.

### The loop
Survive a 3-minute timer, collect Sound to level up, pick a card, and find the one
exit out of three hidden ones by following its hum. Leave early and you're weak.
Stay late and the horde swallows you.

Three stages, then a three-phase boss fight in the theater, and a finale where
the world's sound fades back in.

### Controls
| Key | Action |
| --- | --- |
| WASD | Move |
| Shift | Dash |
| Arrow keys | Play chords (attack / combo) |
| Q / E | Switch instrument |
| Enter, Left / Right | Pick a level-up card |
| Space | Skip intro / confirm |
| Esc | Pause |

**Desktop browser with a keyboard only. Headphones recommended.**

### Made with
JavaScript, three.js, and the Web Audio API. No game engine.
Every sound is synthesized in code. 3D models were generated with Tripo.
Game code and prompts were produced with AI coding agents for the AI Game Making
contest (16-17 Dec 2026). The full AI logs are in the repository.

Source code: `[ต้องให้คนเติม: ลิงก์ GitHub repo]`
```

## 4. คำอธิบายภาษาไทย (วางต่อท้ายหรือแยกเป็น Devlog)

```markdown
---
## ภาษาไทย

โลกเงียบสนิทเพราะเจ้าพ่อวงการเพลงกลืนเสียงทุกอย่างไปไว้ในท้อง เด็กคนหนึ่งเจอกีตาร์ในห้องซ้อม
ใต้ตึก เสียงที่เขาเล่นคือเสียงเดียวที่เหลืออยู่ ทุกครั้งที่เล่น สีจะกลับมารอบตัวเขา

**Last Sound** เป็นเกมแนว survivors 3D มุม isometric เล่นบนเบราว์เซอร์ ใช้ปุ่มลูกศรเป็นคอร์ด
กด 1 บีทคือโจมตี (ล็อกเป้าให้เอง) กด 3 บีทต่อกันคือคอมโบสกิล เก็บ Sound เพื่อปลดและอัปเกรดคอมโบ
หาทางออกให้ทันเวลา แล้วสู้กับบอส "ผู้กลืนเสียง" เพื่อคืนเสียงให้โลก ใช้เวลาเล่นประมาณ 10-15 นาที

เล่นด้วยคีย์บอร์ดบนคอมเท่านั้น แนะนำให้ใส่หูฟัง
```

## 5. Theme (Edit game > Edit theme)

ใช้ token เดียวกับ UI ในเกม ([ui-design.md](ui-design.md)): พื้นเถ้า `--ash` ตัวหนังสือควัน `--smoke` แสงตะเกียง `--lamp` และหัวข้อเป็น serif แบบเดียวกับ HUD (Cormorant Garamond)

ไฟล์ภาพพร้อมใช้ (ตัดจากภาพเกมจริง):
- Banner: `pitch-media/itch/banner-960x260.png` (Theme > Banner image)
- Background: `pitch-media/itch/background-1920x1080.jpg` (Theme > Background image, ไม่ repeat, ตำแหน่ง center top)

| ช่อง | ค่า |
| --- | --- |
| Background color | `#0d0c0a` |
| Background image | `background-1920x1080.jpg` (Fixed ถ้ามีตัวเลือก) |
| Page background (BG2) | `#14130f` (`--ash`) |
| Page opacity | ประมาณ 92% ให้เห็นฉากด้านหลังจาง ๆ |
| Text color | `#cfc8ba` (`--smoke`) |
| Link color | `#d9a35b` (`--lamp`) |
| Button color | `#d9a35b` (`--lamp`) |
| Button text | `#14130f` (`--ash`) |
| Border color | `#4a463e` (`--fog-deep`) |
| Font (Body) | Lato หรือ sans ที่อ่านง่าย |
| Font (Headings) | Cormorant Garamond (ถ้าไม่มีในรายการ ใช้ Playfair Display / Lora) |
| Title | ซ่อน (Hide title) เพราะ banner มีชื่อเกมแล้ว |
| Content width | 960 px ให้ตรงกับ banner |

### Custom CSS

itch.io เปิดช่อง Custom CSS ให้เฉพาะบัญชีที่ขอสิทธิ์ (ส่งคำขอผ่าน support) ถ้าได้สิทธิ์แล้วค่อยวาง:

```css
.formatted h2, .formatted h3 { color: #d9a35b; letter-spacing: 0.04em; border-bottom: 1px solid #4a463e; padding-bottom: 4px; }
.formatted table { border-collapse: collapse; width: 100%; }
.formatted th, .formatted td { border: 1px solid #4a463e; padding: 6px 10px; }
.formatted th { background: #1d1b16; color: #d9a35b; }
.formatted code { background: #1d1b16; color: #d9a35b; padding: 1px 6px; border-radius: 4px; }
.formatted strong { color: #e6dccb; }
.formatted blockquote { border-left: 3px solid #d9a35b; color: #8a8478; }
.button, .button:hover { box-shadow: 0 0 18px rgba(217,163,91,.35); }
```

## 6. ภาพที่ต้องมี `[ต้องให้คนเติม]`

| รายการ | ขนาด | เนื้อหาที่แนะนำ |
| --- | --- | --- |
| Cover image | 630x500 (ขั้นต่ำ 315x250) | เด็กฮู้ดเหลืองกอดกีตาร์ ตัดกับโลกเทา มีวงสีรอบตัว และคำว่า Last Sound |
| Banner (ถ้าใช้ theme) | 1920x400 | ฉากถนนเทา มีวงสีที่ปาดผ่าน และโลโก้ |
| Screenshot 1 | 16:9 | ถนนรถติดร้างกับวงสีจากกีตาร์ |
| Screenshot 2 | 16:9 | คอมโบสกิลกลอง (วงแดงกระแทกพื้น) |
| Screenshot 3 | 16:9 | ลำเสียงขลุ่ยสีฟ้าทะลุฝูง |
| Screenshot 4 | 16:9 | บอสผู้กลืนเสียงบนเวทีโรงละคร |
| Screenshot 5 | 16:9 | การ์ดอัปเกรดตอนเลเวลอัป |
| GIF (ไม่บังคับ) | ไม่เกิน 3 MB | คอมโบสกิลต่อเนื่อง 5-8 วินาที |

ภาพต้องจับจากเกมจริง ไม่ใช้ภาพที่ AI เจนมาแทนภาพเกม และไม่ใส่สปอยล์ฉากจบ
Cover, banner และไอคอนเป็นงานประกอบหน้า ใช้ภาพ AI ได้ แต่ต้องลงบันทึกใน `ai-logs/` ตามกติกาแข่ง

## 7. Prompt เจนภาพ (Gemini)

ใช้ท้ายทุก prompt (STYLE): `Stylized low-poly 3D game key art, chunky rounded shapes, flat hand-painted colors, soft matte surfaces, thick fog, quiet abandoned atmosphere. The whole world is almost completely desaturated gray; ONLY the boy and the color rings around him are saturated. No text, no logo, no watermark.`

ตัวละครเด็ก (CHILD): `a 10-year-old boy, slightly big head, oversized mustard yellow hoodie (#E8B34A) with the hood down, broken white headphones around his neck with a dangling cut cord, faded blue rolled-up jeans, red canvas sneakers, small backpack, hugging a small old warm-orange acoustic guitar with a cloth strap`

### Cover 630x500 (เจน 5:4 แล้วครอป)
```
CHILD standing at the center of an empty gray ruined city street at dusk, high-angle isometric view from 45 degrees, abandoned cars and broken street lamps fading into thick gray fog. From the guitar, expanding rings of vivid color (warm orange, red, cyan) ripple outward across the gray ground and repaint the asphalt and cars. Faint silhouettes of faceless gray monsters with huge round mouths crawling in from the fog at the edges. Strong focal point on the boy, large empty space at the top for a title. [STYLE]
```

### Banner 1920x400 (เจน 21:9 แล้วครอป)
```
Ultra-wide panoramic banner. Left side: a dark gray silent city street with fog and abandoned cars. A single trail of colored rings (orange, red, cyan) runs from the left to the center, where a small boy in a mustard yellow hoodie with a guitar stands. Right side: a huge silhouette of a half-body giant monster in a tattered black velvet tuxedo with a crown made of bent stage microphones and gold vinyl-record necklaces, faceless with only a vertical mouth slit, towering in the fog on a theater stage, muted dark palette. Keep the center-left calm and empty enough for a title overlay. [STYLE]
```

### ไอคอน/โลโก้เกม 512x512
```
Square game icon: a mustard yellow hooded kid's silhouette with a guitar, at the center of three concentric color rings (orange, red, cyan) on a plain dark gray (#15161A) background. Simple bold shapes, readable at 64 px, centered with margin on all sides. [STYLE]
```

### ภาพประกอบเสริม (ไม่บังคับ แยกกัน 3 รูป สำหรับ Description)
```
Three equal square panels showing the three instrument spirits as cute chibi low-poly characters on a plain light gray background: (1) a living warm-orange acoustic guitar with a happy face and stubby arms, (2) a living red marching snare drum holding two drumsticks, (3) a living honey-brown flute with a light-blue cloth bow. Each has a pale cyan spirit-wisp tail instead of legs. Flat-shaded low-poly, soft even lighting, no text.
```

หมายเหตุ: Gemini มักเขียนตัวอักษรเพี้ยน จึงสั่งห้ามมีข้อความ ใส่ชื่อ Last Sound ทีหลังในโปรแกรมแต่งภาพ ถ้าเด็กหรือบอสไม่ตรงกับโมเดลในเกม ให้แนบภาพเกมจริงเป็น reference แล้วสั่ง "match this character"
