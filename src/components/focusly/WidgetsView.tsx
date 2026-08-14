import { useEffect, useMemo, useRef, useState } from "react";
import { Download, Smartphone, Monitor, Copy, Check, LayoutGrid, RefreshCw } from "lucide-react";
import { useStore } from "@/lib/store";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

type SizeKey = "phone" | "phoneLock" | "tablet" | "desktop";

const SIZES: Record<SizeKey, { w: number; h: number; label: string; hint: string }> = {
  phone: { w: 1170, h: 2532, label: "Phone wallpaper", hint: "iPhone / Android home screen" },
  phoneLock: { w: 1170, h: 2532, label: "Phone lock screen", hint: "Content pushed lower, clock-safe" },
  tablet: { w: 1640, h: 2360, label: "Tablet", hint: "iPad portrait" },
  desktop: { w: 2560, h: 1440, label: "Desktop / laptop", hint: "16:9 wallpaper" },
};

type ThemeKey = "midnight" | "ink" | "paper" | "sunset";
const THEMES: Record<ThemeKey, { label: string; bg: [string, string]; fg: string; muted: string; accent: string; card: string }> = {
  midnight: { label: "Midnight", bg: ["#0b1020", "#141c33"], fg: "#f4f6fb", muted: "rgba(244,246,251,0.55)", accent: "#7aa2ff", card: "rgba(255,255,255,0.06)" },
  ink: { label: "Ink", bg: ["#101010", "#1c1c1c"], fg: "#f5f5f5", muted: "rgba(245,245,245,0.5)", accent: "#f0b352", card: "rgba(255,255,255,0.05)" },
  paper: { label: "Paper", bg: ["#f6f3ec", "#e9e3d6"], fg: "#1d1a15", muted: "rgba(29,26,21,0.55)", accent: "#a2683a", card: "rgba(29,26,21,0.05)" },
  sunset: { label: "Sunset", bg: ["#2b1233", "#5a2140"], fg: "#fdf0f5", muted: "rgba(253,240,245,0.6)", accent: "#ffb27a", card: "rgba(255,255,255,0.08)" },
};

const todayKey = () => new Date().toISOString().slice(0, 10);

interface Line { text: string; sub?: string; dim?: boolean }

export function WidgetsView() {
  const { tasks, trackers, wishes, masterplan, schedule } = useStore();
  const [size, setSize] = useState<SizeKey>("phone");
  const [theme, setTheme] = useState<ThemeKey>("midnight");
  const [showTasks, setShowTasks] = useState(true);
  const [showHabits, setShowHabits] = useState(true);
  const [showGoals, setShowGoals] = useState(true);
  const [showSchedule, setShowSchedule] = useState(true);
  const [headline, setHeadline] = useState("");
  const [copied, setCopied] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const today = todayKey();

  const sections = useMemo(() => {
    const out: { title: string; lines: Line[] }[] = [];

    if (showTasks) {
      const open = tasks.filter(t => t.status !== "done");
      const overdue = open.filter(t => t.dueDate && t.dueDate < today);
      const dueToday = open.filter(t => t.dueDate === today);
      const rest = open.filter(t => !t.dueDate || t.dueDate > today);
      const lines: Line[] = [
        ...overdue.slice(0, 4).map(t => ({ text: t.title, sub: "overdue" })),
        ...dueToday.slice(0, 5).map(t => ({ text: t.title, sub: "today" })),
        ...rest.slice(0, Math.max(0, 6 - overdue.length - dueToday.length)).map(t => ({ text: t.title, dim: true })),
      ];
      if (lines.length) out.push({ title: "Tasks", lines: lines.slice(0, 8) });
    }

    if (showSchedule) {
      const dow = new Date().getDay();
      const items = [
        ...(schedule.days?.[today] ?? []),
        ...(schedule.recurring ?? []).filter(s =>
          s.repeat === "daily" ||
          (s.repeat === "weekly" && (!s.anchorDate || new Date(s.anchorDate).getDay() === dow)) ||
          (s.repeat === "custom" && (s.customDays ?? []).includes(dow))
        ).filter(s => !(s.pausedDates ?? []).includes(today)),
      ].sort((a, b) => (a.startTime || "").localeCompare(b.startTime || ""));
      const mp = (masterplan?.tasks ?? []).slice(0, 3).map(t => ({ text: t.title, sub: `${t.scheduled || 0}m` }));
      const lines: Line[] = [
        ...items.slice(0, 5).map(s => ({ text: s.title, sub: s.startTime })),
        ...mp,
      ];
      if (lines.length) out.push({ title: "Today's plan", lines: lines.slice(0, 6) });
    }

    if (showHabits) {
      const lines = trackers.slice(0, 5).map(tr => {
        const e = tr.entries?.[today];
        const done = tr.kind === "count" ? `${e?.value ?? 0}/${tr.target ?? 1}` : (e?.status === "done" ? "done" : e?.status === "partial" ? "partial" : "—");
        return { text: `${tr.emoji ? tr.emoji + " " : ""}${tr.name}`, sub: done };
      });
      if (lines.length) out.push({ title: "Habits", lines });
    }

    if (showGoals) {
      const lines = wishes.filter(w => !w.acquired).slice(0, 4).map(w => ({ text: w.name, sub: w.deadline }));
      if (lines.length) out.push({ title: "Goals", lines });
    }

    return out;
  }, [tasks, trackers, wishes, masterplan, schedule, showTasks, showHabits, showGoals, showSchedule, today]);

  const digest = useMemo(() => {
    const head = headline.trim() || "Focusly Achieve";
    const body = sections.map(s => `${s.title}\n` + s.lines.map(l => `• ${l.text}${l.sub ? ` (${l.sub})` : ""}`).join("\n")).join("\n\n");
    return `${head}\n${new Date().toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" })}\n\n${body}`;
  }, [sections, headline]);

  // Draw wallpaper
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const { w, h } = SIZES[size];
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const t = THEMES[theme];
    const isWide = w > h;
    const scale = Math.min(w, h) / 1170;

    // background
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, t.bg[0]);
    g.addColorStop(1, t.bg[1]);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    // soft accent glow
    const rg = ctx.createRadialGradient(w * 0.85, h * 0.12, 0, w * 0.85, h * 0.12, Math.min(w, h) * 0.7);
    rg.addColorStop(0, t.accent + "33");
    rg.addColorStop(1, "transparent");
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, w, h);

    const pad = Math.round((isWide ? w * 0.07 : w * 0.1));
    const colW = isWide ? Math.min(w * 0.42, 1100) : w - pad * 2;
    let y = size === "phoneLock" ? h * 0.36 : isWide ? h * 0.16 : h * 0.17;
    const x = pad;

    const font = (px: number, weight = "400", family = "system-ui, -apple-system, Segoe UI, Roboto, sans-serif") =>
      `${weight} ${Math.round(px * scale)}px ${family}`;

    // header
    ctx.fillStyle = t.accent;
    ctx.font = font(30, "600");
    ctx.fillText((headline.trim() || "FOCUSLY ACHIEVE").toUpperCase().slice(0, 40), x, y);
    y += 58 * scale;
    ctx.fillStyle = t.fg;
    ctx.font = font(58, "700", "Georgia, serif");
    ctx.fillText(new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" }), x, y);
    y += 70 * scale;

    const wrap = (text: string, maxW: number) => {
      const words = text.split(" ");
      const lines: string[] = [];
      let cur = "";
      words.forEach(word => {
        const test = cur ? cur + " " + word : word;
        if (ctx.measureText(test).width > maxW && cur) { lines.push(cur); cur = word; }
        else cur = test;
      });
      if (cur) lines.push(cur);
      return lines.slice(0, 2);
    };

    let col = 0;
    sections.forEach((s) => {
      const blockH = 60 * scale + s.lines.length * 54 * scale;
      if (y + blockH > h - pad) {
        if (isWide && col === 0) { col = 1; y = h * 0.16; } else return;
      }
      const cx = x + col * (colW + pad * 0.8);

      // card
      const cardH = blockH + 40 * scale;
      ctx.fillStyle = t.card;
      const r = 28 * scale;
      ctx.beginPath();
      ctx.roundRect(cx - 24 * scale, y - 44 * scale, colW, cardH, r);
      ctx.fill();

      ctx.fillStyle = t.accent;
      ctx.font = font(28, "700");
      ctx.fillText(s.title.toUpperCase(), cx, y);
      y += 48 * scale;

      s.lines.forEach(l => {
        ctx.fillStyle = l.dim ? t.muted : t.fg;
        ctx.font = font(38, "500");
        const parts = wrap(l.text, colW - 200 * scale);
        ctx.fillText(parts[0], cx, y);
        if (l.sub) {
          ctx.fillStyle = t.muted;
          ctx.font = font(26, "500");
          const sw = ctx.measureText(l.sub).width;
          ctx.fillText(l.sub, cx + colW - 48 * scale - sw, y);
        }
        y += 50 * scale;
        if (parts[1]) {
          ctx.fillStyle = t.muted;
          ctx.font = font(30, "400");
          ctx.fillText(parts[1], cx, y);
          y += 44 * scale;
        }
      });
      y += 50 * scale;
    });

    ctx.fillStyle = t.muted;
    ctx.font = font(24, "500");
    ctx.fillText("focusly achieve · " + new Date().toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" }), x, h - pad * 0.6);
  }, [size, theme, sections, headline]);

  const download = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.toBlob((blob) => {
      if (!blob) return;
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `focusly-${size}-${today}.png`;
      a.click();
      URL.revokeObjectURL(a.href);
      toast.success("Wallpaper saved", { description: "Set it as your home or lock screen." });
    }, "image/png");
  };

  const copyDigest = async () => {
    try {
      await navigator.clipboard.writeText(digest);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
      toast.success("Copied — paste it into any notes widget");
    } catch { toast.error("Couldn't copy"); }
  };

  const toggles: [string, boolean, (v: boolean) => void][] = [
    ["Tasks", showTasks, setShowTasks],
    ["Today's plan", showSchedule, setShowSchedule],
    ["Habits", showHabits, setShowHabits],
    ["Goals", showGoals, setShowGoals],
  ];

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
      {/* Preview */}
      <div className="rounded-3xl border border-border bg-card p-5">
        <div className="flex items-center justify-between gap-3 mb-4 flex-wrap">
          <div>
            <h3 className="font-serif text-xl">{SIZES[size].label}</h3>
            <p className="text-xs text-muted-foreground">{SIZES[size].hint} · {SIZES[size].w}×{SIZES[size].h}</p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" className="rounded-xl gap-1.5" onClick={() => setHeadline(h => h)}>
              <RefreshCw className="w-4 h-4" /> Refresh
            </Button>
            <Button className="rounded-xl gap-1.5" onClick={download}>
              <Download className="w-4 h-4" /> Download
            </Button>
          </div>
        </div>
        <div className="flex justify-center bg-muted/30 rounded-2xl p-4 overflow-hidden">
          <canvas
            ref={canvasRef}
            aria-label="Wallpaper widget preview"
            className="rounded-2xl shadow-soft max-h-[60vh] w-auto"
            style={{ maxWidth: "100%" }}
          />
        </div>
      </div>

      {/* Controls */}
      <div className="space-y-5">
        <div className="rounded-3xl border border-border bg-card p-5 space-y-4">
          <h3 className="font-serif text-lg flex items-center gap-2"><LayoutGrid className="w-4 h-4" /> Widget setup</h3>

          <div>
            <p className="text-xs uppercase tracking-wider text-muted-foreground mb-2">Screen</p>
            <div className="grid grid-cols-2 gap-2">
              {(Object.keys(SIZES) as SizeKey[]).map(k => (
                <button key={k} onClick={() => setSize(k)}
                  className={cn("text-left px-3 py-2 rounded-xl border text-sm transition-soft",
                    size === k ? "border-primary bg-primary/10 text-foreground" : "border-border text-muted-foreground hover:text-foreground")}>
                  <span className="flex items-center gap-1.5">
                    {k === "desktop" ? <Monitor className="w-3.5 h-3.5" /> : <Smartphone className="w-3.5 h-3.5" />}
                    {SIZES[k].label}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="text-xs uppercase tracking-wider text-muted-foreground mb-2">Style</p>
            <div className="flex gap-2 flex-wrap">
              {(Object.keys(THEMES) as ThemeKey[]).map(k => (
                <button key={k} onClick={() => setTheme(k)}
                  className={cn("px-3 py-1.5 rounded-xl border text-sm transition-soft",
                    theme === k ? "border-primary bg-primary/10" : "border-border text-muted-foreground hover:text-foreground")}>
                  <span className="inline-block w-3 h-3 rounded-full mr-2 align-middle" style={{ background: THEMES[k].bg[1] }} />
                  {THEMES[k].label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="text-xs uppercase tracking-wider text-muted-foreground mb-2">Include</p>
            <div className="flex gap-2 flex-wrap">
              {toggles.map(([label, val, set]) => (
                <button key={label} onClick={() => set(!val)}
                  className={cn("px-3 py-1.5 rounded-xl border text-sm transition-soft",
                    val ? "border-primary bg-primary/10" : "border-border text-muted-foreground hover:text-foreground")}>
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="text-xs uppercase tracking-wider text-muted-foreground mb-2">Headline (optional)</p>
            <input
              value={headline}
              onChange={(e) => setHeadline(e.target.value)}
              placeholder="30-day sprint · keep going"
              maxLength={40}
              className="w-full px-3 py-2 rounded-xl bg-background border border-border text-sm outline-none focus:border-primary"
            />
          </div>

          <Button variant="outline" className="rounded-xl w-full gap-1.5" onClick={copyDigest}>
            {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            Copy as text for notes widget
          </Button>
        </div>

        <div className="rounded-3xl border border-border bg-card p-5 space-y-3 text-sm">
          <h3 className="font-serif text-lg">Put it on your screen</h3>
          <div>
            <p className="font-medium">iPhone / iPad</p>
            <p className="text-muted-foreground text-xs leading-relaxed">Download → open Photos → Share → Use as Wallpaper. For a live widget: install Focusly (Share → Add to Home Screen), or paste the copied text into the Notes app and add a Notes widget to your home screen.</p>
          </div>
          <div>
            <p className="font-medium">Android</p>
            <p className="text-muted-foreground text-xs leading-relaxed">Download → open the image → ⋮ → Set as wallpaper. Or install Focusly from the browser menu (Add to Home screen) and add a Keep/Notes widget with the copied text.</p>
          </div>
          <div>
            <p className="font-medium">Desktop / laptop</p>
            <p className="text-muted-foreground text-xs leading-relaxed">Pick “Desktop / laptop”, download, then right-click the image → Set as desktop background. Re-download each morning for a fresh list.</p>
          </div>
        </div>
      </div>
    </div>
  );
}
