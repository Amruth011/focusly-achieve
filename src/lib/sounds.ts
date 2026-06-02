// Lightweight Web Audio sound assets — no external files needed.
// Mobile-friendly: tones are short, low volume, and require a user gesture
// to first unlock the AudioContext on iOS Safari.

let ctx: AudioContext | null = null;
let unlocked = false;
let masterGain: GainNode | null = null;

function getCtx(): AudioContext | null {
  try {
    if (!ctx) {
      const AC = (window as any).AudioContext || (window as any).webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      masterGain = ctx.createGain();
      masterGain.gain.value = 1.0;
      masterGain.connect(ctx.destination);
    }
    return ctx;
  } catch {
    return null;
  }
}

/** Call once on a user gesture (click/tap) to unlock audio on iOS. */
export function unlockAudio() {
  const c = getCtx();
  if (!c) return;
  if (c.state === "suspended") c.resume().catch(() => {});
  if (!unlocked) {
    try {
      const o = c.createOscillator();
      const g = c.createGain();
      g.gain.value = 0.0001;
      o.connect(g); g.connect(masterGain || c.destination);
      o.start(); o.stop(c.currentTime + 0.02);
    } catch {}
    unlocked = true;
  }
}

// Auto-unlock on the very first user interaction anywhere in the app.
if (typeof window !== "undefined") {
  const handler = () => {
    unlockAudio();
    window.removeEventListener("pointerdown", handler);
    window.removeEventListener("keydown", handler);
    window.removeEventListener("touchstart", handler);
  };
  window.addEventListener("pointerdown", handler, { passive: true });
  window.addEventListener("keydown", handler);
  window.addEventListener("touchstart", handler, { passive: true });
}

type Tone = { freq: number; dur: number; type?: OscillatorType; delay?: number; vol?: number };

function playSequence(tones: Tone[]) {
  const c = getCtx();
  if (!c) return;
  if (c.state === "suspended") c.resume().catch(() => {});
  const dest = masterGain || c.destination;
  const t0 = c.currentTime + 0.01;
  tones.forEach((t) => {
    const start = t0 + (t.delay ?? 0);
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = t.type ?? "sine";
    o.frequency.value = t.freq;
    o.connect(g); g.connect(dest);
    const v = (t.vol ?? 0.18) * 2.2;
    g.gain.setValueAtTime(0, start);
    g.gain.linearRampToValueAtTime(Math.min(v, 0.6), start + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0005, start + t.dur);
    o.start(start);
    o.stop(start + t.dur + 0.05);
  });
}

/** Soft two-note chime — good for gentle reminders. */
export const playChime = () =>
  playSequence([
    { freq: 880, dur: 0.45 },
    { freq: 1320, dur: 0.55, delay: 0.18 },
  ]);

/** Brighter ding — task due. */
export const playDing = () =>
  playSequence([
    { freq: 1046, dur: 0.5, type: "triangle" },
    { freq: 1568, dur: 0.6, delay: 0.12, type: "triangle" },
  ]);

/** Urgent alert — overdue. */
export const playAlert = () =>
  playSequence([
    { freq: 660, dur: 0.18, type: "square", vol: 0.12 },
    { freq: 880, dur: 0.18, delay: 0.22, type: "square", vol: 0.12 },
    { freq: 660, dur: 0.18, delay: 0.44, type: "square", vol: 0.12 },
  ]);

/** Tick for confirmation. */
export const playTick = () =>
  playSequence([{ freq: 1200, dur: 0.08, type: "triangle", vol: 0.1 }]);

/** Soft pop — nav clicks, toggles, small UI taps. */
export const playPop = () =>
  playSequence([{ freq: 520, dur: 0.06, type: "sine", vol: 0.08 }]);

/** Whoosh — sending a message / agent. */
export const playWhoosh = () =>
  playSequence([
    { freq: 320, dur: 0.18, type: "sine", vol: 0.1 },
    { freq: 780, dur: 0.22, delay: 0.05, type: "sine", vol: 0.1 },
  ]);

/** Swoosh — opening a panel / dialog. */
export const playSwoosh = () =>
  playSequence([
    { freq: 220, dur: 0.22, type: "sine", vol: 0.08 },
    { freq: 540, dur: 0.26, delay: 0.06, type: "sine", vol: 0.08 },
  ]);

/** Soft thud — deletes / removals. */
export const playSwipe = () =>
  playSequence([
    { freq: 380, dur: 0.12, type: "sine", vol: 0.12 },
    { freq: 180, dur: 0.16, delay: 0.05, type: "sine", vol: 0.12 },
  ]);

/** Triumphant success — multi-action completion. */
export const playSuccess = () =>
  playSequence([
    { freq: 784, dur: 0.16, type: "triangle", vol: 0.14 },
    { freq: 988, dur: 0.16, delay: 0.1, type: "triangle", vol: 0.14 },
    { freq: 1318, dur: 0.32, delay: 0.2, type: "triangle", vol: 0.14 },
  ]);
