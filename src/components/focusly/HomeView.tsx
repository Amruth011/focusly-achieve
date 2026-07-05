import { useMemo, useState } from "react";
import { useStore } from "@/lib/store";
import { uid } from "@/lib/storage";
import { SectionId } from "@/lib/sections";
import { useAuth } from "@/lib/auth";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ListTodo, AlertTriangle, FolderKanban, Plus, Flame, CalendarDays, CheckCircle2, ArrowRight, Check, Circle, CircleDashed, Minus } from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import type { Tracker, TrackerEntry } from "@/lib/types";

const dayStr = (d: Date) => d.toISOString().slice(0, 10);
const todayStr = () => dayStr(new Date());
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
  const { tasks, setTasks, notes, projects, trackers, setTrackers } = useStore();
  const { user } = useAuth();
  const [quick, setQuick] = useState("");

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

  return (
    <div className="animate-fade-in space-y-6">
      <div>
        <h2 className="font-serif text-3xl">{greet}, {name}.</h2>
        <p className="text-sm text-muted-foreground mt-1">Here's a calm look at your day.</p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {cards.map((c, i) => {
          const Icon = c.icon;
          return (
            <div key={i} className="rounded-2xl border border-border bg-card p-5 shadow-soft flex items-center gap-4">
              <div className={cn("w-12 h-12 rounded-xl flex items-center justify-center", c.tint)}>
                <Icon className="w-5 h-5 text-foreground/70" />
              </div>
              <div>
                <p className="text-xs text-muted-foreground">{c.label}</p>
                <p className="font-serif text-3xl leading-tight">{c.value}</p>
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

      {trackers.length > 0 && (
        <HabitsRow trackers={trackers} setTrackers={setTrackers} onOpen={() => onJump("tracker")} />
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="rounded-2xl border border-border bg-card p-5 lg:col-span-2">
          <h3 className="font-serif text-lg mb-3">Quick add task</h3>
          <div className="flex gap-2">
            <Input value={quick} onChange={e => setQuick(e.target.value)} onKeyDown={e => e.key === "Enter" && addQuick()} placeholder="What needs doing? Press Enter…" className="rounded-xl" />
            <Button onClick={addQuick} className="rounded-xl gap-1.5"><Plus className="w-4 h-4" />Add</Button>
          </div>
        </div>
        <div className="rounded-2xl border border-border bg-card p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-serif text-lg flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-primary" />This week</h3>
            <span className="text-xs text-muted-foreground">{completedThisWeek} done</span>
          </div>
          <div className="flex items-end gap-1.5 h-16">
            {last7.map(d => (
              <div key={d.d} className="flex-1 flex flex-col items-center gap-1">
                <div className="w-full bg-muted rounded-md relative" style={{ height: "100%" }}>
                  <div className="absolute bottom-0 left-0 right-0 bg-primary rounded-md transition-all duration-500"
                    style={{ height: `${(d.count / max7) * 100}%` }} />
                </div>
                <span className="text-[10px] text-muted-foreground">{d.label}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="rounded-2xl border border-border bg-card p-5">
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
          <div className="rounded-2xl border border-border bg-card p-5">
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

          <div className="rounded-2xl border border-border bg-card p-5">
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
