import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Play, Pause, RotateCcw, Coffee, Brain, Target as TargetIcon, X, Timer, Infinity as InfinityIcon, Square, Trash2 } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { cn } from "@/lib/utils";
import { clearFocusTarget, onFocusTarget, readFocusTarget, type FocusTarget } from "@/lib/focusTarget";
import { toast } from "@/hooks/use-toast";

type Mode = "focus" | "break";
type Clock = "timer" | "stopwatch";

const PRESETS: { mode: Mode; label: string; mins: number; icon: typeof Brain }[] = [
  { mode: "focus", label: "Focus 25", mins: 25, icon: Brain },
  { mode: "focus", label: "Deep 50", mins: 50, icon: Brain },
  { mode: "focus", label: "Course 4h", mins: 240, icon: Brain },
  { mode: "focus", label: "Marathon 8h", mins: 480, icon: Brain },
  { mode: "break", label: "Break 5", mins: 5, icon: Coffee },
  { mode: "break", label: "Long break 15", mins: 15, icon: Coffee },
];

const todayKey = () => new Date().toISOString().slice(0, 10);

interface Stats {
  date: string;
  minutes: number;
  sessions: number;
  totalMinutes: number;
  totalSessions: number;
}

interface LogEntry {
  id: string;
  label: string;
  minutes: number;
  date: string;
  at: number;
  kind: Clock;
}

const loadStats = (uid: string): Stats => {
  try {
    const raw = localStorage.getItem(`focusly.focus.${uid}`);
    if (!raw) throw 0;
    const s = JSON.parse(raw) as Stats;
    if (s.date !== todayKey()) return { ...s, date: todayKey(), minutes: 0, sessions: 0 };
    return s;
  } catch {
    return { date: todayKey(), minutes: 0, sessions: 0, totalMinutes: 0, totalSessions: 0 };
  }
};

const loadLog = (uid: string): LogEntry[] => {
  try {
    const raw = localStorage.getItem(`focusly.focus.log.${uid}`);
    return raw ? (JSON.parse(raw) as LogEntry[]) : [];
  } catch { return []; }
};

const fmtDur = (secs: number) => {
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = secs % 60;
  return h > 0
    ? `${String(h)}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`
    : `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
};

const prettyMins = (m: number) => (m >= 60 ? `${Math.floor(m / 60)}h ${m % 60 ? `${m % 60}m` : ""}`.trim() : `${m}m`);

interface Session {
  mins: number;
  mode: Mode;
  clock: Clock;
  label: string;
  baseSecs: number;
  startTs: number | null;
}

const SESSION_KEY = "focusly.focus.session";
const DEFAULT_SESSION: Session = { mins: 25, mode: "focus", clock: "timer", label: "", baseSecs: 0, startTs: null };

const loadSession = (): Session => {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return DEFAULT_SESSION;
    const s = JSON.parse(raw) as Partial<Session>;
    return { ...DEFAULT_SESSION, ...s };
  } catch { return DEFAULT_SESSION; }
};

const saveSession = (s: Session) => {
  try { localStorage.setItem(SESSION_KEY, JSON.stringify(s)); } catch {}
};

export function FocusView() {
  const { user } = useAuth();
  const uid = user?.id || "anon";
  const [session, setSession] = useState<Session>(() => loadSession());
  const { mins, mode, clock, label, baseSecs, startTs } = session;
  const running = startTs !== null;
  const [customH, setCustomH] = useState("");
  const [customM, setCustomM] = useState("");
  const [tick, setTick] = useState(0);
  const [stats, setStats] = useState<Stats>(() => loadStats(uid));
  const [log, setLog] = useState<LogEntry[]>(() => loadLog(uid));
  const [target, setTarget] = useState<FocusTarget | null>(() => readFocusTarget());
  const intRef = useRef<number | null>(null);

  const update = (patch: Partial<Session>) =>
    setSession(prev => { const next = { ...prev, ...patch }; saveSession(next); return next; });

  useEffect(() => { setStats(loadStats(uid)); setLog(loadLog(uid)); }, [uid]);

  const persistStats = (add: number) => {
    setStats(prev => {
      const base = prev.date === todayKey() ? prev : { ...prev, date: todayKey(), minutes: 0, sessions: 0 };
      const next: Stats = {
        ...base,
        minutes: base.minutes + add,
        sessions: base.sessions + 1,
        totalMinutes: base.totalMinutes + add,
        totalSessions: base.totalSessions + 1,
      };
      try { localStorage.setItem(`focusly.focus.${uid}`, JSON.stringify(next)); } catch {}
      return next;
    });
  };

  const persistLog = (entry: LogEntry) => {
    setLog(prev => {
      const next = [entry, ...prev].slice(0, 30);
      try { localStorage.setItem(`focusly.focus.log.${uid}`, JSON.stringify(next)); } catch {}
      return next;
    });
  };

  const chime = () => {
    try {
      const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
      const o = ctx.createOscillator(); const g = ctx.createGain();
      o.connect(g); g.connect(ctx.destination);
      o.type = "sine"; o.frequency.value = 660;
      g.gain.setValueAtTime(0, ctx.currentTime);
      g.gain.linearRampToValueAtTime(0.18, ctx.currentTime + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.6);
      o.start(); o.stop(ctx.currentTime + 0.6);
    } catch {}
  };

  const adopt = (t: FocusTarget) => {
    setTarget(t);
    const m = Math.max(1, Math.min(720, Math.round(t.minutes || 25)));
    update({ mode: "focus", clock: "timer", label: t.title || "", mins: m, baseSecs: 0, startTs: Date.now() });
    clearFocusTarget();
  };

  useEffect(() => {
    const initial = readFocusTarget();
    if (initial) adopt(initial);
    return onFocusTarget(adopt);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // wall-clock ticker: survives tab refresh/close because elapsed is derived from timestamps
  useEffect(() => {
    if (!running) return;
    intRef.current = window.setInterval(() => setTick(t => t + 1), 250);
    return () => { if (intRef.current) window.clearInterval(intRef.current); };
  }, [running]);

  const rawElapsed = baseSecs + (startTs !== null ? Math.floor((Date.now() - startTs) / 1000) : 0);
  const totalSecs = mins * 60;
  const elapsed = clock === "timer" ? Math.min(rawElapsed, totalSecs) : rawElapsed;
  const remaining = Math.max(0, totalSecs - elapsed);

  // auto-complete a finished timer (works even if it elapsed while the tab was closed)
  useEffect(() => {
    if (clock !== "timer" || !running || remaining > 0) return;
    update({ baseSecs: totalSecs, startTs: null });
    if (mode === "focus") {
      persistStats(mins);
      persistLog({ id: crypto.randomUUID(), label: label.trim() || "Focus session", minutes: mins, date: todayKey(), at: Date.now(), kind: "timer" });
      chime();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remaining, running, clock, tick]);

  const displaySecs = clock === "timer" ? remaining : elapsed;
  const pct = clock === "timer" ? (totalSecs > 0 ? elapsed / totalSecs : 0) : (elapsed % 3600) / 3600;

  const choose = (p: typeof PRESETS[number]) => {
    update({ mode: p.mode, mins: p.mins, clock: "timer", baseSecs: 0, startTs: null });
    setCustomH(String(Math.floor(p.mins / 60) || "")); setCustomM(String(p.mins % 60 || ""));
  };

  const applyCustom = () => {
    const total = (parseInt(customH || "0", 10) || 0) * 60 + (parseInt(customM || "0", 10) || 0);
    if (!total) { toast({ title: "Enter a duration", description: "Add hours and/or minutes first." }); return; }
    const m = Math.max(1, Math.min(720, total));
    update({ mode: "focus", clock: "timer", mins: m, baseSecs: 0, startTs: null });
    toast({ title: `Set to ${prettyMins(m)}`, description: label.trim() ? `For “${label.trim()}”` : undefined });
  };

  const toggleRun = () => {
    if (running) update({ baseSecs: rawElapsed, startTs: null });
    else update({ startTs: Date.now() });
  };

  const reset = () => update({ baseSecs: 0, startTs: null });

  const stopAndLog = () => {
    const done = Math.round(elapsed / 60);
    update({ baseSecs: 0, startTs: null });
    if (done < 1) { toast({ title: "Nothing to log", description: "Less than a minute tracked." }); return; }
    persistStats(done);
    persistLog({ id: crypto.randomUUID(), label: label.trim() || "Focus session", minutes: done, date: todayKey(), at: Date.now(), kind: clock });
    chime();
    toast({ title: `Logged ${prettyMins(done)}`, description: label.trim() || "Focus session" });
  };

  const removeLog = (id: string) => {
    setLog(prev => {
      const next = prev.filter(l => l.id !== id);
      try { localStorage.setItem(`focusly.focus.log.${uid}`, JSON.stringify(next)); } catch {}
      return next;
    });
  };

  const R = 110, C = 2 * Math.PI * R;

  return (
    <div className="animate-fade-in space-y-6">
      <div className="rounded-2xl border border-border bg-card shadow-soft p-6 md:p-10 gradient-hero">
        {target && (
          <div className="mb-5 flex items-center justify-between gap-2 rounded-xl border border-primary/40 bg-primary/10 px-3 py-2 text-sm">
            <div className="flex items-center gap-2 min-w-0">
              <TargetIcon className="w-4 h-4 text-primary shrink-0" />
              <span className="text-muted-foreground text-xs">Focusing on</span>
              <span className="font-medium truncate">{target.title}</span>
            </div>
            <button onClick={() => setTarget(null)} className="p-1 rounded-md hover:bg-background/60" aria-label="Clear focus target">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Session name */}
        <div className="max-w-xl mx-auto mb-4">
          <label htmlFor="focus-label" className="text-[11px] uppercase tracking-widest text-muted-foreground">What are you working on?</label>
          <Input id="focus-label" value={label} onChange={e => update({ label: e.target.value })}
            placeholder="e.g. Learning SQL" className="mt-1.5 rounded-xl" />
        </div>

        {/* Clock mode */}
        <div className="flex justify-center gap-2 mb-4">
          {([["timer", "Set duration", Timer], ["stopwatch", "Open-ended", InfinityIcon]] as const).map(([k, txt, Icon]) => (
            <button key={k} onClick={() => update({ clock: k, baseSecs: 0, startTs: null })}
              className={cn("text-xs px-3 py-1.5 rounded-xl flex items-center gap-1.5 transition-soft border",
                clock === k ? "bg-foreground text-background border-foreground" : "bg-card border-border text-muted-foreground hover:text-foreground")}>
              <Icon className="w-3.5 h-3.5" />{txt}
            </button>
          ))}
        </div>

        {clock === "timer" && (
          <>
            <div className="flex flex-wrap items-center gap-2 justify-center mb-4">
              {PRESETS.map(p => {
                const Icon = p.icon;
                const active = p.mins === mins && p.mode === mode;
                return (
                  <button key={p.label} onClick={() => choose(p)}
                    className={cn("text-xs px-3 py-1.5 rounded-xl flex items-center gap-1.5 transition-soft border",
                      active ? "bg-primary text-primary-foreground border-primary" : "bg-card border-border text-muted-foreground hover:text-foreground")}>
                    <Icon className="w-3.5 h-3.5" />{p.label}
                  </button>
                );
              })}
            </div>
            <div className="flex flex-wrap items-end gap-2 justify-center mb-6">
              <div>
                <label htmlFor="focus-h" className="text-[11px] text-muted-foreground">Hours</label>
                <Input id="focus-h" type="number" min={0} max={12} value={customH} onChange={e => setCustomH(e.target.value)}
                  placeholder="8" className="w-20 rounded-xl mt-1" />
              </div>
              <div>
                <label htmlFor="focus-m" className="text-[11px] text-muted-foreground">Minutes</label>
                <Input id="focus-m" type="number" min={0} max={59} value={customM} onChange={e => setCustomM(e.target.value)}
                  placeholder="30" className="w-20 rounded-xl mt-1" />
              </div>
              <Button variant="outline" onClick={applyCustom} className="rounded-xl">Set duration</Button>
            </div>
          </>
        )}

        <div className="flex justify-center">
          <div className="relative">
            <svg width={260} height={260} className="-rotate-90">
              <circle cx={130} cy={130} r={R} fill="none" stroke="hsl(var(--muted))" strokeWidth={12} />
              <circle cx={130} cy={130} r={R} fill="none"
                stroke={mode === "focus" ? "hsl(var(--primary))" : "hsl(var(--secondary))"}
                strokeWidth={12} strokeLinecap="round"
                strokeDasharray={C} strokeDashoffset={C * (1 - pct)}
                style={{ transition: "stroke-dashoffset 1s linear" }} />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center px-8 text-center">
              <p className="text-[11px] uppercase tracking-widest text-muted-foreground">
                {clock === "stopwatch" ? "Tracking" : mode === "focus" ? "Focus" : "Break"}
              </p>
              <p className={cn("font-serif tabular-nums", displaySecs >= 3600 ? "text-4xl" : "text-6xl")}>{fmtDur(displaySecs)}</p>
              {label.trim() && <p className="text-xs text-muted-foreground mt-1 truncate max-w-[170px]">{label.trim()}</p>}
              {clock === "timer" && <p className="text-[11px] text-muted-foreground mt-0.5">of {prettyMins(mins)}</p>}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap justify-center gap-2 mt-6">
          <Button onClick={() => setRunning(r => !r)} className="rounded-xl gap-2 px-6">
            {running ? <><Pause className="w-4 h-4" />Pause</> : <><Play className="w-4 h-4" />Start</>}
          </Button>
          <Button variant="secondary" onClick={stopAndLog} className="rounded-xl gap-2"><Square className="w-4 h-4" />Stop & log</Button>
          <Button variant="outline" onClick={reset} className="rounded-xl gap-2"><RotateCcw className="w-4 h-4" />Reset</Button>
        </div>
        <p className="text-center text-xs text-muted-foreground mt-3">
          {clock === "stopwatch"
            ? "Runs until you stop — perfect for a course or session with no fixed end."
            : "Set any duration up to 12 hours, or stop early and log what you actually did."}
        </p>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Stat label="Today's minutes" value={stats.minutes} />
        <Stat label="Today's sessions" value={stats.sessions} />
        <Stat label="Total minutes" value={stats.totalMinutes} />
        <Stat label="Total sessions" value={stats.totalSessions} />
      </div>

      <div className="rounded-2xl border border-border bg-card p-5">
        <h2 className="font-serif text-lg mb-3">Recent sessions</h2>
        {log.length === 0 ? (
          <p className="text-sm text-muted-foreground">No sessions logged yet. Name your work, set a duration or run open-ended, then hit Stop &amp; log.</p>
        ) : (
          <ul className="divide-y divide-border">
            {log.map(l => (
              <li key={l.id} className="flex items-center justify-between gap-2 py-2 text-sm">
                <div className="min-w-0">
                  <p className="truncate font-medium">{l.label}</p>
                  <p className="text-xs text-muted-foreground">
                    {l.date} · {new Date(l.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} · {l.kind === "stopwatch" ? "open-ended" : "timer"}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="tabular-nums">{prettyMins(l.minutes)}</span>
                  <button onClick={() => removeLog(l.id)} className="p-1 rounded-md hover:bg-muted" aria-label={`Delete ${l.label}`}>
                    <Trash2 className="w-3.5 h-3.5 text-muted-foreground" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-2xl border border-border bg-card p-4 text-center">
      <p className="text-[11px] text-muted-foreground">{label}</p>
      <p className="font-serif text-2xl mt-1">{value}</p>
    </div>
  );
}
