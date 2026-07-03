import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  ChevronLeft, ChevronRight, Plus, Repeat, Pencil, Trash2, LayoutTemplate,
  Save, FileDown, GripVertical, BookOpen, Utensils, Moon, Briefcase, Dumbbell,
  Coffee, Users, Sparkles, CalendarPlus, CopyPlus, Wand2, Loader2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { uid } from "@/lib/storage";
import { toast } from "@/hooks/use-toast";
import { useStore } from "@/lib/store";
import { supabase } from "@/integrations/supabase/client";
import {
  ScheduleItem, ScheduleCategory as Category, ScheduleRepeat as Repeat2,
  ScheduleTemplate as Template,
} from "@/lib/types";

interface Props { newTick: number }

const CATEGORY_COLOR: Record<Category, 1 | 2 | 3 | 4 | 5 | 6> = {
  work: 1, study: 4, personal: 3, health: 2, other: 5,
};
const CATEGORY_LABEL: Record<Category, string> = {
  work: "Work", study: "Study", personal: "Personal", health: "Health", other: "Other",
};

const pad = (n: number) => String(n).padStart(2, "0");
const dateKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const shift = (d: Date, delta: number) => { const x = new Date(d); x.setDate(x.getDate() + delta); return x; };
const toMin = (hhmm: string) => { const [h, m] = hhmm.split(":").map(Number); return h * 60 + m; };
const fmtMin = (mins: number) => `${pad(Math.floor(mins / 60))}:${pad(mins % 60)}`;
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

/* ---------- presets for drag ---------- */
interface Preset {
  key: string;
  title: string;
  durationMin: number;
  category: Category;
  icon: React.ComponentType<{ className?: string }>;
  defaultStart?: string;
}
const PRESETS: Preset[] = [
  { key: "sleep",   title: "Sleep",        durationMin: 480, category: "health",   icon: Moon,      defaultStart: "22:00" },
  { key: "wake",    title: "Wake & ready", durationMin: 60,  category: "personal", icon: Sparkles,  defaultStart: "06:00" },
  { key: "study",   title: "Study",        durationMin: 120, category: "study",    icon: BookOpen,  defaultStart: "07:00" },
  { key: "work",    title: "Deep work",    durationMin: 180, category: "work",     icon: Briefcase, defaultStart: "09:00" },
  { key: "meeting", title: "Meeting",      durationMin: 60,  category: "work",     icon: Users,     defaultStart: "11:00" },
  { key: "lunch",   title: "Lunch",        durationMin: 60,  category: "personal", icon: Utensils,  defaultStart: "13:00" },
  { key: "break",   title: "Break",        durationMin: 30,  category: "personal", icon: Coffee,    defaultStart: "16:00" },
  { key: "workout", title: "Workout",      durationMin: 60,  category: "health",   icon: Dumbbell,  defaultStart: "18:00" },
];

/* ---------- built-in starter templates ---------- */
const mkItem = (
  title: string, startTime: string, endTime: string, category: Category, repeat: Repeat2 = "daily", notes?: string
): Omit<ScheduleItem, "id" | "pausedDates"> => ({
  title, startTime, endTime, category, color: CATEGORY_COLOR[category], repeat, notes,
});
const BUILT_IN_TEMPLATES: { id: string; name: string; description: string; items: Omit<ScheduleItem, "id" | "pausedDates">[] }[] = [
  {
    id: "tpl-weekday",
    name: "Weekday Routine",
    description: "Balanced 9–6 workday with focus blocks and a workout.",
    items: [
      mkItem("Wake & ready", "06:30", "07:30", "personal"),
      mkItem("Deep work", "09:00", "12:00", "work"),
      mkItem("Lunch", "12:30", "13:30", "personal"),
      mkItem("Meetings", "14:00", "16:00", "work"),
      mkItem("Workout", "18:00", "19:00", "health"),
      mkItem("Sleep", "22:30", "06:30", "health"),
    ],
  },
  {
    id: "tpl-student",
    name: "Student Day",
    description: "Class + study blocks with breaks and review.",
    items: [
      mkItem("Wake & ready", "07:00", "08:00", "personal"),
      mkItem("Class / lectures", "09:00", "12:00", "study"),
      mkItem("Lunch", "12:30", "13:30", "personal"),
      mkItem("Self study", "14:00", "17:00", "study"),
      mkItem("Break", "17:00", "17:30", "personal"),
      mkItem("Revision", "19:30", "21:00", "study"),
      mkItem("Sleep", "23:00", "07:00", "health"),
    ],
  },
  {
    id: "tpl-deepwork",
    name: "Deep Work Day",
    description: "Long uninterrupted focus blocks for makers.",
    items: [
      mkItem("Morning routine", "06:30", "07:30", "personal"),
      mkItem("Deep work #1", "08:00", "11:30", "work"),
      mkItem("Lunch + walk", "11:30", "12:30", "personal"),
      mkItem("Deep work #2", "13:00", "16:00", "work"),
      mkItem("Workout", "17:00", "18:00", "health"),
      mkItem("Reading", "21:00", "22:00", "personal"),
      mkItem("Sleep", "22:30", "06:30", "health"),
    ],
  },
  {
    id: "tpl-weekend",
    name: "Weekend Reset",
    description: "Slow morning, errands, hobby time and rest.",
    items: [
      mkItem("Slow morning", "08:00", "10:00", "personal"),
      mkItem("Errands", "10:30", "12:30", "personal"),
      mkItem("Lunch", "13:00", "14:00", "personal"),
      mkItem("Hobby / project", "15:00", "17:30", "personal"),
      mkItem("Friends / family", "19:00", "21:00", "personal"),
      mkItem("Sleep", "23:30", "08:00", "health"),
    ],
  },
  {
    id: "tpl-fitness",
    name: "Fitness Focus",
    description: "Two training sessions with recovery built in.",
    items: [
      mkItem("Morning workout", "06:30", "07:45", "health"),
      mkItem("Breakfast", "08:00", "08:30", "personal"),
      mkItem("Work block", "09:30", "12:30", "work"),
      mkItem("Lunch + nap", "13:00", "14:00", "personal"),
      mkItem("Work block", "14:30", "17:30", "work"),
      mkItem("Evening session", "18:30", "19:30", "health"),
      mkItem("Sleep", "22:30", "06:30", "health"),
    ],
  },
];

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

export function DailyTrackerView({ newTick }: Props) {
  const { schedule: store, setSchedule: setStore, masterplan } = useStore();
  const [cursor, setCursor] = useState<Date>(new Date());
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<ScheduleItem | null>(null);
  const [defaultSlot, setDefaultSlot] = useState<string | null>(null);
  const [tplOpen, setTplOpen] = useState(false);
  const [dropSlot, setDropSlot] = useState<string | null>(null);
  const [moveItem, setMoveItem] = useState<ScheduleItem | null>(null);
  const [aiOpen, setAiOpen] = useState(false);
  const firstRender = useRef(true);

  useEffect(() => {
    if (firstRender.current) { firstRender.current = false; return; }
    if (newTick > 0) { setEditing(null); setDefaultSlot(null); setDialogOpen(true); }
  }, [newTick]);

  // Auto-scroll the window while dragging near the top/bottom edges so users
  // can drop onto slots that are off-screen.
  useEffect(() => {
    let raf: number | null = null;
    let vy = 0;
    const tick = () => {
      if (vy !== 0) {
        window.scrollBy(0, vy);
        raf = requestAnimationFrame(tick);
      } else {
        raf = null;
      }
    };
    const onDragOver = (e: DragEvent) => {
      const edge = 90;
      const h = window.innerHeight;
      const y = e.clientY;
      if (y < edge) vy = -Math.ceil((edge - y) / 6);
      else if (y > h - edge) vy = Math.ceil((y - (h - edge)) / 6);
      else vy = 0;
      if (vy !== 0 && raf === null) raf = requestAnimationFrame(tick);
    };
    const stop = () => { vy = 0; if (raf) { cancelAnimationFrame(raf); raf = null; } };
    window.addEventListener("dragover", onDragOver);
    window.addEventListener("dragend", stop);
    window.addEventListener("drop", stop);
    return () => {
      window.removeEventListener("dragover", onDragOver);
      window.removeEventListener("dragend", stop);
      window.removeEventListener("drop", stop);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  const dk = dateKey(cursor);
  const isToday = dk === dateKey(new Date());

  // Virtual schedule items sourced from Masterplan (active items for this date).
  const masterplanItems = useMemo<ScheduleItem[]>(() => {
    if (!masterplan?.tasks?.length) return [];
    const mpStart = masterplan.settings.startDate;
    const globalDays = masterplan.settings.goalDays;
    return masterplan.tasks
      .map((t) => {
        const start = t.startDate || mpStart;
        const days = Math.max(1, t.days ?? globalDays);
        const endDateObj = new Date(start + "T00:00:00");
        endDateObj.setDate(endDateObj.getDate() + days - 1);
        const endStr = dateKey(endDateObj);
        if (dk < start || dk > endStr) return null;
        const hours = masterplan.plan[dk]?.[t.id] ?? t.scheduled;
        if (!hours || hours <= 0) return null;
        const timeStr = masterplan.times?.[dk]?.[t.id] ?? t.startTime;
        if (!timeStr || !/^\d{2}:\d{2}$/.test(timeStr)) return null;
        const startM = toMin(timeStr);
        const endM = Math.min(23 * 60 + 59, startM + Math.round(hours * 60));
        const item: ScheduleItem = {
          id: `mp:${t.id}`,
          title: `${t.emoji || "📚"} ${t.title}`,
          startTime: timeStr,
          endTime: fmtMin(endM),
          category: "study",
          color: CATEGORY_COLOR.study,
          repeat: "none",
          notes: `Masterplan · ${hours}h`,
        };
        return item;
      })
      .filter((x): x is ScheduleItem => !!x);
  }, [masterplan, dk]);

  const items = useMemo(() => {
    const oneOff = store.days[dk] ?? [];
    const rec = store.recurring.filter(i => itemAppliesOn(i, cursor));
    return [...oneOff, ...rec, ...masterplanItems].sort((a, b) => toMin(a.startTime) - toMin(b.startTime));
  }, [store, cursor, dk, masterplanItems]);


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
      const days = { ...s.days };
      let recurring = [...s.recurring];
      if (data.id) {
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

  /* move an existing item to a slot (changes start; keeps duration). For recurring, edits in place. */
  const moveItemToSlot = (item: ScheduleItem, slot: string) => {
    const duration = toMin(item.endTime) - toMin(item.startTime);
    const startM = toMin(slot);
    const endM = Math.min(23 * 60 + 59, startM + Math.max(15, duration));
    setStore(s => {
      const days = { ...s.days };
      let recurring = [...s.recurring];
      if (item.repeat === "none") {
        days[dk] = (days[dk] ?? []).map(i => i.id === item.id
          ? { ...i, startTime: slot, endTime: fmtMin(endM) } : i);
      } else {
        recurring = recurring.map(i => i.id === item.id
          ? { ...i, startTime: slot, endTime: fmtMin(endM) } : i);
      }
      return { ...s, days, recurring };
    });
  };

  /* drop preset onto slot */
  const dropPresetOnSlot = (presetKey: string, slot: string) => {
    const preset = PRESETS.find(p => p.key === presetKey);
    if (!preset) return;
    const startM = toMin(slot);
    const endM = Math.min(23 * 60 + 59, startM + preset.durationMin);
    const item: ScheduleItem = {
      id: uid(),
      title: preset.title,
      startTime: slot,
      endTime: fmtMin(endM),
      category: preset.category,
      color: CATEGORY_COLOR[preset.category],
      repeat: "none",
    };
    setStore(s => {
      const days = { ...s.days };
      days[dk] = [...(days[dk] ?? []), item];
      return { ...s, days };
    });
    toast({ title: `Added ${preset.title}`, description: `${fmtTime(item.startTime)} – ${fmtTime(item.endTime)}` });
  };

  /* push / copy an item to another date */
  const pushItemToDate = (item: ScheduleItem, targetDate: string, mode: "move" | "copy") => {
    setStore(s => {
      const days = { ...s.days };
      const copy: ScheduleItem = { ...item, id: uid(), repeat: "none", anchorDate: undefined, pausedDates: undefined };
      days[targetDate] = [...(days[targetDate] ?? []), copy];
      if (mode === "move") {
        if (item.repeat === "none") {
          days[dk] = (days[dk] ?? []).filter(i => i.id !== item.id);
          return { ...s, days };
        } else {
          // skip today for recurring
          const recurring = s.recurring.map(i => i.id === item.id
            ? { ...i, pausedDates: [...(i.pausedDates ?? []), dk] } : i);
          return { ...s, days, recurring };
        }
      }
      return { ...s, days };
    });
    toast({ title: mode === "move" ? "Moved to date" : "Copied to date", description: targetDate });
  };

  /* AI assistant — apply structured actions returned by the edge function */
  type AiAction =
    | { action: "add"; title: string; startTime: string; endTime: string; category?: Category; repeat?: Repeat2; notes?: string }
    | { action: "update"; id: string; title?: string; startTime?: string; endTime?: string; category?: Category; repeat?: Repeat2; notes?: string }
    | { action: "delete"; id: string };

  const applyAiActions = (actions: AiAction[]) => {
    let added = 0, updated = 0, removed = 0;
    setStore(s => {
      const days = { ...s.days };
      let recurring = [...s.recurring];
      const dayList = [...(days[dk] ?? [])];
      const findExisting = (id: string) => {
        const di = dayList.findIndex(i => i.id === id);
        if (di >= 0) return { kind: "day" as const, idx: di, item: dayList[di] };
        const ri = recurring.findIndex(i => i.id === id);
        if (ri >= 0) return { kind: "rec" as const, idx: ri, item: recurring[ri] };
        return null;
      };
      for (const a of actions) {
        if (a.action === "add") {
          const cat = (a.category ?? "personal") as Category;
          const rep = (a.repeat ?? "none") as Repeat2;
          const item: ScheduleItem = {
            id: uid(),
            title: a.title,
            startTime: a.startTime,
            endTime: a.endTime,
            category: cat,
            color: CATEGORY_COLOR[cat],
            repeat: rep,
            notes: a.notes,
            anchorDate: rep !== "none" ? dk : undefined,
          };
          if (rep === "none") dayList.push(item);
          else recurring.push(item);
          added++;
        } else if (a.action === "update") {
          const found = findExisting(a.id);
          if (!found) continue;
          const cat = (a.category ?? found.item.category) as Category;
          const next: ScheduleItem = {
            ...found.item,
            title: a.title ?? found.item.title,
            startTime: a.startTime ?? found.item.startTime,
            endTime: a.endTime ?? found.item.endTime,
            category: cat,
            color: CATEGORY_COLOR[cat],
            repeat: (a.repeat ?? found.item.repeat) as Repeat2,
            notes: a.notes ?? found.item.notes,
          };
          if (found.kind === "day") dayList[found.idx] = next;
          else recurring[found.idx] = next;
          updated++;
        } else if (a.action === "delete") {
          const found = findExisting(a.id);
          if (!found) continue;
          if (found.kind === "day") dayList.splice(found.idx, 1);
          else recurring.splice(found.idx, 1);
          removed++;
        }
      }
      days[dk] = dayList;
      return { ...s, days, recurring };
    });
    toast({ title: "Schedule updated", description: `${added} added · ${updated} updated · ${removed} removed` });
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
    toast({ title: "Template saved", description: `${tpl.items.length} item(s) saved as "${tpl.name}".` });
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
          <Button variant="outline" size="sm" className="rounded-xl" onClick={() => setAiOpen(true)}>
            <Wand2 className="w-4 h-4 mr-1" /> AI assistant
          </Button>
          <Button variant="outline" size="sm" className="rounded-xl" onClick={() => setTplOpen(true)}>
            <LayoutTemplate className="w-4 h-4 mr-1" /> Templates
          </Button>
          <Button variant="outline" size="sm" className="rounded-xl" onClick={saveAsTemplate} disabled={items.length === 0}>
            <Save className="w-4 h-4 mr-1" /> Save day
          </Button>
          <Button size="sm" className="rounded-xl" onClick={() => { setEditing(null); setDefaultSlot(null); setDialogOpen(true); }}>
            <Plus className="w-4 h-4 mr-1" /> Add item
          </Button>
        </div>
      </div>

      {/* Presets — draggable chips */}
      <div className="rounded-3xl border border-border p-4 bg-card">
        <div className="flex items-center justify-between mb-2.5">
          <div>
            <div className="text-sm font-medium">Quick presets</div>
            <div className="text-[11px] text-muted-foreground">Drag onto any time slot below. Items can span multiple hours (e.g. Sleep 10 PM – 6 AM).</div>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {PRESETS.map(p => {
            const Icon = p.icon;
            const color = CATEGORY_COLOR[p.category];
            return (
              <button
                key={p.key}
                type="button"
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.setData("application/x-focusly-preset", p.key);
                  e.dataTransfer.effectAllowed = "copy";
                }}
                onClick={() => dropPresetOnSlot(p.key, p.defaultStart ?? "09:00")}
                className="group flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-medium cursor-grab active:cursor-grabbing transition-all hover:shadow-soft hover:-translate-y-0.5"
                style={{
                  background: `hsl(var(--note-${color}) / 0.4)`,
                  borderColor: `hsl(var(--note-${color}))`,
                }}
                title={`Drag to add ${p.title} (${Math.round(p.durationMin / 60 * 10) / 10}h)`}
              >
                <GripVertical className="w-3 h-3 opacity-50 group-hover:opacity-100" />
                <Icon className="w-3.5 h-3.5" />
                <span>{p.title}</span>
                <span className="text-[10px] text-muted-foreground">{Math.round(p.durationMin / 60 * 10) / 10}h</span>
              </button>
            );
          })}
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
        {SLOTS.map((slot) => {
          const slotItems = itemsBySlot[slot];
          const hour = parseInt(slot.split(":")[0]);
          const isAM = hour < 12;
          const isHourMark = slot.endsWith(":00");
          const isDropTarget = dropSlot === slot;
          return (
            <div key={slot}
              className={cn(
                "flex items-stretch border-b border-border/40 last:border-b-0 transition-colors",
                isAM ? "bg-background" : "bg-muted/30",
                slotItems.length === 0 && "hover:bg-muted/40 cursor-pointer",
                isDropTarget && "bg-primary/15 ring-1 ring-primary/40",
              )}
              style={{ minHeight: 48 }}
              onClick={() => {
                if (slotItems.length === 0) {
                  setEditing(null); setDefaultSlot(slot); setDialogOpen(true);
                }
              }}
              onDragOver={(e) => {
                e.preventDefault();
                e.dataTransfer.dropEffect = "copy";
                if (dropSlot !== slot) setDropSlot(slot);
              }}
              onDragLeave={() => { if (dropSlot === slot) setDropSlot(null); }}
              onDrop={(e) => {
                e.preventDefault();
                setDropSlot(null);
                const presetKey = e.dataTransfer.getData("application/x-focusly-preset");
                const itemId = e.dataTransfer.getData("application/x-focusly-item");
                if (presetKey) dropPresetOnSlot(presetKey, slot);
                else if (itemId) {
                  const it = items.find(i => i.id === itemId);
                  if (it) moveItemToSlot(it, slot);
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
                  <div className="text-[11px] text-muted-foreground/40 italic px-2 py-1.5 select-none">
                    {isDropTarget ? "drop here" : "tap or drag here"}
                  </div>
                ) : slotItems.map(item => {
                  const isMp = item.id.startsWith("mp:");
                  return (
                    <ScheduleCard
                      key={item.id + dk}
                      item={item}
                      onEdit={() => {
                        if (isMp) { toast({ title: "Edit in Masterplan", description: "Open the Masterplan tab to change this item." }); return; }
                        setEditing(item); setDefaultSlot(null); setDialogOpen(true);
                      }}
                      onMove={() => { if (isMp) return; setMoveItem(item); }}
                      onDelete={() => {
                        if (isMp) { toast({ title: "Masterplan item", description: "Remove or reschedule it from the Masterplan tab." }); return; }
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
                  );
                })}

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
        builtIn={BUILT_IN_TEMPLATES}
        onLoad={loadTemplate}
        onDelete={deleteTemplate}
      />

      <MoveDialog
        item={moveItem}
        onClose={() => setMoveItem(null)}
        currentDk={dk}
        onSubmit={(date, mode) => { if (moveItem) pushItemToDate(moveItem, date, mode); setMoveItem(null); }}
      />

      <AiAssistantDialog
        open={aiOpen}
        onOpenChange={setAiOpen}
        currentItems={items}
        dateLabel={headerLabel}
        onApply={(actions) => { applyAiActions(actions); setAiOpen(false); }}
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

function ScheduleCard({ item, onEdit, onDelete, onMove }: { item: ScheduleItem; onEdit: () => void; onDelete: () => void; onMove: () => void }) {
  return (
    <div
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData("application/x-focusly-item", item.id);
        e.dataTransfer.effectAllowed = "move";
      }}
      className="group rounded-xl px-3 py-2 border flex items-center gap-2 animate-fade-in cursor-grab active:cursor-grabbing"
      style={{
        background: `hsl(var(--note-${item.color}) / 0.5)`,
        borderColor: `hsl(var(--note-${item.color}))`,
      }}
    >
      <GripVertical className="w-3.5 h-3.5 opacity-40 shrink-0" />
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
        <button onClick={(e) => { e.stopPropagation(); onMove(); }}
          className="p-1.5 rounded-lg hover:bg-background/60" aria-label="Move or copy to another day" title="Move or copy to another day">
          <CalendarPlus className="w-3.5 h-3.5" />
        </button>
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
  const [repeat, setRepeat] = useState<Repeat2>("none");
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

  const setDuration = (mins: number) => {
    const startM = toMin(startTime);
    setEndTime(fmtMin(Math.min(23 * 60 + 59, startM + mins)));
  };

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
  const durMin = Math.max(0, toMin(endTime) - toMin(startTime));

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
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <Label className="text-xs">Quick duration</Label>
              <span className="text-[11px] text-muted-foreground">{(durMin / 60).toFixed(1)}h block</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {[30, 60, 90, 120, 180, 240, 300, 480].map(m => (
                <button key={m} type="button" onClick={() => setDuration(m)}
                  className="px-2.5 py-1 rounded-full border text-xs hover:bg-muted">
                  {m < 60 ? `${m}m` : `${m / 60}h`}
                </button>
              ))}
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
              <Select value={repeat} onValueChange={(v) => setRepeat(v as Repeat2)}>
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
  open, onOpenChange, templates, builtIn, onLoad, onDelete,
}: {
  open: boolean; onOpenChange: (b: boolean) => void;
  templates: Template[];
  builtIn: { id: string; name: string; description: string; items: Omit<ScheduleItem, "id" | "pausedDates">[] }[];
  onLoad: (t: Template) => void;
  onDelete: (id: string) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="rounded-3xl max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-serif">Schedule templates</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 pt-2 max-h-[65vh] overflow-y-auto">
          <div>
            <div className="text-xs uppercase tracking-wider text-muted-foreground mb-2">Starter templates</div>
            <div className="grid gap-2">
              {builtIn.map(t => (
                <div key={t.id} className="flex items-start gap-2 p-3 rounded-2xl border border-border bg-muted/30 hover:bg-muted/50 transition-colors">
                  <div className="flex-1 min-w-0">
                    <div className="font-medium">{t.name}</div>
                    <div className="text-xs text-muted-foreground">{t.description}</div>
                    <div className="text-[11px] text-muted-foreground mt-1">{t.items.length} blocks</div>
                  </div>
                  <Button size="sm" variant="outline" className="rounded-xl shrink-0"
                    onClick={() => onLoad({ id: t.id, name: t.name, items: t.items })}>
                    <FileDown className="w-3.5 h-3.5 mr-1" /> Use
                  </Button>
                </div>
              ))}
            </div>
          </div>

          <div>
            <div className="text-xs uppercase tracking-wider text-muted-foreground mb-2">Your templates</div>
            {templates.length === 0 ? (
              <p className="text-sm text-muted-foreground py-4 text-center">
                None yet. Build a day, then click "Save day".
              </p>
            ) : (
              <div className="grid gap-2">
                {templates.map(t => (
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
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function MoveDialog({
  item, currentDk, onClose, onSubmit,
}: {
  item: ScheduleItem | null;
  currentDk: string;
  onClose: () => void;
  onSubmit: (targetDate: string, mode: "move" | "copy") => void;
}) {
  const [date, setDate] = useState(currentDk);
  useEffect(() => {
    if (item) {
      const t = new Date(currentDk + "T00:00:00");
      t.setDate(t.getDate() + 1);
      setDate(dateKey(t));
    }
  }, [item, currentDk]);

  const open = !!item;
  return (
    <Dialog open={open} onOpenChange={(b) => { if (!b) onClose(); }}>
      <DialogContent className="rounded-3xl max-w-sm">
        <DialogHeader>
          <DialogTitle className="font-serif">Move or copy to a day</DialogTitle>
        </DialogHeader>
        <div className="space-y-3 pt-2">
          <div className="text-sm text-muted-foreground">
            {item?.title} · {item && `${fmtTime(item.startTime)} – ${fmtTime(item.endTime)}`}
          </div>
          <div>
            <Label>Target date</Label>
            <Input type="date" value={date} onChange={e => setDate(e.target.value)} className="rounded-xl mt-1" />
          </div>
          <p className="text-[11px] text-muted-foreground">
            Tip: copy to keep this on today too, or move to push it forward (e.g. unfinished work).
          </p>
        </div>
        <DialogFooter className="gap-2">
          <Button variant="ghost" onClick={onClose} className="rounded-xl">Cancel</Button>
          <Button variant="outline" className="rounded-xl" onClick={() => onSubmit(date, "copy")}>
            <CopyPlus className="w-4 h-4 mr-1" /> Copy
          </Button>
          <Button className="rounded-xl" onClick={() => onSubmit(date, "move")}>
            <CalendarPlus className="w-4 h-4 mr-1" /> Move
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function AiAssistantDialog({
  open, onOpenChange, currentItems, dateLabel, onApply,
}: {
  open: boolean;
  onOpenChange: (b: boolean) => void;
  currentItems: ScheduleItem[];
  dateLabel: string;
  onApply: (actions: any[]) => void;
}) {
  const [prompt, setPrompt] = useState("");
  const [loading, setLoading] = useState(false);
  const [preview, setPreview] = useState<{ actions: any[]; message: string } | null>(null);

  useEffect(() => { if (!open) { setPrompt(""); setPreview(null); setLoading(false); } }, [open]);

  const examples = [
    "Add 9 pm to 11 pm to study AI engineering",
    "Move lunch to 1:30 pm",
    "Add daily workout 6 to 7 am",
    "Delete the meeting",
  ];

  const ask = async () => {
    if (!prompt.trim()) return;
    setLoading(true);
    setPreview(null);
    try {
      const { data, error } = await supabase.functions.invoke("schedule-ai", {
        body: {
          prompt,
          dateLabel,
          currentItems: currentItems.map(i => ({
            id: i.id, title: i.title, startTime: i.startTime, endTime: i.endTime,
            category: i.category, repeat: i.repeat,
          })),
        },
      });
      if (error) throw error;
      if ((data as any)?.error) throw new Error((data as any).error);
      setPreview({ actions: (data as any).actions ?? [], message: (data as any).message ?? "" });
    } catch (e: any) {
      toast({ title: "AI request failed", description: e?.message ?? "Please try again." });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="rounded-3xl max-w-md">
        <DialogHeader>
          <DialogTitle className="font-serif flex items-center gap-2">
            <Wand2 className="w-4 h-4 text-primary" /> Schedule assistant
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-3 pt-2">
          <p className="text-xs text-muted-foreground">
            Tell me what to add, change, or remove — I'll update your day for you.
          </p>
          <Textarea
            value={prompt}
            onChange={e => setPrompt(e.target.value)}
            rows={3}
            placeholder="e.g. Add 9 pm to 11 pm to study AI engineering"
            className="rounded-xl"
            autoFocus
            onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) ask(); }}
          />
          <div className="flex flex-wrap gap-1.5">
            {examples.map(ex => (
              <button key={ex} type="button" onClick={() => setPrompt(ex)}
                className="px-2.5 py-1 rounded-full border text-[11px] text-muted-foreground hover:bg-muted">
                {ex}
              </button>
            ))}
          </div>
          {preview && (
            <div className="rounded-2xl border border-border bg-muted/40 p-3 space-y-2 max-h-60 overflow-y-auto">
              {preview.message && <div className="text-xs text-muted-foreground">{preview.message}</div>}
              {preview.actions.length === 0 ? (
                <div className="text-xs italic">No changes proposed.</div>
              ) : preview.actions.map((a, i) => (
                <div key={i} className="text-xs flex items-start gap-2">
                  <span className={cn(
                    "px-1.5 py-0.5 rounded-md text-[10px] font-medium uppercase shrink-0",
                    a.action === "add" && "bg-primary/15 text-primary",
                    a.action === "update" && "bg-secondary/30",
                    a.action === "delete" && "bg-destructive/15 text-destructive",
                  )}>{a.action}</span>
                  <span className="leading-snug">
                    {a.title ?? a.id} {a.startTime && `· ${a.startTime}–${a.endTime}`} {a.category && `· ${a.category}`} {a.repeat && a.repeat !== "none" && `· ${a.repeat}`}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
        <DialogFooter className="gap-2">
          <Button variant="ghost" onClick={() => onOpenChange(false)} className="rounded-xl">Close</Button>
          {preview && preview.actions.length > 0 && (
            <Button variant="outline" className="rounded-xl" onClick={() => onApply(preview.actions)}>
              Apply {preview.actions.length}
            </Button>
          )}
          <Button onClick={ask} disabled={loading || !prompt.trim()} className="rounded-xl">
            {loading ? <><Loader2 className="w-4 h-4 mr-1 animate-spin" /> Thinking…</> : <><Wand2 className="w-4 h-4 mr-1" /> Ask AI</>}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
