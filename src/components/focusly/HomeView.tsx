import { useEffect, useMemo, useState } from "react";
import { useStore } from "@/lib/store";
import { uid } from "@/lib/storage";
import { SectionId } from "@/lib/sections";
import { useAuth } from "@/lib/auth";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ListTodo, AlertTriangle, FolderKanban, Plus, Flame, CalendarDays, CheckCircle2, ArrowRight, Check, Circle, CircleDashed, Minus, Play, Sparkles, Mic, Target } from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { setFocusTarget } from "@/lib/focusTarget";
import { completeWithRepeat } from "@/lib/recurrence";
import type { Tracker, TrackerEntry, MasterplanState, MasterplanTask } from "@/lib/types";

const dayStr = (d: Date) => d.toISOString().slice(0, 10);
const todayStr = () => dayStr(new Date());
const localDayStr = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const addDays = (d: Date, n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };

function computeStreak(completedDays: Set<string>): number {
  let n = 0;
  const cur = new Date();
  // If today not completed, start from yesterday
  if (!completedDays.has(dayStr(cur))) cur.setDate(cur.getDate() - 1);
  while (completedDays.has(dayStr(cur))) {
    n++;
    cur.setDate(cur.getDate() - 1);
  }
  return n;
}

export function HomeView({ onJump }: { onJump: (s: SectionId) => void }) {
  const { tasks, setTasks, notes, projects, trackers, setTrackers, masterplan, setMasterplan, budget, setBudget } = useStore();
  const { user } = useAuth();
  const [quick, setQuick] = useState("");
  const [clockNow, setClockNow] = useState(() => new Date());
  const [reviewClosedFor, setReviewClosedFor] = useState(() => localStorage.getItem("focusly:review"));

  useEffect(() => {
    const timer = window.setInterval(() => setClockNow(new Date()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const t = todayStr();
  const pending = tasks.filter(x => x.status !== "done");
  const overdue = pending.filter(x => x.dueDate && x.dueDate < t);
  const activeProjects = projects.filter(p => p.status === "active");
  const recentNotes = [...notes].sort((a, b) => b.createdAt - a.createdAt).slice(0, 3);

  const completedDays = useMemo(() => {
    const s = new Set<string>();
    tasks.forEach(x => { if (x.status === "done" && x.completedAt) s.add(dayStr(new Date(x.completedAt))); });
    return s;
  }, [tasks]);
  const streak = useMemo(() => computeStreak(completedDays), [completedDays]);

  const weekAgo = addDays(new Date(), -6);
  const completedThisWeek = tasks.filter(x =>
    x.status === "done" && x.completedAt && new Date(x.completedAt) >= new Date(weekAgo.toDateString())
  ).length;

  // Last 7 days completion bars (oldest -> newest)
  const last7 = useMemo(() => {
    const days: { d: string; label: string; count: number }[] = [];
    for (let i = 6; i >= 0; i--) {
      const dt = addDays(new Date(), -i);
      const key = dayStr(dt);
      const count = tasks.filter(x => x.status === "done" && x.completedAt && dayStr(new Date(x.completedAt)) === key).length;
      days.push({ d: key, label: dt.toLocaleDateString(undefined, { weekday: "short" }).slice(0, 1), count });
    }
    return days;
  }, [tasks]);
  const max7 = Math.max(1, ...last7.map(x => x.count));

  // Agenda — next 7 days
  const agenda = useMemo(() => {
    const map = new Map<string, typeof tasks>();
    pending.filter(x => x.dueDate).forEach(x => {
      const k = x.dueDate!;
      if (!map.has(k)) map.set(k, []);
      map.get(k)!.push(x);
    });
    const days: { date: string; label: string; items: typeof tasks }[] = [];
    for (let i = 0; i < 7; i++) {
      const dt = addDays(new Date(), i);
      const key = dayStr(dt);
      const items = (map.get(key) || []).sort((a, b) => (a.priority === b.priority ? 0 : a.priority === "high" ? -1 : 1));
      if (items.length) {
        const label = i === 0 ? "Today" : i === 1 ? "Tomorrow" : dt.toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" });
        days.push({ date: key, label, items });
      }
    }
    return days;
  }, [pending]);

  const hour = new Date().getHours();
  const greet = hour < 5 ? "Still up" : hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : hour < 21 ? "Good evening" : "Good night";
  const name = ((user?.user_metadata as any)?.full_name || (user?.user_metadata as any)?.name || user?.email || "").split(" ")[0] || "friend";

  const addQuick = () => {
    const title = quick.trim();
    if (!title) return;
    setTasks([{ id: uid(), title, priority: "medium", status: "todo", createdAt: Date.now() }, ...tasks]);
    setQuick("");
  };

  const projProgress = (id: string) => {
    const ts = tasks.filter(x => x.projectId === id);
    if (!ts.length) return 0;
    return Math.round((ts.filter(x => x.status === "done").length / ts.length) * 100);
  };

  const cards = [
    { icon: ListTodo, label: "Pending tasks", value: pending.length, tint: "bg-priority-medium/40" },
    { icon: AlertTriangle, label: "Overdue", value: overdue.length, tint: "bg-priority-high/40" },
    { icon: FolderKanban, label: "Active projects", value: activeProjects.length, tint: "bg-priority-low/40" },
    { icon: Flame, label: "Day streak", value: streak, tint: "bg-secondary/30" },
  ];

  const cur = budget.currency || "₹";
  const DEFAULT_CHIPS = [
    { label: "Chai / Coffee", amount: 20, category: "Food", emoji: "☕" },
    { label: "Auto / Travel", amount: 50, category: "Transport", emoji: "🛺" },
    { label: "Lunch", amount: 120, category: "Food", emoji: "🍱" },
    { label: "Groceries", amount: 500, category: "Shopping", emoji: "🛒" },
  ];
  const chips: typeof DEFAULT_CHIPS = (() => {
    if (Array.isArray(budget.quickChips) && budget.quickChips.length) return budget.quickChips;
    try { const v = JSON.parse(localStorage.getItem("focusly:chips") || "null"); if (Array.isArray(v) && v.length) return v; } catch {}
    return DEFAULT_CHIPS;
  })();
  const setChips = (c: typeof DEFAULT_CHIPS) => { setBudget(prev => ({ ...prev, quickChips: c })); try { localStorage.setItem("focusly:chips", JSON.stringify(c)); } catch {} };
  const [editChips, setEditChips] = useState(false);
  const catOptions = Array.from(new Set([...(budget.categories || []).map((x: any) => typeof x === "string" ? x : x.name), ...chips.map(c => c.category)])).filter(Boolean);
  const logChip = (c: typeof chips[number]) => {
    const entry = { id: uid(), date: t, kind: "expense" as const, amount: c.amount, category: c.category, note: c.label, createdAt: Date.now() };
    setBudget(prev => ({ ...prev, entries: [entry, ...prev.entries] }));
    toast.success(`Added ${cur}${c.amount} · ${c.label}`, {
      action: { label: "Undo", onClick: () => setBudget(prev => ({ ...prev, entries: prev.entries.filter(e => e.id !== entry.id) })) },
    });
  };
  const rank = (x: typeof tasks[number]) => (x.dueDate && x.dueDate < t ? 0 : 3) + (x.dueDate === t ? 1 : 2) + (x.priority === "high" ? 0 : x.priority === "medium" ? 1 : 2);
  const nextTask = [...pending].filter(x => !x.projectId || true).sort((a, b) => rank(a) - rank(b))[0];

  const reviewDate = localDayStr(clockNow);
  const showReview = clockNow.getHours() >= 18 && reviewClosedFor !== reviewDate;
  const todayOpen = pending.filter(x => x.dueDate && x.dueDate <= reviewDate);
  const doneToday = tasks.filter(x => x.status === "done" && x.completedAt && localDayStr(new Date(x.completedAt)) === reviewDate).length;
  const spentToday = budget.entries.filter(e => e.date === reviewDate && e.kind === "expense").reduce((a, e) => a + e.amount, 0);
  const closeDay = (move: boolean) => {
    if (move && todayOpen.length) {
      const tm = localDayStr(addDays(clockNow, 1));
      const ids = new Set(todayOpen.map(x => x.id));
      setTasks(tasks.map(x => ids.has(x.id) ? { ...x, dueDate: tm } : x));
    }
    localStorage.setItem("focusly:review", reviewDate);
    setReviewClosedFor(reviewDate);
    toast.success(move && todayOpen.length ? `Day closed · ${todayOpen.length} moved to tomorrow` : "Day closed — rest well");
  };

  return (
    <div className="animate-fade-in space-y-7">
      {showReview && (
        <div className="rounded-2xl border border-border bg-card p-4 sm:p-5 shadow-soft space-y-3">
          <p className="font-medium">🌙 60-second evening review</p>
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl bg-muted/50 p-2"><p className="font-serif text-xl">{doneToday}</p><p className="text-[11px] text-muted-foreground">Done today</p></div>
            <div className="rounded-xl bg-muted/50 p-2"><p className="font-serif text-xl">{todayOpen.length}</p><p className="text-[11px] text-muted-foreground">Still open</p></div>
            <div className="rounded-xl bg-muted/50 p-2"><p className="font-serif text-xl">{cur}{spentToday}</p><p className="text-[11px] text-muted-foreground">Spent today</p></div>
          </div>
          {todayOpen.length > 0 && <ul className="text-sm text-muted-foreground list-disc pl-5 space-y-0.5">{todayOpen.slice(0, 4).map(x => <li key={x.id} className="break-words">{x.title}</li>)}{todayOpen.length > 4 && <li>+{todayOpen.length - 4} more</li>}</ul>}
          <div className="flex flex-wrap gap-2">
            {todayOpen.length > 0 && <Button size="sm" className="rounded-xl" onClick={() => closeDay(true)}>Move open to tomorrow & close day</Button>}
            <Button size="sm" variant="outline" className="rounded-xl" onClick={() => closeDay(false)}>Close the day</Button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 sm:gap-4">
        <div className="rounded-2xl border border-border bg-card p-4 sm:p-5 shadow-soft space-y-3">
          <div className="flex items-center gap-3">
            <Button size="icon" className="rounded-full w-12 h-12 shrink-0" aria-label="Speak a brain dump" onClick={() => window.dispatchEvent(new CustomEvent("focusly:voice"))}>
              <Mic className="w-5 h-5" />
            </Button>
            <div className="min-w-0">
              <p className="font-medium">Brain dump</p>
              <p className="text-xs text-muted-foreground">Tap and say everything — expenses, tasks, reminders. The assistant files it all.</p>
            </div>
          </div>
          <div>
            <div className="flex items-center justify-between mb-2">
              <p className="text-xs text-muted-foreground">One-tap expenses for today</p>
              <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => setEditChips(v => !v)}>{editChips ? "Done" : "Edit"}</Button>
            </div>
            {editChips ? (
              <div className="space-y-2">
                {chips.map((c, i) => (
                  <div key={i} className="flex flex-wrap gap-1.5 items-center">
                    <input className="w-10 rounded-md border border-input bg-background px-1 py-1 text-sm text-center" value={c.emoji} onChange={e => setChips(chips.map((x, j) => j === i ? { ...x, emoji: e.target.value } : x))} aria-label="Emoji" />
                    <input className="flex-1 min-w-[90px] rounded-md border border-input bg-background px-2 py-1 text-sm" value={c.label} onChange={e => setChips(chips.map((x, j) => j === i ? { ...x, label: e.target.value } : x))} aria-label="Label" />
                    <input type="number" min={1} className="w-20 rounded-md border border-input bg-background px-2 py-1 text-sm" value={c.amount} onChange={e => setChips(chips.map((x, j) => j === i ? { ...x, amount: Math.max(0, Number(e.target.value) || 0) } : x))} aria-label="Amount" />
                    <input list="chip-cats" className="w-28 rounded-md border border-input bg-background px-2 py-1 text-sm" value={c.category} onChange={e => setChips(chips.map((x, j) => j === i ? { ...x, category: e.target.value } : x))} aria-label="Category" />
                    <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => setChips(chips.filter((_, j) => j !== i))}>Remove</Button>
                  </div>
                ))}
                <datalist id="chip-cats">{catOptions.map(o => <option key={o} value={o} />)}</datalist>
                <div className="flex gap-2">
                  {chips.length < 8 && <Button size="sm" variant="outline" className="rounded-full" onClick={() => setChips([...chips, { label: "New", amount: 10, category: catOptions[0] || "Food", emoji: "💸" }])}>+ Add chip</Button>}
                  <Button size="sm" variant="ghost" className="rounded-full text-xs" onClick={() => setChips(DEFAULT_CHIPS)}>Reset</Button>
                </div>
              </div>
            ) : (
            <div className="flex flex-wrap gap-2">
              {chips.filter(c => c.amount > 0 && c.label.trim()).map((c, i) => (
                <Button key={i} size="sm" variant="outline" className="rounded-full" onClick={() => logChip(c)}>
                  {c.emoji} {cur}{c.amount} {c.label}
                </Button>
              ))}
            </div>
            )}
          </div>
        </div>
        <div className="rounded-2xl border border-border bg-card p-4 sm:p-5 shadow-soft flex flex-col gap-3">
          <p className="text-xs text-muted-foreground flex items-center gap-1.5"><Target className="w-3.5 h-3.5 text-primary" /> Your #1 priority right now</p>
          {nextTask ? (
            <>
              <p className="font-serif text-xl leading-snug break-words">{nextTask.title}{nextTask.repeat && (nextTask.streak || 0) > 0 && <span className="ml-2 align-middle rounded-full bg-primary/10 px-1.5 py-0.5 text-xs font-semibold text-primary font-sans">🔥 {nextTask.streak}</span>}</p>
              <p className="text-xs text-muted-foreground">{nextTask.dueDate ? (nextTask.dueDate < t ? "Overdue" : nextTask.dueDate === t ? "Due today" : `Due ${nextTask.dueDate}`) : "No due date"} · {nextTask.priority} priority</p>
              {(nextTask.subtasks?.length || 0) > 0 && (
                <ul className="space-y-1" aria-label="Steps">
                  {nextTask.subtasks!.map(st => (
                    <li key={st.id}>
                      <button type="button" className="flex w-full items-center gap-2 rounded-lg px-1 py-0.5 text-left text-sm hover:bg-muted" onClick={() => {
                        const subs = nextTask.subtasks!.map(x => x.id === st.id ? { ...x, done: !x.done } : x);
                        setTasks(tasks.map(x => x.id === nextTask.id ? { ...x, subtasks: subs } : x));
                      }}>
                        {st.done ? <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" /> : <Circle className="h-4 w-4 shrink-0 text-muted-foreground" />}
                        <span className={cn("break-words", st.done && "line-through text-muted-foreground")}>{st.title}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <div className="flex gap-2 mt-auto">
                <Button size="sm" className="rounded-xl" onClick={() => { setFocusTarget({ title: nextTask.title, minutes: 25, source: "task", refId: nextTask.id } as any); onJump("focus" as SectionId); }}>
                  <Play className="w-4 h-4" /> Start focus (25m)
                </Button>
                <Button size="sm" variant="outline" className="rounded-xl" onClick={() => { const { tasks: next, created } = completeWithRepeat(tasks, nextTask.id, uid); setTasks(next); toast.success(created ? `${(created.streak||0)>1?`🔥 ${created.streak}-day streak! `:""}Next "${created.title}" set for ${created.dueDate}` : "Nice — done!"); }}>
                  <Check className="w-4 h-4" /> Done
                </Button>
              </div>
            </>
          ) : <p className="text-sm text-muted-foreground">All clear — nothing pending. Use the brain dump to add something.</p>}
        </div>
      </div>

      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
        {cards.map((c, i) => {
          const Icon = c.icon;
          return (
            <div key={i} className="rounded-2xl border border-border bg-card p-4 sm:p-5 shadow-soft flex flex-col sm:flex-row sm:items-center gap-3">
              <div className={cn("w-10 h-10 shrink-0 rounded-lg flex items-center justify-center", c.tint)}>
                <Icon className="w-5 h-5 text-foreground/70" />
              </div>
              <div>
                <p className="text-xs text-muted-foreground">{c.label}</p>
                <p className="font-serif text-3xl leading-tight tabular-nums">{c.value}</p>
              </div>
            </div>
          );
        })}
      </div>

      {overdue.length > 0 && (
        <div className="rounded-2xl border border-[hsl(var(--overdue))]/40 bg-[hsl(var(--overdue))]/10 p-4 flex flex-wrap items-center gap-3 animate-fade-in">
          <AlertTriangle className="w-5 h-5 text-[hsl(var(--overdue-fg))] shrink-0" />
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium">You have {overdue.length} overdue {overdue.length === 1 ? "task" : "tasks"} from earlier days.</p>
            <p className="text-xs text-muted-foreground">Roll them into today or push forward — don't let them pile up.</p>
          </div>
          <Button size="sm" variant="outline" className="rounded-xl" onClick={() => {
            const ids = new Set(overdue.map(x => x.id));
            const rolled = tasks.map(x => ids.has(x.id) ? { ...x, dueDate: t } : x);
            setTasks(rolled);
            toast.success(`Rolled ${ids.size} task${ids.size === 1 ? "" : "s"} to today`, {
              action: { label: "Undo", onClick: () => setTasks(tasks) },
            });
          }}>Roll to today</Button>
          <Button size="sm" variant="ghost" className="rounded-xl" onClick={() => {
            const tmr = dayStr(addDays(new Date(), 1));
            const ids = new Set(overdue.map(x => x.id));
            const snoozed = tasks.map(x => ids.has(x.id) ? { ...x, dueDate: tmr } : x);
            setTasks(snoozed);
            toast.success(`Snoozed ${ids.size} to tomorrow`, {
              action: { label: "Undo", onClick: () => setTasks(tasks) },
            });
          }}>Snooze all</Button>
        </div>
      )}

      <MasterplanToday
        masterplan={masterplan}
        setMasterplan={setMasterplan}
        onOpen={() => onJump("tracker")}
        onStartFocus={(task, minutes) => {
          setFocusTarget({ title: task.title, minutes, source: "masterplan", refId: task.id });
          toast.success(`Focusing on ${task.title}`, { description: `${minutes} min session started` });
          onJump("focus");
        }}
      />

      {trackers.length > 0 && (
        <HabitsRow trackers={trackers} setTrackers={setTrackers} onOpen={() => onJump("tracker")} />
      )}

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        <div className="border-t border-border pt-5 xl:col-span-2">
          <h3 className="font-serif text-lg mb-3">Quick add task</h3>
          <div className="flex gap-2">
            <Input value={quick} onChange={e => setQuick(e.target.value)} onKeyDown={e => e.key === "Enter" && addQuick()} placeholder="What needs doing? Press Enter…" className="rounded-xl" />
            <Button onClick={addQuick} className="rounded-xl gap-1.5"><Plus className="w-4 h-4" />Add</Button>
          </div>
        </div>
        <div className="border-t border-border pt-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-serif text-lg flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-primary" />This week</h3>
            <span className="text-xs text-muted-foreground">{completedThisWeek} done</span>
          </div>
          <div className="flex items-end gap-2 h-20">
            {last7.map(d => (
              <div key={d.d} className="flex-1 h-full flex flex-col items-center gap-1">
                <div className="w-full flex-1 bg-muted rounded-md relative" style={{ height: "100%" }}>
                  <div className="absolute bottom-0 left-0 right-0 bg-primary rounded-md transition-all duration-500"
                    style={{ height: `${(d.count / max7) * 100}%` }} />
                </div>
                <span className="text-[10px] text-muted-foreground">{d.label}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <div className="border-t border-border pt-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-serif text-lg flex items-center gap-2"><CalendarDays className="w-4 h-4" />Upcoming</h3>
            <button onClick={() => onJump("tasks")} className="text-xs text-muted-foreground hover:text-foreground">All tasks</button>
          </div>
          {agenda.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nothing scheduled in the next 7 days. Calm sails.</p>
          ) : (
            <div className="space-y-3 max-h-72 overflow-y-auto scrollbar-thin pr-1">
              {agenda.map(group => (
                <div key={group.date}>
                  <p className="text-[11px] uppercase tracking-wider text-muted-foreground mb-1.5">{group.label}</p>
                  <div className="space-y-1.5">
                    {group.items.map(it => (
                      <button key={it.id} onClick={() => onJump("tasks")}
                        className="w-full text-left rounded-xl border border-border p-2.5 hover:bg-accent/40 transition-soft flex items-center gap-2">
                        <span className={cn("w-1.5 h-1.5 rounded-full",
                          it.priority === "high" ? "bg-priority-high" : it.priority === "medium" ? "bg-priority-medium" : "bg-priority-low")} />
                        <span className="text-sm flex-1 truncate">{it.title}</span>
                        {it.dueDate! < t && <span className="text-[10px] text-destructive">overdue</span>}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-5">
          <div className="border-t border-border pt-5">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-serif text-lg">Recent notes</h3>
              <button onClick={() => onJump("notes")} className="text-xs text-muted-foreground hover:text-foreground">See all</button>
            </div>
            {recentNotes.length === 0 ? (
              <p className="text-sm text-muted-foreground">No notes yet.</p>
            ) : (
              <div className="space-y-2">
                {recentNotes.map(n => (
                  <button key={n.id} onClick={() => onJump("notes")} className="w-full text-left rounded-xl border border-border p-3 hover:bg-accent/40 transition-soft">
                    <p className="font-serif text-sm">{n.title || "Untitled"}</p>
                    <p className="text-xs text-muted-foreground line-clamp-2">{n.body}</p>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="border-t border-border pt-5">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-serif text-lg">Active projects</h3>
              <button onClick={() => onJump("projects")} className="text-xs text-muted-foreground hover:text-foreground">See all</button>
            </div>
            {activeProjects.length === 0 ? (
              <p className="text-sm text-muted-foreground">No active projects.</p>
            ) : (
              <div className="space-y-3">
                {activeProjects.slice(0, 4).map(p => {
                  const pct = projProgress(p.id);
                  return (
                    <div key={p.id}>
                      <div className="flex justify-between text-sm mb-1">
                        <span className="truncate">{p.title}</span>
                        <span className="text-muted-foreground text-xs">{pct}%</span>
                      </div>
                      <div className="h-1.5 bg-muted rounded-full overflow-hidden">
                        <div className="h-full bg-primary transition-all duration-500" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ─── Inline habits row for Home ─── */
function HabitsRow({ trackers, setTrackers, onOpen }: {
  trackers: Tracker[];
  setTrackers: (t: Tracker[]) => void;
  onOpen: () => void;
}) {
  const today = todayStr();
  const update = (id: string, patch: TrackerEntry | null) => {
    setTrackers(trackers.map(t => {
      if (t.id !== id) return t;
      const entries = { ...t.entries };
      if (patch === null) delete entries[today];
      else entries[today] = { ...entries[today], ...patch };
      return { ...t, entries };
    }));
  };
  return (
    <div className="border-t border-border pt-5">
      <div className="flex items-center justify-between mb-3">
        <h3 className="font-serif text-lg flex items-center gap-2"><Flame className="w-4 h-4 text-primary" />Today's habits</h3>
        <button onClick={onOpen} className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1">Open <ArrowRight className="w-3 h-3" /></button>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 2xl:grid-cols-3 gap-2">
        {trackers.slice(0, 6).map(tr => {
          const e = tr.entries[today];
          if (tr.kind === "count") {
            const v = e?.value ?? 0;
            const target = tr.target ?? 1;
            const pct = Math.min(100, (v / target) * 100);
            const met = v >= target;
            return (
              <div key={tr.id} className="rounded-xl border border-border p-2.5 flex items-center gap-2" style={{ background: `hsl(var(--note-${tr.color}) / 0.2)` }}>
                <span className="text-lg">{tr.emoji || "🎯"}</span>
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-medium truncate">{tr.name}</div>
                  <div className="h-1 bg-muted rounded-full mt-1 overflow-hidden">
                    <div className={cn("h-full transition-all", met ? "bg-primary" : "bg-foreground/40")} style={{ width: `${pct}%` }} />
                  </div>
                </div>
                <button onClick={() => update(tr.id, { value: Math.max(0, v - 1) })} className="w-6 h-6 rounded-md hover:bg-background/60 flex items-center justify-center" aria-label="Decrease"><Minus className="w-3 h-3" /></button>
                <span className="text-xs tabular-nums w-10 text-center">{v}/{target}</span>
                <button onClick={() => update(tr.id, { value: v + 1 })} className="w-6 h-6 rounded-md hover:bg-background/60 flex items-center justify-center" aria-label="Increase"><Plus className="w-3 h-3" /></button>
              </div>
            );
          }
          const s = e?.status ?? "none";
          const cycle = () => update(tr.id, s === "none" ? { status: "partial" } : s === "partial" ? { status: "done" } : null);
          const Icon = s === "done" ? Check : s === "partial" ? Circle : CircleDashed;
          return (
            <button key={tr.id} onClick={cycle} className="rounded-xl border border-border p-2.5 flex items-center gap-2 hover:shadow-sm transition-all text-left" style={{ background: `hsl(var(--note-${tr.color}) / 0.2)` }}>
              <span className="text-lg">{tr.emoji || "🎯"}</span>
              <div className="flex-1 min-w-0">
                <div className="text-xs font-medium truncate">{tr.name}</div>
                <div className="text-[10px] text-muted-foreground capitalize">{s === "none" ? "Tap to start" : s}</div>
              </div>
              <span className={cn("w-7 h-7 rounded-lg flex items-center justify-center", s === "done" ? "bg-primary text-primary-foreground" : "bg-background/60")}>
                <Icon className="w-3.5 h-3.5" />
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* ─── Today's Masterplan block (closes the learning loop) ─── */
function MasterplanToday({ masterplan, setMasterplan, onOpen, onStartFocus }: {
  masterplan: MasterplanState;
  setMasterplan: (m: MasterplanState | ((p: MasterplanState) => MasterplanState)) => void;
  onOpen: () => void;
  onStartFocus: (task: MasterplanTask, minutes: number) => void;
}) {
  const today = todayStr();
  const parseD = (s: string) => new Date(`${s}T00:00:00`);
  const addD = (d: Date, n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };

  const activeToday = useMemo(() => {
    return masterplan.tasks.map(task => {
      const start = task.startDate || masterplan.settings.startDate;
      const days = Math.max(1, task.days ?? masterplan.settings.goalDays);
      const end = addD(parseD(start), days - 1).toISOString().slice(0, 10);
      if (today < start || today > end) return null;
      const planned = masterplan.plan[today]?.[task.id] ?? task.scheduled;
      const logged = masterplan.history[today]?.[task.id] ?? 0;
      return { task, planned, logged };
    }).filter((x): x is { task: MasterplanTask; planned: number; logged: number } => !!x && x.planned > 0);
  }, [masterplan, today]);

  if (!masterplan.tasks.length) return null;

  const logMore = (taskId: string, delta: number) => {
    setMasterplan(prev => {
      const cur = prev.history[today]?.[taskId] ?? 0;
      const next = Math.max(0, Math.round((cur + delta) * 4) / 4);
      return {
        ...prev,
        history: { ...prev.history, [today]: { ...(prev.history[today] ?? {}), [taskId]: next } },
      };
    });
  };

  return (
    <div className="border-t border-border pt-5">
      <div className="flex items-center justify-between mb-3">
        <h3 className="font-serif text-lg flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-primary" />
          Today's Masterplan
        </h3>
        <button onClick={onOpen} className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1">
          Open <ArrowRight className="w-3 h-3" />
        </button>
      </div>

      {activeToday.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nothing scheduled in your masterplan today. <button onClick={onOpen} className="underline hover:text-foreground">Add a track →</button></p>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-2">
          {activeToday.map(({ task, planned, logged }) => {
            const met = logged >= planned;
            const pct = Math.min(100, (logged / Math.max(planned, 0.25)) * 100);
            const minutes = Math.max(15, Math.round(planned * 60));
            return (
              <div key={task.id} className="rounded-xl border border-border p-3 bg-background/40 flex items-center gap-3">
                <span className="text-xl shrink-0">{task.emoji || "📚"}</span>
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium truncate">{task.title}</div>
                  <div className="mt-1 h-1 bg-muted rounded-full overflow-hidden">
                    <div className={cn("h-full transition-all", met ? "bg-primary" : "bg-foreground/40")} style={{ width: `${pct}%` }} />
                  </div>
                  <div className="text-[10px] text-muted-foreground mt-1 tabular-nums">
                    {logged}h / {planned}h {task.startTime ? `· ${task.startTime}` : ""}
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    onClick={() => logMore(task.id, 0.25)}
                    className="w-7 h-7 rounded-md border border-border hover:bg-muted flex items-center justify-center text-xs"
                    title="Log +15 min"
                    aria-label="Log 15 minutes"
                  >
                    +¼
                  </button>
                  <button
                    onClick={() => onStartFocus(task, minutes)}
                    className="h-7 px-2.5 rounded-md bg-primary text-primary-foreground hover:opacity-90 flex items-center gap-1 text-xs font-medium"
                    title={`Start ${minutes}-min focus session`}
                  >
                    <Play className="w-3 h-3" /> Start
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

