import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ChevronLeft, ChevronRight, Plus, Repeat, Pencil, Trash2, LayoutTemplate, Save, FileDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { uid } from "@/lib/storage";
import { toast } from "@/hooks/use-toast";

interface Props { newTick: number }

type Category = "work" | "study" | "personal" | "health" | "other";
type Repeat = "none" | "daily" | "weekly" | "custom";

interface ScheduleItem {
  id: string;
  title: string;
  startTime: string; // HH:MM
  endTime: string;
  category: Category;
  color: 1 | 2 | 3 | 4 | 5 | 6;
  repeat: Repeat;
  customDays?: number[]; // 0-6 (Sun..Sat)
  notes?: string;
  // for recurring items: anchor + skip dates
  anchorDate?: string; // YYYY-MM-DD it was created
  pausedDates?: string[];
}

interface Template {
  id: string;
  name: string;
  items: Omit<ScheduleItem, "id" | "pausedDates">[];
}

interface Store {
  days: Record<string, ScheduleItem[]>;     // one-time items keyed by date
  recurring: ScheduleItem[];                // items with repeat != none
  templates: Template[];
}

const STORAGE_KEY = "focusly_daily_tracker";
const TPL_KEY = "focusly_tracker_templates";

const CATEGORY_COLOR: Record<Category, 1 | 2 | 3 | 4 | 5 | 6> = {
  work: 1, study: 4, personal: 3, health: 2, other: 5,
};
const CATEGORY_LABEL: Record<Category, string> = {
  work: "Work", study: "Study", personal: "Personal", health: "Health", other: "Other",
};

/* ---------- helpers ---------- */
const pad = (n: number) => String(n).padStart(2, "0");
const dateKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const shift = (d: Date, delta: number) => { const x = new Date(d); x.setDate(x.getDate() + delta); return x; };
const toMin = (hhmm: string) => { const [h, m] = hhmm.split(":").map(Number); return h * 60 + m; };
const fmtTime = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  const ap = h >= 12 ? "PM" : "AM";
  const hh = ((h + 11) % 12) + 1;
  return `${hh}:${pad(m)} ${ap}`;
};

const SLOTS: string[] = (() => {
  const out: string[] = [];
  for (let h = 5; h < 24; h++) for (const m of [0, 30]) out.push(`${pad(h)}:${pad(m)}`);
  return out;
})();

function loadStore(): Store {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const tpl = localStorage.getItem(TPL_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    const templates = tpl ? JSON.parse(tpl) : (parsed.templates ?? []);
    return {
      days: parsed.days ?? {},
      recurring: parsed.recurring ?? [],
      templates: templates ?? [],
    };
  } catch {
    return { days: {}, recurring: [], templates: [] };
  }
}
function saveStore(s: Store) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ days: s.days, recurring: s.recurring }));
    localStorage.setItem(TPL_KEY, JSON.stringify(s.templates));
  } catch {}
}

function itemAppliesOn(item: ScheduleItem, date: Date): boolean {
  if (item.repeat === "none") return false;
  const dk = dateKey(date);
  if (item.pausedDates?.includes(dk)) return false;
  if (item.anchorDate && dk < item.anchorDate) return false;
  if (item.repeat === "daily") return true;
  if (item.repeat === "weekly") {
    if (!item.anchorDate) return false;
    const anchor = new Date(item.anchorDate + "T00:00:00");
    return anchor.getDay() === date.getDay();
  }
  if (item.repeat === "custom") return !!item.customDays?.includes(date.getDay());
  return false;
}

function itemsForDate(store: Store, date: Date): ScheduleItem[] {
  const dk = dateKey(date);
  const oneOff = store.days[dk] ?? [];
  const rec = store.recurring.filter(i => itemAppliesOn(i, date));
  return [...oneOff, ...rec].sort((a, b) => toMin(a.startTime) - toMin(b.startTime));
}

/* ---------- view ---------- */

export function DailyTrackerView({ newTick }: Props) {
  const [store, setStore] = useState<Store>(() => loadStore());
  const [cursor, setCursor] = useState<Date>(new Date());
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<ScheduleItem | null>(null);
  const [defaultSlot, setDefaultSlot] = useState<string | null>(null);
  const [tplOpen, setTplOpen] = useState(false);
  const firstRender = useRef(true);

  useEffect(() => { saveStore(store); }, [store]);
  useEffect(() => {
    if (firstRender.current) { firstRender.current = false; return; }
    if (newTick > 0) { setEditing(null); setDefaultSlot(null); setDialogOpen(true); }
  }, [newTick]);

  const items = useMemo(() => itemsForDate(store, cursor), [store, cursor]);
  const dk = dateKey(cursor);
  const isToday = dk === dateKey(new Date());

  /* day summary */
  const summary = useMemo(() => {
    const totalMin = items.reduce((s, i) => s + Math.max(0, toMin(i.endTime) - toMin(i.startTime)), 0);
    const hourCounts: Record<number, number> = {};
    items.forEach(i => {
      const start = Math.floor(toMin(i.startTime) / 60);
      const end = Math.ceil(toMin(i.endTime) / 60);
      for (let h = start; h < end; h++) hourCounts[h] = (hourCounts[h] ?? 0) + 1;
    });
    let busiest = -1, max = 0;
    for (const h in hourCounts) if (hourCounts[+h] > max) { max = hourCounts[+h]; busiest = +h; }
    const heat: number[] = [];
    for (let h = 5; h < 24; h++) heat.push(hourCounts[h] ?? 0);
    return {
      hours: (totalMin / 60).toFixed(1),
      count: items.length,
      busiest: busiest >= 0 ? `${((busiest + 11) % 12) + 1}${busiest >= 12 ? "PM" : "AM"}` : "—",
      heat,
      maxHeat: Math.max(1, ...heat),
    };
  }, [items]);

  /* CRUD */
  const upsertItem = (data: Omit<ScheduleItem, "id" | "color"> & { id?: string }) => {
    const id = data.id ?? uid();
    const color = CATEGORY_COLOR[data.category];
    const item: ScheduleItem = {
      ...data, id, color,
      anchorDate: data.repeat !== "none" ? (data.anchorDate ?? dk) : undefined,
    };
    setStore(s => {
      // determine where original was stored (if editing)
      const days = { ...s.days };
      let recurring = [...s.recurring];
      if (data.id) {
        // remove old occurrence
        Object.keys(days).forEach(k => { days[k] = days[k].filter(i => i.id !== data.id); });
        recurring = recurring.filter(i => i.id !== data.id);
      }
      if (item.repeat === "none") {
        days[dk] = [...(days[dk] ?? []), item];
      } else {
        recurring.push(item);
      }
      return { ...s, days, recurring };
    });
  };

  const deleteItem = (item: ScheduleItem, scope: "today" | "all" = "all") => {
    setStore(s => {
      if (item.repeat !== "none" && scope === "today") {
        const recurring = s.recurring.map(i => i.id === item.id
          ? { ...i, pausedDates: [...(i.pausedDates ?? []), dk] } : i);
        return { ...s, recurring };
      }
      if (item.repeat !== "none") {
        return { ...s, recurring: s.recurring.filter(i => i.id !== item.id) };
      }
      const days = { ...s.days };
      days[dk] = (days[dk] ?? []).filter(i => i.id !== item.id);
      return { ...s, days };
    });
  };

  /* templates */
  const saveAsTemplate = () => {
    const name = prompt("Template name (e.g. Weekday Routine):");
    if (!name?.trim()) return;
    const tpl: Template = {
      id: uid(),
      name: name.trim(),
      items: items.map(({ id, pausedDates, ...rest }) => rest),
    };
    setStore(s => ({ ...s, templates: [...s.templates, tpl] }));
    toast({ title: "Template saved", description: `${tpl.items.length} item(s) saved as “${tpl.name}”.` });
  };

  const loadTemplate = (tpl: Template) => {
    setStore(s => {
      const days = { ...s.days };
      const existingOneOff = days[dk] ?? [];
      const newItems: ScheduleItem[] = tpl.items
        .filter(t => t.repeat === "none")
        .map(t => ({ ...t, id: uid(), repeat: "none" as const }));
      const recurringFromTpl: ScheduleItem[] = tpl.items
        .filter(t => t.repeat !== "none")
        .map(t => ({ ...t, id: uid(), anchorDate: dk }));
      days[dk] = [...existingOneOff, ...newItems];
      return { ...s, days, recurring: [...s.recurring, ...recurringFromTpl] };
    });
    setTplOpen(false);
    toast({ title: "Template loaded", description: `${tpl.items.length} item(s) added to ${dk}.` });
  };

  const deleteTemplate = (id: string) => {
    if (!confirm("Delete this template?")) return;
    setStore(s => ({ ...s, templates: s.templates.filter(t => t.id !== id) }));
  };

  /* render */
  const itemsBySlot: Record<string, ScheduleItem[]> = {};
  for (const slot of SLOTS) itemsBySlot[slot] = [];
  items.forEach(i => {
    // find nearest slot at or before startTime
    const start = toMin(i.startTime);
    let chosen = SLOTS[0];
    for (const s of SLOTS) { if (toMin(s) <= start) chosen = s; else break; }
    itemsBySlot[chosen].push(i);
  });

  const headerLabel = cursor.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });

  return (
    <div className="space-y-5">
      {/* Day nav + actions */}
      <div className="flex flex-wrap items-center gap-3 justify-between">
        <div className="flex items-center gap-2">
          <button onClick={() => setCursor(shift(cursor, -1))} className="p-2 rounded-xl hover:bg-muted transition-colors" aria-label="Previous day">
            <ChevronLeft className="w-4 h-4" />
          </button>
          <div className="text-center min-w-[200px]">
            <div className="font-serif text-xl leading-tight">{headerLabel}</div>
            <div className="text-xs text-muted-foreground">{isToday ? "Today" : dk}</div>
          </div>
          <button onClick={() => setCursor(shift(cursor, 1))} className="p-2 rounded-xl hover:bg-muted transition-colors" aria-label="Next day">
            <ChevronRight className="w-4 h-4" />
          </button>
          {!isToday && (
            <Button variant="ghost" size="sm" className="rounded-xl" onClick={() => setCursor(new Date())}>Today</Button>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" className="rounded-xl" onClick={() => setTplOpen(true)}>
            <LayoutTemplate className="w-4 h-4 mr-1" /> Templates
          </Button>
          <Button variant="outline" size="sm" className="rounded-xl" onClick={saveAsTemplate} disabled={items.length === 0}>
            <Save className="w-4 h-4 mr-1" /> Save day as template
          </Button>
          <Button size="sm" className="rounded-xl" onClick={() => { setEditing(null); setDefaultSlot(null); setDialogOpen(true); }}>
            <Plus className="w-4 h-4 mr-1" /> Add item
          </Button>
        </div>
      </div>

      {/* Summary header */}
      <div className="rounded-3xl border border-border p-5 shadow-soft bg-card">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-3">
          <Stat label="Scheduled" value={`${summary.hours}h`} />
          <Stat label="Items" value={String(summary.count)} />
          <Stat label="Busiest hour" value={summary.busiest} />
          <Stat label="Density" value={summary.count === 0 ? "Free" : summary.count <= 3 ? "Light" : summary.count <= 7 ? "Balanced" : "Heavy"} />
        </div>
        <div className="flex items-end gap-[3px] h-10">
          {summary.heat.map((v, idx) => (
            <div key={idx} className="flex-1 rounded-sm transition-all"
              style={{
                height: `${Math.max(6, (v / summary.maxHeat) * 100)}%`,
                background: v === 0 ? "hsl(var(--muted))" : `hsl(var(--primary) / ${0.3 + Math.min(0.7, v / summary.maxHeat * 0.7)})`,
              }}
              title={`${((idx + 5 + 11) % 12) + 1}${(idx + 5) >= 12 ? "PM" : "AM"}: ${v} item${v === 1 ? "" : "s"}`}
            />
          ))}
        </div>
        <div className="flex justify-between text-[10px] text-muted-foreground mt-1">
          <span>5 AM</span><span>12 PM</span><span>11 PM</span>
        </div>
      </div>

      {/* Timeline */}
      <div className="rounded-3xl border border-border overflow-hidden bg-card">
        {SLOTS.map((slot, idx) => {
          const slotItems = itemsBySlot[slot];
          const hour = parseInt(slot.split(":")[0]);
          const isAM = hour < 12;
          const isHourMark = slot.endsWith(":00");
          return (
            <div key={slot}
              className={cn(
                "flex items-stretch border-b border-border/40 last:border-b-0 transition-colors",
                isAM ? "bg-background" : "bg-muted/30",
                slotItems.length === 0 && "hover:bg-muted/40 cursor-pointer",
              )}
              style={{ minHeight: 48 }}
              onClick={() => {
                if (slotItems.length === 0) {
                  setEditing(null); setDefaultSlot(slot); setDialogOpen(true);
                }
              }}
            >
              <div className={cn(
                "w-20 shrink-0 px-3 py-2 text-xs border-r border-border/40 flex items-start",
                isHourMark ? "text-foreground font-medium" : "text-muted-foreground/60",
              )}>
                {isHourMark ? fmtTime(slot) : ""}
              </div>
              <div className="flex-1 p-1.5 flex flex-col gap-1.5">
                {slotItems.length === 0 ? (
                  <div className="text-[11px] text-muted-foreground/40 italic px-2 py-1.5 select-none">tap to add</div>
                ) : slotItems.map(item => (
                  <ScheduleCard
                    key={item.id + dk}
                    item={item}
                    onEdit={() => { setEditing(item); setDefaultSlot(null); setDialogOpen(true); }}
                    onDelete={() => {
                      if (item.repeat !== "none") {
                        const choice = window.prompt("Delete this recurring item — type 'today' to skip just today, or 'all' to remove from all days.", "today");
                        if (!choice) return;
                        const c = choice.trim().toLowerCase();
                        if (c === "today" || c === "all") deleteItem(item, c as any);
                      } else {
                        if (confirm("Delete this item?")) deleteItem(item);
                      }
                    }}
                  />
                ))}
              </div>
            </div>
          );
        })}
      </div>

      <ItemDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        editing={editing}
        defaultSlot={defaultSlot}
        onSubmit={(data) => { upsertItem(data); setDialogOpen(false); }}
      />

      <TemplatesDialog
        open={tplOpen}
        onOpenChange={setTplOpen}
        templates={store.templates}
        onLoad={loadTemplate}
        onDelete={deleteTemplate}
      />
    </div>
  );
}

/* ---------- subcomponents ---------- */

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-xs text-muted-foreground uppercase tracking-wider">{label}</div>
      <div className="font-serif text-lg mt-0.5">{value}</div>
    </div>
  );
}

function ScheduleCard({ item, onEdit, onDelete }: { item: ScheduleItem; onEdit: () => void; onDelete: () => void }) {
  return (
    <div
      className="group rounded-xl px-3 py-2 border flex items-center gap-2 animate-fade-in"
      style={{
        background: `hsl(var(--note-${item.color}) / 0.5)`,
        borderColor: `hsl(var(--note-${item.color}))`,
      }}
    >
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1.5">
          <span className="text-sm font-medium truncate">{item.title}</span>
          {item.repeat !== "none" && <Repeat className="w-3 h-3 text-muted-foreground shrink-0" />}
        </div>
        <div className="text-[11px] text-muted-foreground flex items-center gap-1.5 flex-wrap">
          <span>{fmtTime(item.startTime)} – {fmtTime(item.endTime)}</span>
          <span>·</span>
          <span>{CATEGORY_LABEL[item.category]}</span>
          {item.notes && <><span>·</span><span className="truncate">{item.notes}</span></>}
        </div>
      </div>
      <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity focus-within:opacity-100">
        <button onClick={(e) => { e.stopPropagation(); onEdit(); }}
          className="p-1.5 rounded-lg hover:bg-background/60" aria-label="Edit">
          <Pencil className="w-3.5 h-3.5" />
        </button>
        <button onClick={(e) => { e.stopPropagation(); onDelete(); }}
          className="p-1.5 rounded-lg hover:bg-background/60" aria-label="Delete">
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}

function ItemDialog({
  open, onOpenChange, editing, defaultSlot, onSubmit,
}: {
  open: boolean;
  onOpenChange: (b: boolean) => void;
  editing: ScheduleItem | null;
  defaultSlot: string | null;
  onSubmit: (data: Omit<ScheduleItem, "id" | "color"> & { id?: string }) => void;
}) {
  const [title, setTitle] = useState("");
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("10:00");
  const [category, setCategory] = useState<Category>("work");
  const [repeat, setRepeat] = useState<Repeat>("none");
  const [customDays, setCustomDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [notes, setNotes] = useState("");

  useEffect(() => {
    if (!open) return;
    if (editing) {
      setTitle(editing.title);
      setStartTime(editing.startTime);
      setEndTime(editing.endTime);
      setCategory(editing.category);
      setRepeat(editing.repeat);
      setCustomDays(editing.customDays ?? [1, 2, 3, 4, 5]);
      setNotes(editing.notes ?? "");
    } else {
      const s = defaultSlot ?? "09:00";
      const startM = toMin(s);
      const endM = Math.min(23 * 60 + 59, startM + 60);
      setTitle("");
      setStartTime(s);
      setEndTime(`${pad(Math.floor(endM / 60))}:${pad(endM % 60)}`);
      setCategory("work");
      setRepeat("none");
      setCustomDays([1, 2, 3, 4, 5]);
      setNotes("");
    }
  }, [open, editing, defaultSlot]);

  const submit = () => {
    if (!title.trim()) { toast({ title: "Title required" }); return; }
    if (toMin(endTime) <= toMin(startTime)) { toast({ title: "End time must be after start time" }); return; }
    onSubmit({
      id: editing?.id,
      title: title.trim(),
      startTime, endTime, category, repeat,
      customDays: repeat === "custom" ? customDays : undefined,
      notes: notes.trim() || undefined,
      anchorDate: editing?.anchorDate,
      pausedDates: editing?.pausedDates,
    });
  };

  const dayLabels = ["S", "M", "T", "W", "T", "F", "S"];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="rounded-3xl max-w-md">
        <DialogHeader>
          <DialogTitle className="font-serif">{editing ? "Edit item" : "Add schedule item"}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 pt-2">
          <div>
            <Label>Title</Label>
            <Input value={title} onChange={e => setTitle(e.target.value)} placeholder="e.g. Deep work block"
              className="rounded-xl mt-1" autoFocus
              onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) submit(); }}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Start</Label>
              <Input type="time" value={startTime} onChange={e => setStartTime(e.target.value)} className="rounded-xl mt-1" />
            </div>
            <div>
              <Label>End</Label>
              <Input type="time" value={endTime} onChange={e => setEndTime(e.target.value)} className="rounded-xl mt-1" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Category</Label>
              <Select value={category} onValueChange={(v) => setCategory(v as Category)}>
                <SelectTrigger className="rounded-xl mt-1"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {(Object.keys(CATEGORY_LABEL) as Category[]).map(c => (
                    <SelectItem key={c} value={c}>
                      <span className="inline-flex items-center gap-2">
                        <span className="w-2.5 h-2.5 rounded-full" style={{ background: `hsl(var(--note-${CATEGORY_COLOR[c]}))` }} />
                        {CATEGORY_LABEL[c]}
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Repeat</Label>
              <Select value={repeat} onValueChange={(v) => setRepeat(v as Repeat)}>
                <SelectTrigger className="rounded-xl mt-1"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">One-time</SelectItem>
                  <SelectItem value="daily">Daily</SelectItem>
                  <SelectItem value="weekly">Weekly</SelectItem>
                  <SelectItem value="custom">Custom days</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          {repeat === "custom" && (
            <div>
              <Label className="mb-1.5 block">On these days</Label>
              <div className="flex gap-1.5">
                {dayLabels.map((lbl, i) => {
                  const on = customDays.includes(i);
                  return (
                    <button key={i} type="button"
                      onClick={() => setCustomDays(on ? customDays.filter(d => d !== i) : [...customDays, i].sort())}
                      className={cn(
                        "w-9 h-9 rounded-xl border text-sm font-medium transition-colors",
                        on ? "bg-foreground text-background border-foreground" : "border-border hover:bg-muted",
                      )}
                    >{lbl}</button>
                  );
                })}
              </div>
            </div>
          )}
          <div>
            <Label>Notes (optional)</Label>
            <Textarea value={notes} onChange={e => setNotes(e.target.value)} rows={2} className="rounded-xl mt-1" />
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)} className="rounded-xl">Cancel</Button>
          <Button onClick={submit} className="rounded-xl">{editing ? "Save" : "Add item"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function TemplatesDialog({
  open, onOpenChange, templates, onLoad, onDelete,
}: {
  open: boolean; onOpenChange: (b: boolean) => void;
  templates: Template[];
  onLoad: (t: Template) => void;
  onDelete: (id: string) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="rounded-3xl max-w-md">
        <DialogHeader>
          <DialogTitle className="font-serif">Schedule templates</DialogTitle>
        </DialogHeader>
        <div className="space-y-2 pt-2 max-h-[60vh] overflow-y-auto">
          {templates.length === 0 ? (
            <p className="text-sm text-muted-foreground py-6 text-center">
              No templates yet. Build a day, then click “Save day as template”.
            </p>
          ) : templates.map(t => (
            <div key={t.id} className="flex items-center gap-2 p-3 rounded-2xl border border-border">
              <div className="flex-1 min-w-0">
                <div className="font-medium truncate">{t.name}</div>
                <div className="text-xs text-muted-foreground">{t.items.length} item{t.items.length === 1 ? "" : "s"}</div>
              </div>
              <Button size="sm" variant="outline" className="rounded-xl" onClick={() => onLoad(t)}>
                <FileDown className="w-3.5 h-3.5 mr-1" /> Load
              </Button>
              <button onClick={() => onDelete(t.id)} className="p-2 rounded-xl hover:bg-muted" aria-label="Delete template">
                <Trash2 className="w-4 h-4 text-muted-foreground" />
              </button>
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
