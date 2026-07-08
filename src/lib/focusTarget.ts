// Tiny cross-view relay so any screen can push a "focus this" target
// into the Focus timer. Uses localStorage + a custom event so the timer
// picks it up on mount and while already mounted.

export interface FocusTarget {
  title: string;
  minutes: number;
  source?: "masterplan" | "task" | "manual";
  refId?: string;
  setAt: number;
}

const KEY = "focusly.focus.target";
const EVT = "focusly:focus-target";

export function setFocusTarget(t: Omit<FocusTarget, "setAt">) {
  const payload: FocusTarget = { ...t, setAt: Date.now() };
  try { localStorage.setItem(KEY, JSON.stringify(payload)); } catch {}
  try { window.dispatchEvent(new CustomEvent(EVT, { detail: payload })); } catch {}
}

export function readFocusTarget(): FocusTarget | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const p = JSON.parse(raw) as FocusTarget;
    // ignore stale targets older than 10 min
    if (Date.now() - (p.setAt ?? 0) > 10 * 60 * 1000) return null;
    return p;
  } catch { return null; }
}

export function clearFocusTarget() {
  try { localStorage.removeItem(KEY); } catch {}
}

export function onFocusTarget(cb: (t: FocusTarget) => void) {
  const handler = (e: Event) => cb((e as CustomEvent<FocusTarget>).detail);
  window.addEventListener(EVT, handler);
  return () => window.removeEventListener(EVT, handler);
}
