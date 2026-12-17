# Beat Clock + เปิดเกม 5 วินาที Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** ทำให้จังหวะของเพลงกลายเป็นจังหวะของการต่อสู้ (กดตรงบีทได้โบนัส เสียงลงบีทเสมอ) และให้คนเล่นใหม่ได้กดลูกศร ได้ยินคอร์ด และเห็นมอนโดนตีภายใน 5 วินาทีแรก

**Architecture:** ใช้เพลง `createMusic` ที่ตั้งโน้ตบนนาฬิกา AudioContext อยู่แล้วเป็นแหล่งจังหวะ แล้วห่อด้วยโมดูลบริสุทธิ์ `beatClock.js` (ใส่เวลาเข้าไปเอง เทสต์ได้โดยไม่ต้องมีเสียง) ส่วน combat ได้ตัวคูณจากเกรดตอนกด, audio ใช้ quantize ตอนเล่นเสียง และฉากสอนใช้ slow-mo ของ sim (นาฬิกาเสียงไม่ถูกยืด)

**Tech Stack:** JavaScript (ES modules), three.js, Web Audio API, Vite, Vitest (`npm test`)

**Spec:** `docs/plandetail.md` (Phase 1 + 2, Approach A ที่ผู้ใช้เลือก) และ `docs/keepDetail.md` หัวข้อ 3.1, 3.2

## Global Constraints

- ห้ามใช้ Game Engine เกมเป็น JS บนเบราว์เซอร์ (`docs/rule-doc.md`)
- Approach A: กดตอนไหนก็ตีได้ ตรงบีทได้โบนัส **ห้ามลงโทษการกดไม่ตรง** (ตัวคูณต่ำสุด = 1)
- BPM มาจาก `GROOVE.bpm` (100) ใน `src/config.js` ที่เดียว ห้ามตั้ง BPM ซ้ำที่อื่น
- นาฬิกาจังหวะอิง `AudioContext.currentTime` เท่านั้น ห้ามอิง frame time หรือ sim time
- VFX ใหม่ทำใน three.js และผ่านสกิล `last-sound-vfx-style`
- ข้อความ UI ใหม่เป็นภาษาอังกฤษสั้น ๆ ตามของเดิมใน `tutorialQuest.js` ให้ไอคอนปุ่มนำ
- เก็บ Log ใน `ai-logs/` ทุก session (`node scripts/export-claude-sessions.mjs`)
- ค่าตั้งต้น (ปรับได้จาก playtest แต่ต้องอยู่ใน config ที่เดียว): perfect ±0.07 วิ, good ±0.14 วิ, ตัวคูณ perfect 1.3 / good 1.1 / off 1.0, quantize ทีละ 1/4 บีท, หน่วงเสียงได้ไม่เกิน 0.1 วิ, slow-mo ฉากสอน 0.2

## Review Focus

1. **กดครั้งแรกสุดของเกม**: ปุ่มแรกคือปุ่มที่ปลุก AudioContext (`audio.js` `unlock`) และ `music.start()` ตั้ง `origin = currentTime + 0.1` ดังนั้นตอนกดแรกนาฬิกายังไม่มี origin หรือ origin อยู่ในอนาคต ต้องได้เกรด `'off'` ตัวคูณ 1 ไม่ error และยังได้ยินเสียงคอร์ด → เทสต์ใน Task 1 (`grade` ก่อน origin)
2. **หยุดเกม / สลับแท็บ**: `music.update(paused)` เก็บตำแหน่งกริดไว้ นาฬิกาต้องไม่ต้องรีเซ็ต origin ใหม่ ไม่งั้นบีทหลังกลับมาจะเลื่อน → เทสต์ใน Task 1 (เวลาไกลจาก origin หลายพันบีทยังตัดสินถูก)
3. **slow-mo กับ hit-stop**: ยืดแค่ sim (`worldDt`) ไม่ยืดนาฬิกาเสียง แต่ `attackTimer` เดินด้วย sim time จึงช้าลง 5 เท่าใน slow-mo → ฉากบีทแรกต้องปล่อย slow-mo ทันทีที่กด (Task 8)
4. **กดค้าง / กดระหว่าง cooldown**: `held` และ `queued` ไม่ใช่การกดใหม่ ต้องได้ตัวคูณ 1 เสมอ (กดค้างแล้วได้ perfect ฟรีไม่ได้) → เทสต์ใน Task 3
5. **เสียงช้ากว่ามือ**: quantize ห้ามหน่วงเกิน 0.1 วิ ถ้าบีทถัดไปไกลกว่านั้นให้เล่นทันที → เทสต์ใน Task 1 (`quantizeDelay`)

---

## File Structure

| ไฟล์ | หน้าที่ | สถานะ |
| --- | --- | --- |
| `src/audio/beatClock.js` | คณิตของบีทล้วน ๆ: ตำแหน่งบีท, เกรด, quantize | สร้าง |
| `src/config.js` | เพิ่ม `RHYTHM`, `TUTORIAL_OPENING` | แก้ |
| `src/audio/music.js` | `pulse` ให้มีกลองเบา ๆ ตอน 0 Hits, export `stageFor` | แก้ |
| `src/audio/audio.js` | สร้าง beatClock จาก `music.origin`, quantize เสียงตี/คอมโบ, เปิด API `beat` | แก้ |
| `src/combat/combat.js` | รับ `rhythm` แล้วคูณดาเมจตามเกรดตอนกด, ส่ง `grade` ใน event | แก้ |
| `src/core/slowmo.js` | time scale ของ sim แบบ hold + ramp กลับ | สร้าง |
| `src/ui/beatPulse.js` | ตัวบอกบีทบนจอ + ป้าย Perfect/Good | สร้าง |
| `src/world/tutorialQuest.js` | ขั้นใหม่ `firstBeat`, `bar` | แก้ |
| `src/world/tutorial.js` | hook `focus` / `release`, ไอคอนลูกศรเต้นตามบีท | แก้ |
| `src/fx/tutorialFence.js` | รั้วแสงกระพริบตามบีท | แก้ |
| `src/main.js` | ต่อสายทั้งหมด (จุดเล็ก ๆ) | แก้ |
| `tests/beatClock.test.js`, `tests/slowmo.test.js`, `tests/music.test.js` | เทสต์ใหม่ | สร้าง |
| `tests/tutorialQuest.test.js` | อัปเดตตามขั้นใหม่ | แก้ |

---

### Task 0: เปิด Quest และเคลียร์ไฟล์ชนกัน

**Files:** Create `Context/quests/Q-20261217-beat-clock.md`

- [ ] **Step 1:** ตรวจ Quest ที่ยัง active และไฟล์ที่ทับกับแผนนี้ (ตรวจแล้วเมื่อ 20:09): `Q-20261217-tutorial` (active) ถือ `tutorialQuest.js`, `tutorial.js`, `tutorialFence.js`, `main.js` / `Q-20261216-skills-miniboss` (active) ถือ `src/combat/`, `src/audio/audio.js`, `src/config.js`, `src/main.js` / `Q-20261217-boss-fight` (active) ถือ `src/main.js`, `src/ui/hud.js`
- [ ] **Step 2:** ถามผู้ใช้ว่าจะรับช่วงหรือปิด Quest ที่ชนก่อน (กติกา: รับช่วงเมื่อผู้ใช้สั่งเท่านั้น) ตอนเขียนแผนนี้ `src/main.js` กับ `src/ui/hud.js` ยังมีงานที่ไม่ได้ commit จาก session อื่น ต้อง commit หรือรวมก่อนเริ่ม Task 2
- [ ] **Step 3:** สร้างไฟล์ Quest ตามแม่แบบใน `Context/Agent-Handoff.md` ใส่ Files ตามตาราง File Structure ด้านบน
- [ ] **Step 4:** แตก branch `beat-clock` จาก `main`

---

### Task 1: `beatClock.js` (แกนกลาง)

**Files:**
- Modify: `src/config.js` (เพิ่ม `RHYTHM` ใต้ `GROOVE`)
- Create: `src/audio/beatClock.js`
- Test: `tests/beatClock.test.js`

**Interfaces:**
- Produces:
  - `RHYTHM = { perfect: 0.07, good: 0.14, mult: { perfect: 1.3, good: 1.1, off: 1 }, quantize: 0.25, maxDelay: 0.1, offset: 0 }`
  - `createBeatClock({ bpm = GROOVE.bpm, cfg = RHYTHM } = {})` คืนค่า:
    - `setOrigin(t: number|null): void`, `get origin(): number|null`, `get beatLen(): number`
    - `beatAt(t): number` จำนวนบีท (ทศนิยม) นับจาก origin, คืน `NaN` ถ้ายังไม่มี origin
    - `offsetToNearest(t): number` วินาทีถึงบีทที่ใกล้สุด (ลบ = กดก่อนบีท) หลังลบ `cfg.offset`
    - `grade(t): 'perfect'|'good'|'off'`
    - `mult(grade): number`
    - `barPos(t): 0|1|2|3` บีทที่เท่าไรในห้อง
    - `quantizeDelay(t): number` วินาทีที่ต้องหน่วงเสียงให้ลงกริด 1/4 บีทถัดไป, 0 ถ้าเกิน `maxDelay` หรือไม่มี origin

- [ ] **Step 1: เขียนเทสต์ที่ fail**

```js
import { describe, it, expect } from 'vitest';
import { createBeatClock } from '../src/audio/beatClock.js';

const cfg = { perfect: 0.07, good: 0.14, mult: { perfect: 1.3, good: 1.1, off: 1 }, quantize: 0.25, maxDelay: 0.1, offset: 0 };
const clock = (origin = 10) => { const c = createBeatClock({ bpm: 100, cfg }); c.setOrigin(origin); return c; };
// 100 BPM → beatLen 0.6 s

describe('beatClock', () => {
  it('counts beats from the origin', () => {
    const c = clock();
    expect(c.beatLen).toBeCloseTo(0.6);
    expect(c.beatAt(10 + 1.2)).toBeCloseTo(2);
    expect(c.barPos(10 + 0.6 * 5)).toBe(1);
  });

  it('grades by distance to the nearest beat, early or late', () => {
    const c = clock();
    expect(c.grade(10 + 0.6 * 3 + 0.05)).toBe('perfect');
    expect(c.grade(10 + 0.6 * 3 - 0.05)).toBe('perfect');
    expect(c.grade(10 + 0.6 * 3 + 0.12)).toBe('good');
    expect(c.grade(10 + 0.6 * 3 + 0.3)).toBe('off');
    expect(c.mult('off')).toBe(1);
  });

  it('is "off" (never throws) before the music has an origin', () => {
    const c = createBeatClock({ bpm: 100, cfg });
    expect(c.grade(0.05)).toBe('off');
    expect(c.quantizeDelay(0.05)).toBe(0);
  });

  it('stays exact thousands of beats later (pause keeps the grid)', () => {
    const c = clock();
    expect(c.grade(10 + 0.6 * 5000 + 0.01)).toBe('perfect');
  });

  it('quantizes to the next 1/4 beat, but never delays more than maxDelay', () => {
    const c = clock();
    expect(c.quantizeDelay(10 + 0.1)).toBeCloseTo(0.05); // next 16th at 0.15
    expect(c.quantizeDelay(10 + 0.15)).toBe(0);
  });

  it('applies the latency offset before grading', () => {
    const c = createBeatClock({ bpm: 100, cfg: { ...cfg, offset: 0.1 } });
    c.setOrigin(10);
    expect(c.grade(10 + 0.6 + 0.1)).toBe('perfect');
  });
});
```

- [ ] **Step 2:** `npx vitest run tests/beatClock.test.js` → FAIL (ไม่มีโมดูล)
- [ ] **Step 3:** เขียน `src/audio/beatClock.js` ตาม Interfaces ไม่มี DOM ไม่มี AudioContext คำนวณด้วย `Math.round` / `Math.ceil` บน `(t - offset - origin) / beatLen` เทียบ `Math.abs` กับ `cfg.perfect` / `cfg.good` (ขอบรวม `<=`) quantize ใช้ step = `beatLen * cfg.quantize` ถ้าอยู่บนกริดพอดี (ต่างไม่เกิน 1e-6) คืน 0
- [ ] **Step 4:** `npx vitest run tests/beatClock.test.js` → PASS
- [ ] **Step 5:** `git add src/audio/beatClock.js src/config.js tests/beatClock.test.js && git commit -m "beat clock: grade presses against the music grid"`

---

### Task 2: audio เปิดนาฬิกาให้ทั้งเกม + quantize เสียง + pulse

**Files:**
- Modify: `src/audio/music.js`, `src/audio/audio.js`
- Test: `tests/music.test.js`

**Interfaces:**
- Consumes: `createBeatClock` (Task 1)
- Produces:
  - `music.js`: `export function stageFor(hits: number, pulse: boolean): number` (0 Hits + pulse → 1, ที่เหลือเหมือนสูตรเดิมใน `setHits`), `music.setPulse(on: boolean)`
  - `audio.js` (object ที่ `createAudio` คืน): `audio.beat` (ตัว beatClock, origin ถูกตั้งจาก `music.start()` ใน `ensureContext`), `audio.now(): number` (`ctx?.currentTime ?? 0`), `audio.setPulse(on)`

- [ ] **Step 1: เทสต์ที่ fail** `tests/music.test.js`

```js
import { describe, it, expect } from 'vitest';
import { stageFor } from '../src/audio/music.js';

describe('music stage', () => {
  it('is silent at 0 Hits unless the pulse is on', () => {
    expect(stageFor(0, false)).toBe(0);
    expect(stageFor(0, true)).toBe(1);
  });
  it('keeps the old layer curve once there is a streak', () => {
    expect(stageFor(1, false)).toBe(1);
    expect(stageFor(6, true)).toBe(3);
    expect(stageFor(99, false)).toBe(9);
  });
});
```

- [ ] **Step 2:** `npx vitest run tests/music.test.js` → FAIL
- [ ] **Step 3:** ใน `music.js` แยกสูตร stage ใน `setHits` ออกมาเป็น `stageFor`; เพิ่มตัวแปร `pulse` และ `setPulse` ที่คำนวณ stage/amp ใหม่ ตอน pulse กับ 0 Hits ให้ `amp = 0.18` (เบากว่า 1 Hit) แล้ว `note()` ใช้ stage นั้น
- [ ] **Step 4:** `npx vitest run tests/music.test.js` → PASS
- [ ] **Step 5:** ใน `audio.js`: สร้าง `const beat = createBeatClock()` ตอนสร้าง audio, ใน `ensureContext` หลัง `music.start()` เรียก `beat.setOrigin(music.origin)`; ใน handler `'attack'` เมื่อ `kind === 'press'` ส่ง `when: beat.quantizeDelay(ctx.currentTime)` (รวมกับ flam เดิมด้วยการบวก), `held` / `queued` ไม่ quantize; ใน `comboLayers` ที่ไม่ใช่ repeat quantize เช่นกัน; คืน `beat`, `now`, `setPulse` ใน object
- [ ] **Step 6:** `npm test` → PASS ทั้งหมด (ของเดิมต้องไม่แตก)
- [ ] **Step 7:** เปิด preview (`npm run dev`) กดลูกศรรัว ๆ ฟังว่าเสียงยังตอบทันมือ (หน่วงสูงสุด 0.1 วิ) และไม่มี error ใน console
- [ ] **Step 8:** commit `"audio: expose the beat clock, quantize strikes, tutorial pulse"`

---

### Task 3: combat คูณดาเมจตามเกรดตอนกด

**Files:**
- Modify: `src/combat/combat.js`, `src/main.js` (ส่ง `rhythm` เข้า `createCombat` บรรทัดเดียว)
- Test: `tests/rhythmGrade.test.js`

**Interfaces:**
- Consumes: `audio.beat`, `audio.now()` (Task 2)
- Produces:
  - `createCombat({ ..., rhythm = null })` โดย `rhythm` = `{ grade(): 'perfect'|'good'|'off', mult(g): number }` (null → ถือว่า `'off'` ทุกครั้ง)
  - `export function pressGrade(rhythm, kind): 'perfect'|'good'|'off'` ใน `combat.js` (`kind !== 'press'` หรือไม่มี rhythm → `'off'`)
  - event `'beat'` และ `'attack'` และ `'cast'` มีฟิลด์ `grade` เพิ่ม; `'hit'` มี `grade` ของการกดที่ปล่อยท่านั้น
- spec ของท่าที่ยิงออกไปมี `rhythm: number` ติดไป แล้ว `hit()` คูณ `spec.rhythm ?? 1` เข้ากับ `damageMult() * dome` (กระสุนที่โดนทีหลังยังใช้เกรดตอนกด)

- [ ] **Step 1: เทสต์ที่ fail**

```js
import { describe, it, expect } from 'vitest';
import { pressGrade } from '../src/combat/combat.js';

const rhythm = { grade: () => 'perfect', mult: (g) => ({ perfect: 1.3, good: 1.1, off: 1 })[g] };

describe('pressGrade', () => {
  it('only a fresh press can earn a grade', () => {
    expect(pressGrade(rhythm, 'press')).toBe('perfect');
    expect(pressGrade(rhythm, 'held')).toBe('off');
    expect(pressGrade(rhythm, 'queued')).toBe('off');
  });
  it('no rhythm wired → off', () => {
    expect(pressGrade(null, 'press')).toBe('off');
  });
});
```

- [ ] **Step 2:** `npx vitest run tests/rhythmGrade.test.js` → FAIL
- [ ] **Step 3:** เพิ่ม `pressGrade` และ `rhythm` ใน `combat.js`; ใน `beat(chord)` คำนวณเกรดครั้งเดียวตอนกด ส่งต่อให้ `normalAttack(chord, 'press', grade)` และ `fireCombo(..., grade)`; `queued` เก็บเกรด `'off'` (คือกดระหว่าง cooldown แล้วยิงทีหลัง ไม่ตรงจังหวะที่ยิงจริง)
- [ ] **Step 4:** ใน `main.js` ส่ง `rhythm: { grade: () => audio.beat.grade(audio.now()), mult: (g) => audio.beat.mult(g) }`
- [ ] **Step 5:** `npm test` → PASS
- [ ] **Step 6:** commit `"combat: on-beat presses hit harder (never punish off-beat)"`

---

### Task 4: เห็นบีทบนจอ (`beatPulse.js`)

**Files:**
- Create: `src/ui/beatPulse.js`
- Modify: `src/main.js` (สร้าง + `update` ต่อเฟรม + ฟัง `'beat'`), `src/style.css` (คลาสใหม่ท้ายไฟล์)

**Interfaces:**
- Consumes: `audio.beat`, `audio.now()`, event `'beat'` มี `grade`
- Produces: `createBeatPulse({ root, beat, now }) → { update(), flash(grade), setVisible(on) }`

- [ ] **Step 1:** DOM element `#beat-pulse` วงเล็ก 4 จุด (1-2-3-4) เหนือรายการคอมโบมุมขวาล่าง จุดของ `barPos` ปัจจุบันสว่าง ขยายแล้วหดภายใน 0.15 วิหลังบีท (ใช้ `beatAt` เศษทศนิยม) ไม่ใช้ `setInterval`
- [ ] **Step 2:** `flash(grade)`: `'perfect'` ขึ้นคำว่า `PERFECT` สีทอง, `'good'` ขึ้น `GOOD` สีขาว, `'off'` ไม่ขึ้นอะไร (ไม่ประจาน)
- [ ] **Step 3:** เคารพ `settings.shake` ปิดอยู่ = ไม่ขยาย แค่เปลี่ยนสี (reduced motion)
- [ ] **Step 4:** ตรวจใน preview: จุดเต้นตรงกับกลอง (เปิด pulse ด้วย `audio.setPulse(true)` ใน console) และกดตรงบีทขึ้น PERFECT; screenshot เก็บไว้
- [ ] **Step 5:** commit `"ui: visible beat and on-beat labels"`

**ผลที่ต้องได้หลัง Task 1-4 (เช็ก Phase 1 จาก keepDetail 3.2):** อัดคลิป 15 วิ ปิดจอฟัง ต้องฟังออกว่าเป็นเพลงมีจังหวะ เทียบกับคลิป baseline

---

### Task 5: slow-mo ของ sim (`slowmo.js`)

**Files:**
- Modify: `src/config.js` (เพิ่ม `TUTORIAL_OPENING`)
- Create: `src/core/slowmo.js`
- Modify: `src/main.js` (`const worldDt = frameDt * slowmo.update(frameDt)`)
- Test: `tests/slowmo.test.js`

**Interfaces:**
- Produces:
  - `TUTORIAL_OPENING = { slowmo: 0.2, releaseTime: 0.15, zoom: 1.6, focusLerp: 6, barEnemies: 4 }`
  - `createSlowmo() → { hold(scale: number): void, release(rampTime: number): void, update(realDt: number): number, get scale(): number }` คืน scale ปัจจุบัน (1 = ปกติ) ramp ใช้เวลาจริง ไม่ใช่เวลา sim

- [ ] **Step 1: เทสต์ที่ fail**

```js
import { describe, it, expect } from 'vitest';
import { createSlowmo } from '../src/core/slowmo.js';

describe('slowmo', () => {
  it('holds a scale until released, then ramps back in real time', () => {
    const s = createSlowmo();
    s.hold(0.2);
    expect(s.update(1)).toBeCloseTo(0.2);
    s.release(0.2);
    expect(s.update(0.1)).toBeCloseTo(0.6);
    expect(s.update(0.1)).toBeCloseTo(1);
    expect(s.update(5)).toBe(1);
  });
  it('is 1 by default', () => {
    expect(createSlowmo().update(0.016)).toBe(1);
  });
});
```

- [ ] **Step 2:** `npx vitest run tests/slowmo.test.js` → FAIL
- [ ] **Step 3:** เขียน `slowmo.js` (ramp เชิงเส้นจาก scale ตอนปล่อยไป 1)
- [ ] **Step 4:** PASS แล้วต่อสายใน `main.js` บรรทัด `const worldDt = frameDt;` → คูณ scale (นาฬิกาเสียงไม่โดน เพราะอิง `ctx.currentTime`)
- [ ] **Step 5:** `npm test` → PASS, commit `"core: sim slow-mo with real-time release"`

---

### Task 6: ขั้นสอนใหม่ `firstBeat` และ `bar`

**Files:**
- Modify: `src/world/tutorialQuest.js`
- Test: `tests/tutorialQuest.test.js`

**Interfaces:**
- Consumes: event `'attack'` (`{ chord, kind, grade }`), `'kill'`
- Produces:
  - `STEPS = ['firstBeat', 'bar', 'dash', 'skillCard', 'combo', 'instCard', 'switch']` (ตัด `'move'` เดินได้ตั้งแต่แรกโดยไม่ต้องสอน, `'fight'` ถูกแทนด้วย `'bar'`)
  - hooks ใหม่: `focus(enemy)` (เข้าโหมดบีทแรก), `release()` (ออก) นอกนั้นเหมือนเดิม
  - `firstBeat`: spawn 1 แล้ว `hooks.focus(enemy)`; จบเมื่อมี `'attack'` kind `'press'` ครั้งแรก → `hooks.release()` แล้วไป `bar` (ไม่ต้องรอฆ่า)
  - `bar`: spawn `TUTORIAL_OPENING.barEnemies` (4); จบเมื่อฆ่าครบ 4 → `dash`
  - `text`: `firstBeat` → `'Press ↑'`, `bar` → `` `Play the beat: ↑ → ↓ ← ${kills}/4` ``, `dash` → `'Dash: Shift'`

- [ ] **Step 1: แก้/เพิ่มเทสต์ให้ fail**

```js
it('starts on the first beat: one monster, focused, and one press moves on', () => {
  const t = setup();
  t.quest.start();
  expect(t.quest.step).toBe('firstBeat');
  expect(t.calls.spawn).toEqual([1]);
  expect(t.calls.focus).toBe(1);
  t.events.emit('attack', { chord: 'C', kind: 'held' });
  expect(t.quest.step).toBe('firstBeat'); // holding is not a press
  t.events.emit('attack', { chord: 'C', kind: 'press' });
  expect(t.calls.release).toBe(1);
  expect(t.quest.step).toBe('bar');
  expect(t.calls.spawn).toEqual([1, 4]);
});

it('the bar ends after 4 kills of its own monsters', () => {
  const t = setup();
  playTo(t, 'bar');
  t.killAll(t.spawned.slice(-4));
  expect(t.quest.step).toBe('dash');
});
```

(เพิ่ม `focus` / `release` ใน `setup()` ให้นับ `calls.focus` / `calls.release`, ลบเทสต์ของขั้น `move` และ `fight` แล้วแก้ `playTo` ให้เดินผ่านขั้นใหม่)

- [ ] **Step 2:** `npx vitest run tests/tutorialQuest.test.js` → FAIL
- [ ] **Step 3:** แก้ `tutorialQuest.js` ตาม Interfaces ฟัง `'attack'` ใน `start()` เพิ่มใน `offs`; `stop()` ต้องเรียก `hooks.release?.()` ถ้ายังอยู่ใน `firstBeat` (กันจอค้าง slow-mo ตอนรีสตาร์ท)
- [ ] **Step 4:** PASS แล้ว commit `"tutorial: open on the first beat, then a 4-beat bar"`

---

### Task 7: ฉากบีทแรก (กล้อง + slow-mo + ลูกศรเต้น)

**Files:**
- Modify: `src/world/tutorial.js`, `src/main.js`, `src/style.css`

**Interfaces:**
- Consumes: `createSlowmo` (Task 5), hooks `focus` / `release` (Task 6), `audio.beat` (Task 2), `TUTORIAL_OPENING`
- Produces: `createTutorial({ ..., slowmo, beat, now, setFocusCam })` โดย `setFocusCam(cam | null)` และ `cam = { target: {x,z}, zoom, lerp }` แบบเดียวกับ `boss.camera` ที่ `iso.follow` รับอยู่แล้ว

- [ ] **Step 1:** `focus(enemy)`: รอให้มอนเดินเข้าระยะตี (ระยะของท่าลูกศรขึ้น) แล้ว `slowmo.hold(0.2)` + `setFocusCam({ target: กึ่งกลางเด็กกับมอน, zoom: 1.6, lerp: 6 })` + `audio.setPulse(true)`
- [ ] **Step 2:** แสดงไอคอน `↑` ขนาดใหญ่ใน `.tut-keys` ขยายตาม `beat.beatAt(now())` (ไม่มีข้อความยาว)
- [ ] **Step 3:** `release()`: `slowmo.release(0.15)` + `setFocusCam(null)` เสียงคอร์ดกับ hit-stop เดิมใน `main.js` ทำงานเอง
- [ ] **Step 4:** ใน `main.js` ให้ `iso.follow` ใช้ `boss?.camera ?? focusCam` (ฉากสอนไม่มีบอส จึงไม่ชนกัน)
- [ ] **Step 5:** ตรวจใน preview `?tut` จับเวลาจากเริ่มควบคุมได้ถึงตีครั้งแรก ต้องไม่เกิน 5 วิ; ตรวจ console ไม่มี error; screenshot ตอน slow-mo
- [ ] **Step 6:** commit `"tutorial: first beat in slow motion with a camera push-in"`

---

### Task 8: ห้องดนตรีแรก (รั้วแสงเต้นตามบีท)

**Files:**
- Modify: `src/fx/tutorialFence.js`, `src/world/tutorial.js`
- Test: `tests/tutorialFence.test.js`

**Interfaces:**
- Consumes: `beat.beatAt`, `beat.barPos`
- Produces: `fence.setBeat(phase: number, barPos: 0|1|2|3): void` ความสว่างของรั้วตาม `phase` (0..1 หลังบีท) และไฟ 4 ส่วนของรั้วสว่างตาม `barPos`; `export function pulseAt(phase: number): number` (1 ที่ phase 0 ลดลงถึง 0.35 ที่ phase 0.5 ขึ้นไป)

- [ ] **Step 1: เทสต์ที่ fail** ใน `tests/tutorialFence.test.js`

```js
import { pulseAt } from '../src/fx/tutorialFence.js';
it('the fence flashes on the beat and settles before the next one', () => {
  expect(pulseAt(0)).toBe(1);
  expect(pulseAt(0.5)).toBeCloseTo(0.35);
  expect(pulseAt(0.9)).toBeCloseTo(0.35);
});
```

- [ ] **Step 2:** FAIL → เขียน `pulseAt` + `setBeat` → PASS
- [ ] **Step 3:** ขั้น `bar` ใน `tutorial.js` เรียก `fence.setBeat` ทุกเฟรม; `.tut-keys` แสดง `↑ → ↓ ←` และไฮไลต์ตัวตาม `barPos` (กดตามนี้ได้ C-G-Am-F)
- [ ] **Step 4:** หลังขั้น `bar` จบ `audio.setPulse(false)` (เพลงกลับไปเงียบจนมี Hits ตามเดิม)
- [ ] **Step 5:** ตรวจใน preview + `npm test` → PASS, commit `"tutorial: the first bar lights the fence on the beat"`

---

### Task 9: ตรวจรับรวม (verification)

- [ ] `npm test` ทั้งหมด PASS (บันทึกจำนวนเทสต์จริงลง Quest)
- [ ] `npm run build` ผ่าน
- [ ] Preview: เล่นตั้งแต่ title → ฉากสอน → stage1 ไม่มี error ใน console, pause/resume แล้วจุดบีทยังตรงกับกลอง
- [ ] Playtest คนที่ไม่เคยเล่น (เช็กจาก keepDetail 3.1): ตีครั้งแรก ≤ 5 วิ / หลัง 30 วิ ตอบได้ว่า "กดลูกศรเป็นจังหวะเพื่อตี" [ต้องให้คนทำ AI ทำแทนไม่ได้]
- [ ] คลิป 15 วิ ฟังอย่างเดียวออกว่าเป็นเพลง (keepDetail 3.2) [ต้องให้คนตัดสิน]
- [ ] อัปเดต `docs/plandetail.md` Phase 1-2 เป็นเสร็จ, Quest เป็น `ready-to-close`, export log

---

## สิ่งที่แผนนี้ตั้งใจไม่ทำ (อยู่เฟสหลัง)

- ตัวเลขดาเมจ 3 ระดับและคริติคอลจบคอมโบ (Phase 3) แผนนี้ส่ง `grade` ใน event `'hit'` ไว้ให้แล้ว
- เมนูปรับ latency offset (มี `RHYTHM.offset` ใน config ก่อน เมนูทำทีหลัง)
- คอมโบ 4 บีทเต็มห้อง (ยังเป็น 3 บีทตามระบบเดิม)
