import { useEffect, useMemo, useState } from "react";
import { useStore } from "@/lib/store";
import { uid } from "@/lib/storage";
import { Tracker, TrackerKind, BinaryStatus, TrackerEntry } from "@/lib/types";
import { EmptyState } from "./EmptyState";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Plus, Minus, Trash2, Target as TargetIcon, Pencil, Check, Circle, CircleDashed, GripVertical, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import { celebrate } from "@/lib/confetti";
import { toast } from "@/hooks/use-toast";
import { playDing, playTick, playSwipe, unlockAudio } from "@/lib/sounds";

interface Props { newTick: number }

/* ---------- starter habit presets ---------- */
const HABIT_PRESETS: Array<{ name: string; emoji: string; kind: TrackerKind; target?: number; unit?: string; color: 1|2|3|4|5|6 }> = [
  { name: "Drink water", emoji: "💧", kind: "count", target: 8, unit: "glasses", color: 2 },
  { name: "Read", emoji: "📖", kind: "count", target: 20, unit: "pages", color: 4 },
  { name: "Workout", emoji: "🏋️", kind: "binary", color: 1 },
  { name: "Meditate", emoji: "🧘", kind: "binary", color: 3 },
  { name: "Steps", emoji: "🚶", kind: "count", target: 8000, unit: "steps", color: 5 },
  { name: "Study", emoji: "📚", kind: "count", target: 2, unit: "hours", color: 6 },
  { name: "Sleep early", emoji: "😴", kind: "binary", color: 3 },
  { name: "No screens after 10pm", emoji: "📵", kind: "binary", color: 2 },
];

function todayKey(d = new Date()) {
  const y = d.getFullYear(), m = String(d.getMonth() + 1).padStart(2, "0"), day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}
function shiftDay(date: Date, delta: number) {
  const d = new Date(date); d.setDate(d.getDate() + delta); return d;
}

type Achievement = "none" | "below" | "met" | "above" | "partial" | "done";

function achievementOf(tr: Tracker, entry?: TrackerEntry): Achievement {
  if (!entry) return "none";
  if (tr.kind === "count") {
    const v = entry.value ?? 0;
    const t = tr.target ?? 0;
    if (v <= 0) return "none";
    if (t <= 0) return v > 0 ? "met" : "none";
    if (v >= t * 1.2) return "above";
    if (v >= t) return "met";
    return "below";
  } else {
    return (entry.status ?? "none") as Achievement;
  }
}

const achColors: Record<Achievement, string> = {
  none: "bg-muted/40 border-muted",
  below: "bg-[hsl(var(--note-2))] border-[hsl(var(--note-2))]",
  partial: "bg-[hsl(var(--note-2))] border-[hsl(var(--note-2))]",
  met: "bg-[hsl(var(--note-3))] border-[hsl(var(--note-3))]",
  done: "bg-[hsl(var(--note-3))] border-[hsl(var(--note-3))]",
  above: "bg-[hsl(var(--note-4))] border-[hsl(var(--note-4))]",
};

function computeStreak(tr: Tracker) {
  let streak = 0;
  const today = new Date();
  for (let i = 0; i < 365; i++) {
    const key = todayKey(shiftDay(today, -i));
    const ach = achievementOf(tr, tr.entries[key]);
    const success = ach === "met" || ach === "above" || ach === "done";
    if (success) streak++;
    else if (i === 0) continue; // allow today to be incomplete without breaking
    else break;
  }
  return streak;
}

function completionPct(tr: Tracker, days: number) {
  const today = new Date();
  let hits = 0;
  for (let i = 0; i < days; i++) {
    const key = todayKey(shiftDay(today, -i));
    const ach = achievementOf(tr, tr.entries[key]);
    if (ach === "met" || ach === "above" || ach === "done") hits++;
  }
  return Math.round((hits / days) * 100);
}

export function TrackersView({ newTick }: Props) {
  const { trackers, setTrackers } = useStore();
  const [open, setOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);

  // form state
  const [name, setName] = useState("");
  const [kind, setKind] = useState<TrackerKind>("count");
  const [target, setTarget] = useState<number>(5);
  const [unit, setUnit] = useState("");
  const [emoji, setEmoji] = useState("🎯");
  const [color, setColor] = useState<1 | 2 | 3 | 4 | 5 | 6>(3);

  const reset = () => {
    setEditId(null); setName(""); setKind("count"); setTarget(5); setUnit(""); setEmoji("🎯"); setColor(3);
  };

  useEffect(() => {
    if (newTick > 0) { reset(); setOpen(true); }
  }, [newTick]);

  const openEdit = (t: Tracker) => {
    setEditId(t.id); setName(t.name); setKind(t.kind);
    setTarget(t.target ?? 5); setUnit(t.unit ?? ""); setEmoji(t.emoji ?? "🎯"); setColor(t.color);
    setOpen(true);
  };

  const submit = () => {
    if (!name.trim()) { toast({ title: "Name required" }); return; }
    unlockAudio();
    if (editId) {
      setTrackers(trackers.map(t => t.id === editId ? { ...t, name: name.trim(), kind, target: kind === "count" ? target : undefined, unit: kind === "count" ? unit.trim() : undefined, emoji, color } : t));
      playTick();
    } else {
      const t: Tracker = {
        id: uid(), name: name.trim(), kind,
        target: kind === "count" ? target : undefined,
        unit: kind === "count" ? unit.trim() : undefined,
        emoji, color, createdAt: Date.now(), entries: {},
      };
      setTrackers([t, ...trackers]);
      playDing();
    }
    setOpen(false); reset();
  };

  const removeTracker = (id: string) => {
    if (!confirm("Delete this tracker and all its history?")) return;
    unlockAudio(); playSwipe();
    setTrackers(trackers.filter(t => t.id !== id));
  };

  const setEntry = (id: string, dateKey: string, patch: TrackerEntry | null) => {
    unlockAudio();
    if (patch !== null) playTick();
    setTrackers(trackers.map(t => {
      if (t.id !== id) return t;
      const entries = { ...t.entries };
      if (patch === null) delete entries[dateKey];
      else entries[dateKey] = { ...entries[dateKey], ...patch };
      const ach = achievementOf(t, entries[dateKey]);
      if (dateKey === todayKey() && (ach === "met" || ach === "above" || ach === "done")) {
        const prev = achievementOf(t, t.entries[dateKey]);
        if (prev !== "met" && prev !== "above" && prev !== "done") celebrate();
      }
      return { ...t, entries };
    }));
  };

  const addPreset = (p: typeof HABIT_PRESETS[number]) => {
    if (trackers.some(t => t.name.toLowerCase() === p.name.toLowerCase())) {
      toast({ title: "Already added", description: `${p.name} is already in your habits.` });
      return;
    }
    unlockAudio(); playDing();
    const t: Tracker = {
      id: uid(), name: p.name, kind: p.kind,
      target: p.kind === "count" ? p.target : undefined,
      unit: p.kind === "count" ? p.unit : undefined,
      emoji: p.emoji, color: p.color, createdAt: Date.now(), entries: {},
    };
    setTrackers([t, ...trackers]);
  };

  // Drag & drop reorder
  const [dragId, setDragId] = useState<string | null>(null);
  const onCardDragStart = (id: string) => (e: React.DragEvent) => {
    setDragId(id);
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", id);
  };
  const onCardDragOver = (id: string) => (e: React.DragEvent) => {
    if (!dragId || dragId === id) return;
    e.preventDefault();
  };
  const onCardDrop = (id: string) => (e: React.DragEvent) => {
    e.preventDefault();
    if (!dragId || dragId === id) return;
    const from = trackers.findIndex(t => t.id === dragId);
    const to = trackers.findIndex(t => t.id === id);
    if (from < 0 || to < 0) return;
    const next = [...trackers];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    setTrackers(next);
    setDragId(null);
    unlockAudio(); playTick();
  };

  const PresetStrip = () => {
    const remaining = HABIT_PRESETS.filter(p => !trackers.some(t => t.name.toLowerCase() === p.name.toLowerCase()));
    if (remaining.length === 0) return null;
    return (
      <div className="rounded-3xl border border-border p-4 bg-card">
        <div className="flex items-center gap-2 mb-2">
          <Sparkles className="w-4 h-4 text-muted-foreground" />
          <div className="text-sm font-medium">Starter habits</div>
          <div className="text-[11px] text-muted-foreground">Tap to add</div>
        </div>
        <div className="flex flex-wrap gap-2">
          {remaining.map(p => (
            <button
              key={p.name}
              onClick={() => addPreset(p)}
              className="flex items-center gap-1.5 text-sm px-3 py-1.5 rounded-xl border border-border hover:bg-muted transition-colors"
              style={{ background: `hsl(var(--note-${p.color}) / 0.25)` }}
            >
              <span>{p.emoji}</span>
              <span>{p.name}</span>
              <Plus className="w-3.5 h-3.5 text-muted-foreground" />
            </button>
          ))}
        </div>
      </div>
    );
  };

  if (trackers.length === 0) {
    return (
      <div className="space-y-5">
        <div className="flex justify-end">
          <Button onClick={() => { reset(); setOpen(true); }} className="rounded-2xl">
            <Plus className="w-4 h-4 mr-1" /> New Tracker
          </Button>
        </div>
        <PresetStrip />
        <EmptyState message="Create your first tracker — like 'Apply 5 jobs/day' or 'Daily study'." />
        <TrackerDialog
          open={open} onOpenChange={setOpen}
          editing={!!editId}
          name={name} setName={setName}
          kind={kind} setKind={setKind}
          target={target} setTarget={setTarget}
          unit={unit} setUnit={setUnit}
          emoji={emoji} setEmoji={setEmoji}
          color={color} setColor={setColor}
          onSubmit={submit}
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex justify-end">
        <Button onClick={() => { reset(); setOpen(true); }} className="rounded-2xl">
          <Plus className="w-4 h-4 mr-1" /> New Tracker
        </Button>
      </div>

      <PresetStrip />

      <div className="grid gap-4">
        {trackers.map(tr => (
          <div
            key={tr.id}
            draggable
            onDragStart={onCardDragStart(tr.id)}
            onDragOver={onCardDragOver(tr.id)}
            onDrop={onCardDrop(tr.id)}
            onDragEnd={() => setDragId(null)}
            className={cn("transition-opacity", dragId === tr.id && "opacity-50")}
          >
            <TrackerCard
              tracker={tr}
              onEdit={() => openEdit(tr)}
              onDelete={() => removeTracker(tr.id)}
              onSetEntry={(date, patch) => setEntry(tr.id, date, patch)}
            />
          </div>
        ))}
      </div>

      <TrackerDialog
        open={open} onOpenChange={setOpen}
        editing={!!editId}
        name={name} setName={setName}
        kind={kind} setKind={setKind}
        target={target} setTarget={setTarget}
        unit={unit} setUnit={setUnit}
        emoji={emoji} setEmoji={setEmoji}
        color={color} setColor={setColor}
        onSubmit={submit}
      />
    </div>
  );
}

/* ───────── Tracker card ───────── */

function TrackerCard({
  tracker, onEdit, onDelete, onSetEntry,
}: {
  tracker: Tracker;
  onEdit: () => void;
  onDelete: () => void;
  onSetEntry: (date: string, patch: TrackerEntry | null) => void;
}) {
  const today = todayKey();
  const todayEntry = tracker.entries[today];
  const ach = achievementOf(tracker, todayEntry);
  const streak = useMemo(() => computeStreak(tracker), [tracker]);
  const pct30 = useMemo(() => completionPct(tracker, 30), [tracker]);

  const last14 = useMemo(() => {
    const days: { date: string; weekday: string; dayNum: number; ach: Achievement }[] = [];
    const now = new Date();
    for (let i = 13; i >= 0; i--) {
      const d = shiftDay(now, -i);
      const key = todayKey(d);
      days.push({
        date: key,
        weekday: d.toLocaleDateString(undefined, { weekday: "short" })[0],
        dayNum: d.getDate(),
        ach: achievementOf(tracker, tracker.entries[key]),
      });
    }
    return days;
  }, [tracker]);

  return (
    <div
      className="rounded-3xl border border-border p-5 shadow-soft animate-fade-in"
      style={{ background: `hsl(var(--note-${tracker.color}) / 0.35)` }}
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-2xl bg-background/60 flex items-center justify-center text-xl shrink-0">
            {tracker.emoji || "🎯"}
          </div>
          <div className="min-w-0">
            <div className="font-serif text-lg truncate">{tracker.name}</div>
            <div className="text-xs text-muted-foreground flex items-center gap-2 mt-0.5">
              {tracker.kind === "count" ? (
                <span className="flex items-center gap-1"><TargetIcon className="w-3 h-3" /> {tracker.target} {tracker.unit || "per day"}</span>
              ) : (
                <span>Yes / partial / no</span>
              )}
              <span>·</span>
              <span>🔥 {streak} day streak</span>
              <span>·</span>
              <span>{pct30}% last 30d</span>
            </div>
          </div>
        </div>
        <div className="flex gap-1 items-center">
          <span className="p-2 rounded-xl cursor-grab active:cursor-grabbing text-muted-foreground hidden sm:inline-flex" title="Drag to reorder">
            <GripVertical className="w-4 h-4" />
          </span>
          <button onClick={onEdit} className="p-2 rounded-xl hover:bg-background/60 transition-colors" aria-label="Edit tracker">
            <Pencil className="w-4 h-4 text-muted-foreground" />
          </button>
          <button onClick={onDelete} className="p-2 rounded-xl hover:bg-background/60 transition-colors" aria-label="Delete tracker">
            <Trash2 className="w-4 h-4 text-muted-foreground" />
          </button>
        </div>
      </div>

      {/* Today controls */}
      <div className="mt-4 p-3 rounded-2xl bg-background/60">
        <div className="flex items-center justify-between mb-2">
          <div className="text-xs text-muted-foreground uppercase tracking-wider">Today</div>
          <StatusPill ach={ach} tracker={tracker} entry={todayEntry} />
        </div>

        {tracker.kind === "count" ? (
          <div className="flex items-center gap-3 flex-wrap">
            <div className="flex items-center gap-1">
              <button
                onClick={() => onSetEntry(today, { value: Math.max(0, (todayEntry?.value ?? 0) - 1) })}
                className="w-9 h-9 rounded-xl bg-background hover:bg-muted transition-colors flex items-center justify-center"
                aria-label="Decrease"
              ><Minus className="w-4 h-4" /></button>
              <Input
                type="number"
                min={0}
                value={todayEntry?.value ?? 0}
                onChange={e => onSetEntry(today, { value: Math.max(0, Number(e.target.value) || 0) })}
                className="w-20 text-center rounded-xl"
              />
              <button
                onClick={() => onSetEntry(today, { value: (todayEntry?.value ?? 0) + 1 })}
                className="w-9 h-9 rounded-xl bg-background hover:bg-muted transition-colors flex items-center justify-center"
                aria-label="Increase"
              ><Plus className="w-4 h-4" /></button>
            </div>
            <div className="text-sm text-muted-foreground">
              {tracker.unit || "today"} · target {tracker.target}
            </div>
            <div className="ml-auto flex gap-1">
              <QuickBtn label="Below" active={ach === "below"} onClick={() => onSetEntry(today, { value: Math.max(0, (tracker.target ?? 1) - 1) })} />
              <QuickBtn label="Met" active={ach === "met"} onClick={() => onSetEntry(today, { value: tracker.target ?? 1 })} />
              <QuickBtn label="Above" active={ach === "above"} onClick={() => onSetEntry(today, { value: Math.ceil((tracker.target ?? 1) * 1.5) })} />
            </div>
          </div>
        ) : (
          <div className="flex gap-2 flex-wrap">
            <BinaryBtn icon={<CircleDashed className="w-4 h-4" />} label="None" active={(todayEntry?.status ?? "none") === "none"}
              onClick={() => onSetEntry(today, { status: "none" })} />
            <BinaryBtn icon={<Circle className="w-4 h-4" />} label="Partial" active={todayEntry?.status === "partial"}
              onClick={() => onSetEntry(today, { status: "partial" })} />
            <BinaryBtn icon={<Check className="w-4 h-4" />} label="Done" active={todayEntry?.status === "done"}
              onClick={() => onSetEntry(today, { status: "done" })} />
          </div>
        )}
      </div>

      {/* 14-day strip */}
      <div className="mt-4">
        <div className="text-xs text-muted-foreground uppercase tracking-wider mb-2">Last 14 days</div>
        <div className="overflow-x-auto scrollbar-thin pb-2">
        <div className="grid min-w-[460px] gap-1.5" style={{ gridTemplateColumns: "repeat(14, minmax(0, 1fr))" }}>
          {last14.map((d) => {
            const entry = tracker.entries[d.date];
            const fullLabel = new Date(d.date).toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" });
            const summary = tracker.kind === "count"
              ? `${entry?.value ?? 0}${tracker.target ? `/${tracker.target}` : ""} ${tracker.unit ?? ""}`
              : (entry?.status ?? "none");
            return (
              <Popover key={d.date}>
                <PopoverTrigger asChild>
                  <button
                    title={`${fullLabel} — ${summary}`}
                    className={cn(
                      "flex flex-col items-center gap-1 group",
                    )}
                    aria-label={`${fullLabel}, ${summary}`}
                  >
                    <span
                      className={cn(
                        "aspect-square w-full rounded-lg border transition-all group-hover:scale-110 flex flex-col items-center justify-center leading-none",
                        achColors[d.ach],
                        d.ach === "none" ? "text-muted-foreground" : "text-foreground/80",
                      )}
                    >
                      <span className="text-[9px] opacity-70">{d.dayNum}</span>
                      <span className="text-[10px] font-semibold mt-0.5">
                        {tracker.kind === "count"
                          ? (entry?.value ?? 0) || "·"
                          : entry?.status === "done" ? "✓" : entry?.status === "partial" ? "~" : "·"}
                      </span>
                    </span>
                    <span className="text-[9px] text-muted-foreground">{d.weekday}</span>
                  </button>
                </PopoverTrigger>
                <PopoverContent className="w-64 rounded-2xl p-3" align="center">
                  <div className="text-xs text-muted-foreground uppercase tracking-wider mb-1">{fullLabel}</div>
                  <div className="text-sm font-medium mb-3">{tracker.emoji ?? "🎯"} {tracker.name}</div>
                  {tracker.kind === "count" ? (
                    <div className="space-y-2">
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => onSetEntry(d.date, { value: Math.max(0, (entry?.value ?? 0) - 1) })}
                          className="w-8 h-8 rounded-lg bg-muted hover:bg-muted/70 flex items-center justify-center"
                          aria-label="Decrease"
                        ><Minus className="w-4 h-4" /></button>
                        <Input
                          type="number"
                          min={0}
                          value={entry?.value ?? 0}
                          onChange={e => onSetEntry(d.date, { value: Math.max(0, Number(e.target.value) || 0) })}
                          className="w-16 text-center rounded-lg h-8"
                        />
                        <button
                          onClick={() => onSetEntry(d.date, { value: (entry?.value ?? 0) + 1 })}
                          className="w-8 h-8 rounded-lg bg-muted hover:bg-muted/70 flex items-center justify-center"
                          aria-label="Increase"
                        ><Plus className="w-4 h-4" /></button>
                        <span className="text-xs text-muted-foreground ml-1">{tracker.unit || ""} · target {tracker.target ?? "-"}</span>
                      </div>
                      <button onClick={() => onSetEntry(d.date, null)} className="text-[11px] text-muted-foreground hover:text-foreground underline">Clear day</button>
                    </div>
                  ) : (
                    <div className="flex gap-1.5 flex-wrap">
                      <BinaryBtn icon={<CircleDashed className="w-4 h-4" />} label="None" active={(entry?.status ?? "none") === "none"} onClick={() => onSetEntry(d.date, null)} />
                      <BinaryBtn icon={<Circle className="w-4 h-4" />} label="Partial" active={entry?.status === "partial"} onClick={() => onSetEntry(d.date, { status: "partial" })} />
                      <BinaryBtn icon={<Check className="w-4 h-4" />} label="Done" active={entry?.status === "done"} onClick={() => onSetEntry(d.date, { status: "done" })} />
                    </div>
                  )}
                </PopoverContent>
              </Popover>
            );
          })}
        </div>
        </div>
      </div>
    </div>
  );
}

function cycle(tr: Tracker, date: string, entry: TrackerEntry | undefined, onSetEntry: (date: string, patch: TrackerEntry | null) => void) {
  if (tr.kind === "count") {
    const v = entry?.value ?? 0;
    const t = tr.target ?? 1;
    let next = 0;
    if (v === 0) next = t;
    else if (v < t * 1.2) next = Math.ceil(t * 1.5);
    else next = 0;
    if (next === 0) onSetEntry(date, null); else onSetEntry(date, { value: next });
  } else {
    const s = entry?.status ?? "none";
    const next: BinaryStatus = s === "none" ? "partial" : s === "partial" ? "done" : "none";
    if (next === "none") onSetEntry(date, null); else onSetEntry(date, { status: next });
  }
}

function StatusPill({ ach, tracker, entry }: { ach: Achievement; tracker: Tracker; entry?: TrackerEntry }) {
  const label = (() => {
    if (tracker.kind === "count") {
      const v = entry?.value ?? 0;
      if (ach === "above") return `Above target · ${v}`;
      if (ach === "met") return `Target met · ${v}`;
      if (ach === "below") return `Below target · ${v}/${tracker.target}`;
      return "Not started";
    }
    if (ach === "done") return "Done";
    if (ach === "partial") return "Partial";
    return "Not started";
  })();
  return (
    <span className={cn("text-[11px] px-2.5 py-1 rounded-full border", achColors[ach])}>
      {label}
    </span>
  );
}

function QuickBtn({ label, active, onClick }: { label: string; active: boolean; onClick: () => void }) {
  return (
    <button onClick={onClick}
      className={cn("text-xs px-3 py-1.5 rounded-xl border transition-colors",
        active ? "bg-foreground text-background border-foreground" : "bg-background hover:bg-muted border-border")}>
      {label}
    </button>
  );
}
function BinaryBtn({ icon, label, active, onClick }: { icon: React.ReactNode; label: string; active: boolean; onClick: () => void }) {
  return (
    <button onClick={onClick}
      className={cn("flex items-center gap-1.5 text-sm px-4 py-2 rounded-xl border transition-colors",
        active ? "bg-foreground text-background border-foreground" : "bg-background hover:bg-muted border-border")}>
      {icon}{label}
    </button>
  );
}

/* ───────── Create / edit dialog ───────── */

function TrackerDialog(props: {
  open: boolean; onOpenChange: (b: boolean) => void;
  editing: boolean;
  name: string; setName: (s: string) => void;
  kind: TrackerKind; setKind: (k: TrackerKind) => void;
  target: number; setTarget: (n: number) => void;
  unit: string; setUnit: (s: string) => void;
  emoji: string; setEmoji: (s: string) => void;
  color: 1 | 2 | 3 | 4 | 5 | 6; setColor: (c: 1 | 2 | 3 | 4 | 5 | 6) => void;
  onSubmit: () => void;
}) {
  const { open, onOpenChange, editing, name, setName, kind, setKind, target, setTarget, unit, setUnit, emoji, setEmoji, color, setColor, onSubmit } = props;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="rounded-3xl max-w-md">
        <DialogHeader>
          <DialogTitle className="font-serif">{editing ? "Edit tracker" : "New tracker"}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 pt-2">
          <div>
            <Label>Name</Label>
            <Input value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Apply 5 jobs / day" className="rounded-xl mt-1" />
          </div>

          <div>
            <Label className="mb-2 block">Type</Label>
            <RadioGroup value={kind} onValueChange={v => setKind(v as TrackerKind)} className="grid grid-cols-2 gap-2">
              <label className={cn("cursor-pointer border rounded-2xl p-3 transition-colors", kind === "count" ? "border-foreground bg-muted/40" : "border-border")}>
                <RadioGroupItem value="count" className="sr-only" />
                <div className="font-medium text-sm">Count toward a target</div>
                <div className="text-xs text-muted-foreground">e.g. apply 5 jobs/day</div>
              </label>
              <label className={cn("cursor-pointer border rounded-2xl p-3 transition-colors", kind === "binary" ? "border-foreground bg-muted/40" : "border-border")}>
                <RadioGroupItem value="binary" className="sr-only" />
                <div className="font-medium text-sm">Yes / partial / no</div>
                <div className="text-xs text-muted-foreground">e.g. did I study today?</div>
              </label>
            </RadioGroup>
          </div>

          {kind === "count" && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Daily target</Label>
                <Input type="number" min={1} value={target} onChange={e => setTarget(Math.max(1, Number(e.target.value) || 1))} className="rounded-xl mt-1" />
              </div>
              <div>
                <Label>Unit (optional)</Label>
                <Input value={unit} onChange={e => setUnit(e.target.value)} placeholder="jobs, pages…" className="rounded-xl mt-1" />
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Emoji</Label>
              <Input value={emoji} onChange={e => setEmoji(e.target.value)} maxLength={2} className="rounded-xl mt-1" />
            </div>
            <div>
              <Label className="mb-1 block">Color</Label>
              <div className="flex gap-1.5 mt-2">
                {[1, 2, 3, 4, 5, 6].map(c => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setColor(c as 1 | 2 | 3 | 4 | 5 | 6)}
                    className={cn("w-7 h-7 rounded-full border-2 transition-all", color === c ? "border-foreground scale-110" : "border-transparent")}
                    style={{ background: `hsl(var(--note-${c}))` }}
                    aria-label={`Color ${c}`}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)} className="rounded-xl">Cancel</Button>
          <Button onClick={onSubmit} className="rounded-xl">{editing ? "Save" : "Create"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
