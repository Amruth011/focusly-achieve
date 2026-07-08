import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Play, Pause, RotateCcw, Coffee, Brain, Target as TargetIcon, X } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { cn } from "@/lib/utils";
import { clearFocusTarget, onFocusTarget, readFocusTarget, type FocusTarget } from "@/lib/focusTarget";

type Mode = "focus" | "break";
const PRESETS: { mode: Mode; label: string; mins: number; icon: typeof Brain }[] = [
  { mode: "focus", label: "Focus 25", mins: 25, icon: Brain },
  { mode: "focus", label: "Deep 50", mins: 50, icon: Brain },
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

export function FocusView() {
  const { user } = useAuth();
  const uid = user?.id || "anon";
  const [mins, setMins] = useState(25);
  const [mode, setMode] = useState<Mode>("focus");
  const [remaining, setRemaining] = useState(25 * 60);
  const [running, setRunning] = useState(false);
  const [stats, setStats] = useState<Stats>(() => loadStats(uid));
  const [target, setTarget] = useState<FocusTarget | null>(() => readFocusTarget());
  const intRef = useRef<number | null>(null);

  useEffect(() => { setStats(loadStats(uid)); }, [uid]);

  // If a target was pushed from elsewhere (e.g. Home → Masterplan ▶ Start),
  // pick it up on mount and adopt any preferred duration.
  useEffect(() => {
    const initial = readFocusTarget();
    if (initial) {
      setTarget(initial);
      setMode("focus");
      const m = Math.max(5, Math.min(120, Math.round(initial.minutes || 25)));
      setMins(m);
      setRunning(true);
      clearFocusTarget();
    }
    return onFocusTarget((t) => {
      setTarget(t);
      setMode("focus");
      const m = Math.max(5, Math.min(120, Math.round(t.minutes || 25)));
      setMins(m);
      setRunning(true);
      clearFocusTarget();
    });
  }, []);

  useEffect(() => { setRemaining(mins * 60); }, [mins]);

  useEffect(() => {
    if (!running) return;
    intRef.current = window.setInterval(() => {
      setRemaining(r => {
        if (r <= 1) {
          window.clearInterval(intRef.current!);
          setRunning(false);
          if (mode === "focus") {
            setStats(prev => {
              const next = { ...prev, date: todayKey(), minutes: prev.minutes + mins, sessions: prev.sessions + 1, totalMinutes: prev.totalMinutes + mins, totalSessions: prev.totalSessions + 1 };
              try { localStorage.setItem(`focusly.focus.${uid}`, JSON.stringify(next)); } catch {}
              return next;
            });
            // soft chime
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
          }
          return 0;
        }
        return r - 1;
      });
    }, 1000);
    return () => { if (intRef.current) window.clearInterval(intRef.current); };
  }, [running, mode, mins, uid]);

  const mm = String(Math.floor(remaining / 60)).padStart(2, "0");
  const ss = String(remaining % 60).padStart(2, "0");
  const pct = mins > 0 ? 1 - remaining / (mins * 60) : 0;

  const choose = (p: typeof PRESETS[number]) => {
    setMode(p.mode); setMins(p.mins); setRunning(false);
  };

  const reset = () => { setRunning(false); setRemaining(mins * 60); };

  // SVG ring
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
        <div className="flex flex-wrap items-center gap-2 justify-center mb-6">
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
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <p className="text-[11px] uppercase tracking-widest text-muted-foreground">{mode === "focus" ? "Focus" : "Break"}</p>
              <p className="font-serif text-6xl tabular-nums">{mm}:{ss}</p>
            </div>
          </div>
        </div>

        <div className="flex justify-center gap-2 mt-6">
          <Button onClick={() => setRunning(r => !r)} className="rounded-xl gap-2 px-6">
            {running ? <><Pause className="w-4 h-4" />Pause</> : <><Play className="w-4 h-4" />Start</>}
          </Button>
          <Button variant="outline" onClick={reset} className="rounded-xl gap-2"><RotateCcw className="w-4 h-4" />Reset</Button>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Stat label="Today's minutes" value={stats.minutes} />
        <Stat label="Today's sessions" value={stats.sessions} />
        <Stat label="Total minutes" value={stats.totalMinutes} />
        <Stat label="Total sessions" value={stats.totalSessions} />
      </div>

      <p className="text-center text-xs text-muted-foreground">
        A gentle Pomodoro. Stays in the browser — no notifications, just a soft chime.
      </p>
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
