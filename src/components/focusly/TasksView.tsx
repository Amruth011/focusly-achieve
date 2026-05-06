import { useEffect, useState } from "react";
import { useStore } from "@/lib/store";
import { Task, Priority, TaskStatus, Subtask } from "@/lib/types";
import { uid } from "@/lib/storage";
import { cn } from "@/lib/utils";
import { Calendar, Trash2, GripVertical, Plus, X } from "lucide-react";
import { EmptyState } from "./EmptyState";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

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
  const [open, setOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [dTitle, setDTitle] = useState("");
  const [dNote, setDNote] = useState("");
  const [dPriority, setDPriority] = useState<Priority>("medium");
  const [dDue, setDDue] = useState("");
  const [dStatus, setDStatus] = useState<TaskStatus>("todo");
  const [dSubs, setDSubs] = useState<Subtask[]>([]);
  const [newSub, setNewSub] = useState("");
  const [dragId, setDragId] = useState<string | null>(null);

  const openNew = () => {
    setEditId(null);
    setDTitle(""); setDNote(""); setDPriority("medium"); setDDue(""); setDStatus("todo"); setDSubs([]); setNewSub("");
    setOpen(true);
  };

  useEffect(() => { if (newTick > 0) openNew(); }, [newTick]);

  const save = () => {
    const title = dTitle.trim();
    if (!title) return;
    if (editId) {
      setTasks(tasks.map(t => t.id === editId ? { ...t, title, note: dNote.trim() || undefined, priority: dPriority, dueDate: dDue || undefined, status: dStatus, subtasks: dSubs } : t));
    } else {
      setTasks([{ id: uid(), title, note: dNote.trim() || undefined, priority: dPriority, dueDate: dDue || undefined, status: dStatus, subtasks: dSubs, createdAt: Date.now() }, ...tasks]);
    }
    setOpen(false);
  };

  const remove = (id: string) => setTasks(tasks.filter(t => t.id !== id));
  const toggleDone = (t: Task) => setTasks(tasks.map(x => x.id === t.id ? { ...x, status: x.status === "done" ? "todo" : "done" } : x));

  const filtered = filter === "all" ? tasks : tasks.filter(t => t.priority === filter);

  const onDrop = (status: TaskStatus) => {
    if (!dragId) return;
    setTasks(tasks.map(t => t.id === dragId ? { ...t, status } : t));
    setDragId(null);
  };

  const editTask = (t: Task) => {
    setEditId(t.id);
    setDTitle(t.title); setDNote(t.note || ""); setDPriority(t.priority); setDDue(t.dueDate || ""); setDStatus(t.status);
    setDSubs(t.subtasks ? [...t.subtasks] : []); setNewSub("");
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

  return (
    <div className="animate-fade-in">
      <div className="flex items-center gap-2 mb-5 flex-wrap">
        <span className="text-sm text-muted-foreground">Filter:</span>
        {(["all", "low", "medium", "high"] as const).map(f => (
          <button key={f} onClick={() => setFilter(f)} className={cn("text-xs px-3 py-1.5 rounded-xl transition-soft capitalize", filter === f ? "bg-primary text-primary-foreground" : "bg-card border border-border text-muted-foreground hover:text-foreground")}>{f}</button>
        ))}
      </div>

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
                {items.map(t => {
                  const u = urgencyOf(t);
                  const subs = t.subtasks || [];
                  const subsDone = subs.filter(s => s.done).length;
                  return (
                    <div
                      key={t.id}
                      draggable
                      onDragStart={() => setDragId(t.id)}
                      onClick={() => editTask(t)}
                      style={u === "overdue" ? { borderLeft: "3px solid hsl(var(--overdue))" } : undefined}
                      className="group bg-card rounded-xl p-3 border border-border hover:shadow-sm transition-soft cursor-pointer"
                    >
                      <div className="flex items-start gap-2">
                        <input type="checkbox" checked={t.status === "done"} onClick={e => e.stopPropagation()} onChange={() => toggleDone(t)} className="mt-1 accent-primary" />
                        <div className="flex-1 min-w-0">
                          <p className={cn("text-sm font-medium transition-all duration-300", t.status === "done" && "line-through text-muted-foreground")}>{t.title}</p>
                          {t.note && <p className="text-xs text-muted-foreground mt-1 line-clamp-2">{t.note}</p>}
                          <div className="flex items-center gap-2 mt-2 flex-wrap">
                            <span className={cn("text-[10px] px-2 py-0.5 rounded-full font-medium capitalize", priorityClass[t.priority])}>{t.priority}</span>
                            {u === "overdue" && (
                              <span className="text-[10px] px-2 py-0.5 rounded-full font-medium" style={{ background: "hsl(var(--overdue) / 0.35)", color: "hsl(var(--overdue-fg))" }}>Overdue</span>
                            )}
                            {u === "today" && (
                              <span className="text-[10px] px-2 py-0.5 rounded-full font-medium" style={{ background: "hsl(var(--today) / 0.35)", color: "hsl(var(--today-fg))" }}>Today</span>
                            )}
                            {subs.length > 0 && (
                              <span className="text-[10px] px-2 py-0.5 rounded-full font-medium bg-accent text-accent-foreground">{subsDone}/{subs.length} done</span>
                            )}
                            {t.dueDate && (<span className="text-[10px] text-muted-foreground flex items-center gap-1"><Calendar className="w-3 h-3" />{t.dueDate}</span>)}
                          </div>
                        </div>
                        <button onClick={e => { e.stopPropagation(); remove(t.id); }} className="opacity-0 group-hover:opacity-100 transition-soft text-muted-foreground hover:text-destructive">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                        <GripVertical className="w-3.5 h-3.5 text-muted-foreground/40" />
                      </div>
                    </div>
                  );
                })}
                {items.length === 0 && <p className="text-xs text-muted-foreground/60 text-center py-6">Drop tasks here</p>}
              </div>
            </div>
          );
        })}
      </div>

      {tasks.length === 0 && <EmptyState message="No tasks yet. Click + New to start." />}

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
            <Input type="date" value={dDue} onChange={e => setDDue(e.target.value)} className="rounded-xl" />

            <div className="rounded-xl border border-border p-3">
              <div className="flex items-center justify-between mb-2">
                <p className="text-sm font-medium">Subtasks</p>
                {dSubs.length > 0 && <span className="text-[11px] text-muted-foreground">{dSubs.filter(s => s.done).length}/{dSubs.length} done</span>}
              </div>
              <div className="space-y-1.5 mb-2">
                {dSubs.map(s => (
                  <div key={s.id} className="flex items-center gap-2 group">
                    <input type="checkbox" checked={s.done} onChange={() => toggleSub(s.id)} className="accent-primary" />
                    <span className={cn("flex-1 text-sm", s.done && "line-through text-muted-foreground")}>{s.title}</span>
                    <button onClick={() => removeSub(s.id)} className="opacity-50 hover:opacity-100 hover:text-destructive transition-soft">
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
