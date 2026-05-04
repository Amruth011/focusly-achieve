import { useState, useMemo } from "react";
import { useStore } from "@/lib/store";
import { Task, Priority, TaskStatus } from "@/lib/types";
import { uid } from "@/lib/storage";
import { cn } from "@/lib/utils";
import { Calendar, Trash2, GripVertical } from "lucide-react";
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

interface Props { open: boolean; onOpenChange: (o: boolean) => void; }

export function TasksView({ open, onOpenChange }: Props) {
  const { tasks, setTasks } = useStore();
  const [filter, setFilter] = useState<"all" | Priority>("all");
  const [editing, setEditing] = useState<Task | null>(null);
  const [draftTitle, setDraftTitle] = useState("");
  const [draftNote, setDraftNote] = useState("");
  const [draftPriority, setDraftPriority] = useState<Priority>("medium");
  const [draftDue, setDraftDue] = useState("");
  const [draftStatus, setDraftStatus] = useState<TaskStatus>("todo");
  const [dragId, setDragId] = useState<string | null>(null);

  const openNew = () => {
    setEditing({ id: "", title: "", priority: "medium", status: "todo", createdAt: 0 });
    setDraftTitle(""); setDraftNote(""); setDraftPriority("medium"); setDraftDue(""); setDraftStatus("todo");
    onOpenChange(true);
  };

  // Sync external "open" trigger -> new task
  useMemo(() => { if (open && !editing) openNew(); /* eslint-disable-next-line */ }, [open]);

  const save = () => {
    const title = draftTitle.trim();
    if (!title) return;
    if (editing && editing.id) {
      setTasks(tasks.map(t => t.id === editing.id ? { ...t, title, note: draftNote.trim() || undefined, priority: draftPriority, dueDate: draftDue || undefined, status: draftStatus } : t));
    } else {
      setTasks([{ id: uid(), title, note: draftNote.trim() || undefined, priority: draftPriority, dueDate: draftDue || undefined, status: draftStatus, createdAt: Date.now() }, ...tasks]);
    }
    onOpenChange(false); setEditing(null);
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
    setEditing(t);
    setDraftTitle(t.title); setDraftNote(t.note || ""); setDraftPriority(t.priority); setDraftDue(t.dueDate || ""); setDraftStatus(t.status);
    onOpenChange(true);
  };

  return (
    <div className="animate-fade-in">
      <div className="flex items-center gap-2 mb-5">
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
                {items.map(t => (
                  <div
                    key={t.id}
                    draggable
                    onDragStart={() => setDragId(t.id)}
                    onClick={() => editTask(t)}
                    className="group bg-card rounded-xl p-3 border border-border hover:shadow-sm transition-soft cursor-pointer"
                  >
                    <div className="flex items-start gap-2">
                      <input
                        type="checkbox"
                        checked={t.status === "done"}
                        onClick={e => e.stopPropagation()}
                        onChange={() => toggleDone(t)}
                        className="mt-1 accent-primary"
                      />
                      <div className="flex-1 min-w-0">
                        <p className={cn("text-sm font-medium transition-all duration-300", t.status === "done" && "line-through text-muted-foreground")}>{t.title}</p>
                        {t.note && <p className="text-xs text-muted-foreground mt-1 line-clamp-2">{t.note}</p>}
                        <div className="flex items-center gap-2 mt-2">
                          <span className={cn("text-[10px] px-2 py-0.5 rounded-full font-medium capitalize", priorityClass[t.priority])}>{t.priority}</span>
                          {t.dueDate && (
                            <span className="text-[10px] text-muted-foreground flex items-center gap-1">
                              <Calendar className="w-3 h-3" />{t.dueDate}
                            </span>
                          )}
                        </div>
                      </div>
                      <button onClick={e => { e.stopPropagation(); remove(t.id); }} className="opacity-0 group-hover:opacity-100 transition-soft text-muted-foreground hover:text-destructive">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                      <GripVertical className="w-3.5 h-3.5 text-muted-foreground/40" />
                    </div>
                  </div>
                ))}
                {items.length === 0 && <p className="text-xs text-muted-foreground/60 text-center py-6">Drop tasks here</p>}
              </div>
            </div>
          );
        })}
      </div>

      {tasks.length === 0 && <EmptyState message="No tasks yet. Click + New to start." />}

      <Dialog open={open} onOpenChange={(o) => { onOpenChange(o); if (!o) setEditing(null); }}>
        <DialogContent className="rounded-2xl">
          <DialogHeader><DialogTitle className="font-serif">{editing?.id ? "Edit task" : "New task"}</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <Input placeholder="Task title" value={draftTitle} onChange={e => setDraftTitle(e.target.value)} className="rounded-xl" />
            <Textarea placeholder="Optional note" value={draftNote} onChange={e => setDraftNote(e.target.value)} className="rounded-xl" />
            <div className="grid grid-cols-2 gap-2">
              <Select value={draftPriority} onValueChange={(v: Priority) => setDraftPriority(v)}>
                <SelectTrigger className="rounded-xl"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="low">Low</SelectItem>
                  <SelectItem value="medium">Medium</SelectItem>
                  <SelectItem value="high">High</SelectItem>
                </SelectContent>
              </Select>
              <Select value={draftStatus} onValueChange={(v: TaskStatus) => setDraftStatus(v)}>
                <SelectTrigger className="rounded-xl"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="todo">Todo</SelectItem>
                  <SelectItem value="in-progress">In progress</SelectItem>
                  <SelectItem value="done">Done</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Input type="date" value={draftDue} onChange={e => setDraftDue(e.target.value)} className="rounded-xl" />
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => onOpenChange(false)} className="rounded-xl">Cancel</Button>
            <Button onClick={save} className="rounded-xl">Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
