import { useEffect, useMemo, useState } from "react";
import { useStore } from "@/lib/store";
import { Task, Priority, TaskStatus, Subtask, Repeat } from "@/lib/types";
import { completeWithRepeat } from "@/lib/recurrence";
import { uid } from "@/lib/storage";
import { cn } from "@/lib/utils";
import { MoveToVaultButton, setVaultDrag, vaultDragProps } from "@/lib/vaultMove";
import { Calendar, Trash2, GripVertical, Plus, X, Tag, Check } from "lucide-react";
import { celebrate } from "@/lib/confetti";
import { playTick, playDing, playSwipe, unlockAudio } from "@/lib/sounds";
import { EmptyState } from "./EmptyState";
import { useSwipe } from "@/lib/useSwipe";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";

const columns: { id: TaskStatus; label: string }[] = [
  { id: "todo", label: "Todo" },
  { id: "in-progress", label: "In Progress" },
  { id: "done", label: "Done" },
];

const priorityClass: Record<Priority, string> = {
  low: "bg-priority-low text-priority-low-fg",
  medium: "bg-priority-medium text-priority-medium-fg",
  high: "bg-priority-high text-priority-high-fg",
};

const priorityDot: Record<Priority, string> = {
  low: "bg-priority-low-fg",
  medium: "bg-priority-medium-fg",
  high: "bg-priority-high-fg",
};

const todayStr = () => new Date().toISOString().slice(0, 10);
type Urgency = "overdue" | "today" | null;
const urgencyOf = (t: Task): Urgency => {
  if (!t.dueDate || t.status === "done") return null;
  const d = todayStr();
  if (t.dueDate < d) return "overdue";
  if (t.dueDate === d) return "today";
  return null;
};

export function TasksView({ newTick }: { newTick: number }) {
  const { tasks, setTasks } = useStore();
  const [filter, setFilter] = useState<"all" | Priority>("all");
  const [tagFilter, setTagFilter] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [dTitle, setDTitle] = useState("");
  const [dNote, setDNote] = useState("");
  const [dPriority, setDPriority] = useState<Priority>("medium");
  const [dDue, setDDue] = useState("");
  const [dTime, setDTime] = useState("");
  const [dStatus, setDStatus] = useState<TaskStatus>("todo");
  const [dRepeat, setDRepeat] = useState<Repeat | "none">("none");
  const [dSubs, setDSubs] = useState<Subtask[]>([]);
  const [newSub, setNewSub] = useState("");
  const [dTags, setDTags] = useState<string[]>([]);
  const [newTag, setNewTag] = useState("");
  const [dragId, setDragId] = useState<string | null>(null);

  const allTags = useMemo(() => {
    const s = new Set<string>();
    tasks.forEach(t => t.tags?.forEach(x => s.add(x)));
    return Array.from(s).sort();
  }, [tasks]);

  const openNew = () => {
    setEditId(null);
    setDTitle(""); setDNote(""); setDPriority("medium"); setDDue(""); setDTime(""); setDStatus("todo"); setDRepeat("none");
    setDSubs([]); setNewSub(""); setDTags([]); setNewTag("");
    setOpen(true);
  };

  useEffect(() => { if (newTick > 0) openNew(); }, [newTick]);

  const save = () => {
    const title = dTitle.trim();
    if (!title) return;
    unlockAudio();
    if (editId) {
      setTasks(tasks.map(t => t.id === editId ? { ...t, title, note: dNote.trim() || undefined, priority: dPriority, dueDate: dDue || undefined, dueTime: dDue && dTime ? dTime : undefined, status: dStatus, subtasks: dSubs, tags: dTags.length ? dTags : undefined, repeat: dRepeat === "none" ? undefined : dRepeat } : t));
      playTick();
    } else {
      setTasks([{ id: uid(), title, note: dNote.trim() || undefined, priority: dPriority, dueDate: dDue || undefined, dueTime: dDue && dTime ? dTime : undefined, status: dStatus, subtasks: dSubs, tags: dTags.length ? dTags : undefined, repeat: dRepeat === "none" ? undefined : dRepeat, createdAt: Date.now() }, ...tasks]);
      playDing();
    }
    setOpen(false);
  };

  const remove = (id: string) => {
    unlockAudio(); playSwipe();
    const prev = tasks;
    const gone = tasks.find(t => t.id === id);
    setTasks(tasks.filter(t => t.id !== id));
    if (gone) toast(`Deleted "${gone.title}"`, { action: { label: "Undo", onClick: () => setTasks(prev) } });
  };
  const toggleDone = (t: Task, ev?: React.MouseEvent) => {
    const nowDone = t.status !== "done";
    if (nowDone) {
      const { tasks: next, created } = completeWithRepeat(tasks, t.id, uid);
      setTasks(next);
      if (created) toast(`${(created.streak||0)>1?`🔥 ${created.streak}-day streak! `:""}Next "${created.title}" scheduled for ${created.dueDate}`);
    } else {
      setTasks(tasks.map(x => x.id === t.id ? { ...x, status: "todo", completedAt: undefined } : x));
    }
    if (nowDone) {
      unlockAudio();
      playDing();
      const r = (ev?.currentTarget as HTMLElement | undefined)?.getBoundingClientRect();
      celebrate(r ? r.left + r.width / 2 : undefined, r ? r.top + r.height / 2 : undefined);
    }
  };

  const filtered = tasks
    .filter(t => !t.projectId)
    .filter(t => filter === "all" || t.priority === filter)
    .filter(t => !tagFilter || t.tags?.includes(tagFilter));

  const onDrop = (status: TaskStatus) => {
    if (!dragId) return;
    const t = tasks.find(x => x.id === dragId);
    const becameDone = t && t.status !== "done" && status === "done";
    if (becameDone) {
      const { tasks: next, created } = completeWithRepeat(tasks, dragId, uid);
      setTasks(next);
      if (created) toast(`${(created.streak||0)>1?`🔥 ${created.streak}-day streak! `:""}Next "${created.title}" scheduled for ${created.dueDate}`);
    } else {
      setTasks(tasks.map(t => t.id === dragId ? { ...t, status, completedAt: status === "done" ? Date.now() : undefined } : t));
    }
    setDragId(null);
    if (becameDone) celebrate();
  };

  const editTask = (t: Task) => {
    setEditId(t.id);
    setDTitle(t.title); setDNote(t.note || ""); setDPriority(t.priority); setDDue(t.dueDate || ""); setDTime(t.dueTime || ""); setDStatus(t.status); setDRepeat(t.repeat || "none");
    setDSubs(t.subtasks ? [...t.subtasks] : []); setNewSub("");
    setDTags(t.tags ? [...t.tags] : []); setNewTag("");
    setOpen(true);
  };

  const addSub = () => {
    const title = newSub.trim();
    if (!title) return;
    setDSubs([...dSubs, { id: uid(), title, done: false }]);
    setNewSub("");
  };
  const toggleSub = (id: string) => setDSubs(dSubs.map(s => s.id === id ? { ...s, done: !s.done } : s));
  const removeSub = (id: string) => setDSubs(dSubs.filter(s => s.id !== id));

  const addTag = () => {
    const v = newTag.trim().toLowerCase().replace(/[^a-z0-9-_ ]/g, "").replace(/\s+/g, "-").slice(0, 20);
    if (!v || dTags.includes(v)) { setNewTag(""); return; }
    setDTags([...dTags, v]); setNewTag("");
  };
  const removeTag = (t: string) => setDTags(dTags.filter(x => x !== t));

  return (
    <div className="animate-fade-in">
      <div className="flex items-center gap-2 mb-3 flex-wrap">
        <span className="text-sm text-muted-foreground">Filter:</span>
        {(["all", "low", "medium", "high"] as const).map(f => (
          <button key={f} onClick={() => setFilter(f)} className={cn("text-xs px-3 py-1.5 rounded-xl transition-soft capitalize", filter === f ? "bg-primary text-primary-foreground" : "bg-card border border-border text-muted-foreground hover:text-foreground")}>{f}</button>
        ))}
      </div>
      {allTags.length > 0 && (
        <div className="flex items-center gap-2 mb-5 flex-wrap">
          <span className="text-sm text-muted-foreground flex items-center gap-1"><Tag className="w-3.5 h-3.5" />Tags:</span>
          <button onClick={() => setTagFilter(null)} className={cn("text-xs px-3 py-1.5 rounded-xl transition-soft", !tagFilter ? "bg-foreground text-background" : "bg-card border border-border text-muted-foreground hover:text-foreground")}>all</button>
          {allTags.map(t => (
            <button key={t} onClick={() => setTagFilter(tagFilter === t ? null : t)} className={cn("text-xs px-3 py-1.5 rounded-xl transition-soft", tagFilter === t ? "bg-foreground text-background" : "bg-card border border-border text-muted-foreground hover:text-foreground")}>#{t}</button>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {columns.map(col => {
          const items = filtered.filter(t => t.status === col.id);
          return (
            <div key={col.id} onDragOver={e => e.preventDefault()} onDrop={() => onDrop(col.id)} className="bg-card/60 rounded-2xl p-4 border border-border min-h-[300px]">
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-serif text-lg">{col.label}</h3>
                <span className="text-xs px-2 py-0.5 rounded-full bg-muted text-muted-foreground">{items.length}</span>
              </div>
              <div className="flex flex-col gap-2.5">
                {items.map(t => (
                  <TaskCard
                    key={t.id}
                    task={t}
                    onOpen={() => editTask(t)}
                    onToggleDone={(ev) => toggleDone(t, ev)}
                    onDelete={() => remove(t.id)}
                    onDragStart={() => setDragId(t.id)}
                  />
                ))}
                {items.length === 0 && <p className="text-xs text-muted-foreground/60 text-center py-6">Drop tasks here</p>}
              </div>
            </div>
          );
        })}
      </div>

      {tasks.length === 0 && <EmptyState variant="tasks" />}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="rounded-2xl max-w-lg">
          <DialogHeader><DialogTitle className="font-serif">{editId ? "Edit task" : "New task"}</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <Input placeholder="Task title" value={dTitle} onChange={e => setDTitle(e.target.value)} className="rounded-xl" autoFocus />
            <Textarea placeholder="Optional note" value={dNote} onChange={e => setDNote(e.target.value)} className="rounded-xl" />
            <div className="grid grid-cols-2 gap-2">
              <Select value={dPriority} onValueChange={(v: Priority) => setDPriority(v)}>
                <SelectTrigger className="rounded-xl"><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="low">Low</SelectItem><SelectItem value="medium">Medium</SelectItem><SelectItem value="high">High</SelectItem></SelectContent>
              </Select>
              <Select value={dStatus} onValueChange={(v: TaskStatus) => setDStatus(v)}>
                <SelectTrigger className="rounded-xl"><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="todo">Todo</SelectItem><SelectItem value="in-progress">In progress</SelectItem><SelectItem value="done">Done</SelectItem></SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Input type="date" value={dDue} onChange={e => setDDue(e.target.value)} className="rounded-xl" aria-label="Due date" />
              {dDue && <Input type="time" value={dTime} onChange={e => setDTime(e.target.value)} className="rounded-xl" aria-label="Due time (optional)" />}
              <Select value={dRepeat} onValueChange={(v: Repeat | "none") => setDRepeat(v)}>
                <SelectTrigger className="rounded-xl" aria-label="Repeat"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Does not repeat</SelectItem>
                  <SelectItem value="daily">Repeats daily</SelectItem>
                  <SelectItem value="weekdays">Every weekday</SelectItem>
                  <SelectItem value="weekly">Repeats weekly</SelectItem>
                  <SelectItem value="monthly">Repeats monthly</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="rounded-xl border border-border p-3">
              <div className="flex items-center justify-between mb-2">
                <p className="text-sm font-medium">Subtasks</p>
                {dSubs.length > 0 && <span className="text-[11px] text-muted-foreground">{dSubs.filter(s => s.done).length}/{dSubs.length} done</span>}
              </div>
              <div className="space-y-1.5 mb-2">
                {dSubs.map(s => (
                  <div key={s.id} className="flex items-center gap-2 group">
                    <input type="checkbox" checked={s.done} onChange={() => toggleSub(s.id)} className="accent-primary" aria-label={`Mark subtask ${s.title} as done`} />
                    <span className={cn("flex-1 text-sm", s.done && "line-through text-muted-foreground")}>{s.title}</span>
                    <button onClick={() => removeSub(s.id)} aria-label="Remove subtask" className="opacity-50 hover:opacity-100 hover:text-destructive transition-soft">
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
              <div className="flex gap-2">
                <Input value={newSub} onChange={e => setNewSub(e.target.value)} onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); addSub(); } }} placeholder="Add a checklist item…" className="rounded-xl h-9" />
                <Button onClick={addSub} variant="outline" className="rounded-xl h-9"><Plus className="w-4 h-4" /></Button>
              </div>
            </div>

            <div className="rounded-xl border border-border p-3">
              <p className="text-sm font-medium mb-2 flex items-center gap-1.5"><Tag className="w-3.5 h-3.5" />Tags</p>
              <div className="flex flex-wrap gap-1.5 mb-2">
                {dTags.map(tg => (
                  <span key={tg} className="text-[11px] bg-accent text-accent-foreground px-2 py-0.5 rounded-md flex items-center gap-1">
                    #{tg}
                    <button onClick={() => removeTag(tg)} aria-label={`Remove tag ${tg}`} className="opacity-60 hover:opacity-100"><X className="w-3 h-3" /></button>
                  </span>
                ))}
                {dTags.length === 0 && <span className="text-[11px] text-muted-foreground">No tags yet.</span>}
              </div>
              <div className="flex gap-2">
                <Input value={newTag} onChange={e => setNewTag(e.target.value)} onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); addTag(); } }} placeholder="add a tag, e.g. work" className="rounded-xl h-9" />
                <Button onClick={addTag} variant="outline" className="rounded-xl h-9"><Plus className="w-4 h-4" /></Button>
              </div>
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

/* ───────── Task card with swipe + completion animation ───────── */

function TaskCard({
  task, onOpen, onToggleDone, onDelete, onDragStart,
}: {
  task: Task;
  onOpen: () => void;
  onToggleDone: (ev?: React.MouseEvent) => void;
  onDelete: () => void;
  onDragStart: () => void;
}) {
  const u = urgencyOf(task);
  const subs = task.subtasks || [];
  const subsDone = subs.filter(s => s.done).length;
  const isDone = task.status === "done";

  const { handlers, offset } = useSwipe({
    onSwipeLeft: () => { if (confirm("Delete this task?")) onDelete(); },
    onSwipeRight: () => { if (!isDone) onToggleDone(); },
  });

  // Visual hint overlays based on offset
  const showDelete = offset < -8;
  const showComplete = offset > 8 && !isDone;

  return (
    <div className="relative" {...handlers}>
      {/* Swipe action backgrounds */}
      {showComplete && (
        <div className="absolute inset-0 rounded-xl flex items-center justify-start pl-4 bg-priority-low/40 text-priority-low-fg pointer-events-none">
          <Check className="w-4 h-4 mr-1.5" /><span className="text-xs font-medium">Complete</span>
        </div>
      )}
      {showDelete && (
        <div className="absolute inset-0 rounded-xl flex items-center justify-end pr-4 bg-destructive/20 text-destructive pointer-events-none">
          <span className="text-xs font-medium mr-1.5">Delete</span><Trash2 className="w-4 h-4" />
        </div>
      )}

      <div
        draggable
        onDragStart={(e) => {
          onDragStart();
          setVaultDrag({ draft: { kind: "task", title: task.title, body: task.note, done: isDone }, remove: onDelete });
        }}
        onDragEnd={() => setVaultDrag(null)}
        onClick={onOpen}
        style={{
          borderLeft: u === "overdue" ? "3px solid hsl(var(--overdue))" : undefined,
          transform: `translateX(${offset}px)`,
          transition: offset === 0 ? "transform 200ms ease-out" : "none",
        }}
        className={cn(
          "group bg-card rounded-xl p-3 border border-border hover:shadow-sm transition-soft cursor-pointer relative",
          isDone && "opacity-70",
        )}
      >
        <div className="flex items-start gap-2">
          <input
            type="checkbox"
            checked={isDone}
            onClick={e => e.stopPropagation()}
            onChange={(e) => onToggleDone(e as any)}
            aria-label={isDone ? `Mark task ${task.title} as not done` : `Mark task ${task.title} as done`}
            className="mt-1 accent-primary"
          />
          <div className="flex-1 min-w-0">
            <p className={cn(
              "text-sm font-medium relative inline-block transition-all duration-500",
              isDone && "text-muted-foreground",
            )}>
              {task.title}
              {task.repeat && (task.streak || 0) > 0 && (
                <span className="ml-2 rounded-full bg-primary/10 px-1.5 py-0.5 text-[11px] font-semibold text-primary" title={`${task.streak} in a row`}>🔥 {task.streak}</span>
              )}
              {/* animated strikethrough line */}
              <span
                aria-hidden
                className="absolute left-0 top-1/2 h-[1.5px] bg-current origin-left transition-transform duration-500 ease-out"
                style={{ width: "100%", transform: `scaleX(${isDone ? 1 : 0})` }}
              />
            </p>
            {task.note && <p className={cn("text-xs text-muted-foreground mt-1 line-clamp-2 transition-opacity duration-500", isDone && "opacity-60")}>{task.note}</p>}
            <div className="flex items-center gap-2 mt-2 flex-wrap">
              <span className={cn("text-[10px] px-2 py-0.5 rounded-full font-medium capitalize inline-flex items-center gap-1.5", priorityClass[task.priority])}>
                <span className={cn("w-1.5 h-1.5 rounded-full", priorityDot[task.priority])} />
                {task.priority}
              </span>
              {u === "overdue" && (
                <span className="text-[10px] px-2 py-0.5 rounded-full font-medium" style={{ background: "hsl(var(--overdue) / 0.35)", color: "hsl(var(--overdue-fg))" }}>Overdue</span>
              )}
              {u === "today" && (
                <span className="text-[10px] px-2 py-0.5 rounded-full font-medium" style={{ background: "hsl(var(--today) / 0.35)", color: "hsl(var(--today-fg))" }}>Today</span>
              )}
              {subs.length > 0 && (
                <span className="text-[10px] px-2 py-0.5 rounded-full font-medium bg-accent text-accent-foreground">{subsDone}/{subs.length} done</span>
              )}
              {task.dueDate && (<span className="text-[10px] text-muted-foreground flex items-center gap-1"><Calendar className="w-3 h-3" />{task.dueDate}{task.dueTime ? ` · ${task.dueTime}` : ""}</span>)}
              {task.tags?.map(tg => (
                <span key={tg} className="text-[10px] text-muted-foreground bg-muted/60 px-1.5 py-0.5 rounded-md">#{tg}</span>
              ))}
            </div>
          </div>
          <MoveToVaultButton
            draft={{ kind: "task", title: task.title, body: task.note, done: isDone }}
            remove={onDelete}
          />
          <button
            onClick={e => { e.stopPropagation(); onDelete(); }}
            className="opacity-0 group-hover:opacity-100 transition-soft text-muted-foreground hover:text-destructive"
            aria-label="Delete task"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
          <GripVertical className="w-3.5 h-3.5 text-muted-foreground/40" />
        </div>
      </div>
    </div>
  );
}
