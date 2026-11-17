import { useEffect, useMemo, useState } from "react";
import { useStore } from "@/lib/store";
import { DailyLog, DailyLogCategory } from "@/lib/types";
import { uid } from "@/lib/storage";
import { cn } from "@/lib/utils";
import { Trash2, Search, Pencil, Flame, BarChart3, CalendarDays, BookOpen } from "lucide-react";
import { EmptyState } from "./EmptyState";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { renderMarkdown } from "@/lib/markdown";
import { toast } from "@/hooks/use-toast";
import { ToastAction } from "@/components/ui/toast";
import { playDing, playTick, playSwipe, unlockAudio } from "@/lib/sounds";

const CATS: { id: DailyLogCategory; label: string; chip: string }[] = [
  { id: "daily", label: "Daily update", chip: "bg-swatch-1" },
  { id: "status", label: "Status", chip: "bg-swatch-2" },
  { id: "log", label: "Log", chip: "bg-swatch-3" },
  { id: "longterm", label: "Long-term", chip: "bg-swatch-5" },
];

const todayStr = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const MOOD_EMOJI = ["😞", "😕", "😐", "🙂", "😄"];

export function DailyLogView({ newTick }: { newTick: number }) {
  const { dailyLogs, setDailyLogs } = useStore();
  const [open, setOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [dDate, setDDate] = useState(todayStr());
  const [dCat, setDCat] = useState<DailyLogCategory>("daily");
  const [dTitle, setDTitle] = useState("");
  const [dBody, setDBody] = useState("");
  const [dTags, setDTags] = useState("");
  const [dMood, setDMood] = useState<DailyLog["mood"]>(4);
  const [q, setQ] = useState("");
  const [filterCat, setFilterCat] = useState<"all" | DailyLogCategory>("all");

  const openNew = () => {
    setEditId(null); setDDate(todayStr()); setDCat("daily");
    setDTitle(""); setDBody(""); setDTags(""); setDMood(4); setOpen(true);
  };
  useEffect(() => { if (newTick > 0) openNew(); }, [newTick]);

  const save = () => {
    const title = dTitle.trim();
    const body = dBody.trim();
    if (!title && !body) return;
    const tags = dTags.split(",").map(t => t.trim()).filter(Boolean);
    unlockAudio();
    if (editId) {
      setDailyLogs(dailyLogs.map(d => d.id === editId ? { ...d, date: dDate, category: dCat, title, body, tags, mood: dMood } : d));
      playTick();
    } else {
      setDailyLogs([{ id: uid(), date: dDate, category: dCat, title, body, tags, mood: dMood, createdAt: Date.now() }, ...dailyLogs]);
      playDing();
    }
    setOpen(false);
  };
  const remove = (id: string) => {
    unlockAudio(); playSwipe();
    const item = dailyLogs.find(d => d.id === id);
    setDailyLogs(dailyLogs.filter(d => d.id !== id));
    if (item) toast({ title: "Entry deleted", action: <ToastAction altText="Undo" onClick={() => setDailyLogs(ls => [item, ...ls.filter(l => l.id !== id)])}>Undo</ToastAction> });
  };
  const edit = (d: DailyLog) => {
    setEditId(d.id); setDDate(d.date); setDCat(d.category);
    setDTitle(d.title); setDBody(d.body); setDTags((d.tags || []).join(", "));
    setDMood(d.mood ?? 4); setOpen(true);
  };

  const filtered = useMemo(() => {
    return dailyLogs
      .filter(d => filterCat === "all" || d.category === filterCat)
      .filter(d => (d.title + " " + d.body + " " + (d.tags || []).join(" ")).toLowerCase().includes(q.toLowerCase()))
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
  }, [dailyLogs, q, filterCat]);

  // Group by date
  const groups = useMemo(() => {
    const map = new Map<string, DailyLog[]>();
    for (const d of filtered) {
      if (!map.has(d.date)) map.set(d.date, []);
      map.get(d.date)!.push(d);
    }
    return Array.from(map.entries());
  }, [filtered]);

  // ===== Analytics =====
  const analytics = useMemo(() => {
    const total = dailyLogs.length;
    const today = todayStr();
    const todayCount = dailyLogs.filter(d => d.date === today).length;

    // Streak — consecutive days with at least 1 entry, ending today (or yesterday if no today)
    const dateSet = new Set(dailyLogs.map(d => d.date));
    let streak = 0;
    const cursor = new Date();
    if (!dateSet.has(today)) cursor.setDate(cursor.getDate() - 1);
    while (true) {
      const key = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, "0")}-${String(cursor.getDate()).padStart(2, "0")}`;
      if (dateSet.has(key)) { streak++; cursor.setDate(cursor.getDate() - 1); }
      else break;
    }

    // Last 14 days bar chart
    const days: { key: string; label: string; count: number }[] = [];
    for (let i = 13; i >= 0; i--) {
      const d = new Date(); d.setDate(d.getDate() - i);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      days.push({ key, label: String(d.getDate()), count: dailyLogs.filter(x => x.date === key).length });
    }
    const maxDay = Math.max(1, ...days.map(d => d.count));

    // Per category
    const perCat = CATS.map(c => ({ ...c, count: dailyLogs.filter(d => d.category === c.id).length }));
    const maxCat = Math.max(1, ...perCat.map(c => c.count));

    // Avg mood (last 14 days)
    const recent = dailyLogs.filter(d => days.find(x => x.key === d.date) && d.mood);
    const avgMood = recent.length ? recent.reduce((s, d) => s + (d.mood || 0), 0) / recent.length : 0;

    return { total, todayCount, streak, days, maxDay, perCat, maxCat, avgMood };
  }, [dailyLogs]);

  return (
    <div className="animate-fade-in space-y-6">
      {/* Analytics panel */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <StatCard icon={<Flame className="w-4 h-4" />} label="Current streak" value={`${analytics.streak} ${analytics.streak === 1 ? "day" : "days"}`} />
        <StatCard icon={<CalendarDays className="w-4 h-4" />} label="Today" value={`${analytics.todayCount} ${analytics.todayCount === 1 ? "entry" : "entries"}`} />
        <StatCard icon={<BookOpen className="w-4 h-4" />} label="Total entries" value={String(analytics.total)} />
        <StatCard icon={<BarChart3 className="w-4 h-4" />} label="Avg mood (14d)" value={analytics.avgMood ? `${MOOD_EMOJI[Math.round(analytics.avgMood) - 1]} ${analytics.avgMood.toFixed(1)}` : "—"} />
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        <div className="rounded-2xl border border-border bg-card p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-serif text-lg">Last 14 days</h3>
            <span className="text-xs text-muted-foreground">entries / day</span>
          </div>
          <div className="flex items-end gap-1.5 h-28">
            {analytics.days.map(d => (
              <div key={d.key} className="flex-1 flex flex-col items-center gap-1 group">
                <div className="w-full flex-1 flex items-end">
                  <div
                    className={cn("w-full rounded-md transition-soft", d.count > 0 ? "bg-primary" : "bg-muted")}
                    style={{ height: `${(d.count / analytics.maxDay) * 100}%`, minHeight: d.count > 0 ? 4 : 2 }}
                    title={`${d.key}: ${d.count}`}
                  />
                </div>
                <span className="text-[9px] text-muted-foreground">{d.label}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-card p-5">
          <h3 className="font-serif text-lg mb-3">By category</h3>
          <div className="space-y-2.5">
            {analytics.perCat.map(c => (
              <div key={c.id}>
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="flex items-center gap-2"><span className={cn("w-2.5 h-2.5 rounded-full", c.chip)} />{c.label}</span>
                  <span className="text-muted-foreground tabular-nums">{c.count}</span>
                </div>
                <div className="h-2 rounded-full bg-muted overflow-hidden">
                  <div className={cn("h-full rounded-full transition-soft", c.chip)} style={{ width: `${(c.count / analytics.maxCat) * 100}%` }} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input value={q} onChange={e => setQ(e.target.value)} placeholder="Search logs…" className="pl-9 rounded-xl" />
        </div>
        <div className="flex flex-wrap gap-1.5">
          <FilterChip active={filterCat === "all"} onClick={() => setFilterCat("all")}>All</FilterChip>
          {CATS.map(c => (
            <FilterChip key={c.id} active={filterCat === c.id} onClick={() => setFilterCat(c.id)}>
              <span className={cn("w-2 h-2 rounded-full mr-1.5 inline-block", c.chip)} />{c.label}
            </FilterChip>
          ))}
        </div>
        <Button onClick={openNew} className="rounded-xl ml-auto">New entry</Button>
      </div>

      {/* Grouped list */}
      {groups.length === 0 ? (
        <EmptyState message="No entries yet. Start logging your day." />
      ) : (
        <div className="space-y-6">
          {groups.map(([date, items]) => (
            <div key={date}>
              <div className="flex items-baseline gap-3 mb-2">
                <h3 className="font-serif text-lg">{new Date(date + "T00:00").toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}</h3>
                <span className="text-xs text-muted-foreground">{items.length} {items.length === 1 ? "entry" : "entries"}</span>
              </div>
              <div className="grid sm:grid-cols-2 gap-3">
                {items.map(d => {
                  const cat = CATS.find(c => c.id === d.category)!;
                  return (
                    <div key={d.id} onClick={() => edit(d)} className="group cursor-pointer rounded-2xl border border-border bg-card p-4 hover:shadow-md transition-soft">
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <span className={cn("text-[10px] px-2 py-0.5 rounded-full font-medium text-foreground/80", cat.chip)}>{cat.label}</span>
                        <div className="flex items-center gap-2">
                          {d.mood && <span title="Mood">{MOOD_EMOJI[d.mood - 1]}</span>}
                          <button onClick={e => { e.stopPropagation(); edit(d); }} aria-label="Edit entry" className="opacity-0 group-hover:opacity-100 text-foreground/40 hover:text-foreground transition-soft"><Pencil className="w-3.5 h-3.5" /></button>
                          <button onClick={e => { e.stopPropagation(); remove(d.id); }} aria-label="Delete entry" className="opacity-0 group-hover:opacity-100 text-foreground/40 hover:text-destructive transition-soft"><Trash2 className="w-3.5 h-3.5" /></button>
                        </div>
                      </div>
                      <h4 className="font-serif text-base leading-snug mb-1">{d.title || "Untitled"}</h4>
                      {d.body && (
                        <div
                          className="text-sm text-foreground/75 line-clamp-3 prose-sm max-w-none"
                          dangerouslySetInnerHTML={{ __html: renderMarkdown(d.body) }}
                        />
                      )}
                      {d.tags && d.tags.length > 0 && (
                        <div className="flex flex-wrap gap-1 mt-2">
                          {d.tags.map(t => <span key={t} className="text-[10px] px-1.5 py-0.5 rounded-md bg-muted text-muted-foreground">#{t}</span>)}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="rounded-2xl max-w-2xl">
          <DialogHeader>
            <DialogTitle className="font-serif">{editId ? "Edit entry" : "New entry"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-muted-foreground">Date</label>
                <Input type="date" value={dDate} onChange={e => setDDate(e.target.value)} className="rounded-xl mt-1" />
              </div>
              <div>
                <label className="text-xs text-muted-foreground">Category</label>
                <div className="flex flex-wrap gap-1.5 mt-1.5">
                  {CATS.map(c => (
                    <button key={c.id} type="button" onClick={() => setDCat(c.id)} className={cn("text-xs px-2.5 py-1.5 rounded-full transition-soft", dCat === c.id ? cn(c.chip, "ring-2 ring-foreground/40") : "bg-muted text-muted-foreground hover:bg-muted/70")}>
                      {c.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <Input placeholder="Title (e.g. Shipped feature X, or Friday status)" value={dTitle} onChange={e => setDTitle(e.target.value)} className="rounded-xl text-lg font-serif" autoFocus />
            <Textarea placeholder="What happened today? Markdown supported." value={dBody} onChange={e => setDBody(e.target.value)} className="rounded-xl min-h-[160px] font-mono text-sm" />
            <Input placeholder="Tags, comma separated (e.g. work, learning)" value={dTags} onChange={e => setDTags(e.target.value)} className="rounded-xl" />
            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground">Mood:</span>
              {[1, 2, 3, 4, 5].map(m => (
                <button key={m} type="button" onClick={() => setDMood(m as DailyLog["mood"])} aria-label={`Mood ${m} of 5`} className={cn("w-8 h-8 rounded-full text-lg transition-soft hover:bg-muted", dMood === m && "bg-muted ring-2 ring-foreground/40")}>
                  {MOOD_EMOJI[m - 1]}
                </button>
              ))}
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)} className="rounded-xl">Cancel</Button>
            <Button onClick={save} className="rounded-xl">Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function StatCard({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-border bg-card p-4">
      <div className="flex items-center gap-2 text-xs text-muted-foreground">{icon}{label}</div>
      <div className="font-serif text-2xl mt-1">{value}</div>
    </div>
  );
}

function FilterChip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick} className={cn("text-xs px-3 py-1.5 rounded-full transition-soft border", active ? "bg-foreground text-background border-foreground" : "bg-card text-foreground/70 border-border hover:bg-muted")}>
      {children}
    </button>
  );
}
