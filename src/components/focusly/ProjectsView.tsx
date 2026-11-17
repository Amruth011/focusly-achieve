import { useEffect, useMemo, useState } from "react";
import { useStore } from "@/lib/store";
import { Project, ProjectStatus, Task, Priority } from "@/lib/types";
import { uid } from "@/lib/storage";
import { cn } from "@/lib/utils";
import { MoveToVaultButton, setVaultDrag, vaultDragProps } from "@/lib/vaultMove";
import { ArrowLeft, Trash2, Plus } from "lucide-react";
import { EmptyState } from "./EmptyState";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "@/hooks/use-toast";
import { ToastAction } from "@/components/ui/toast";
import { playDing, playTick, playSwipe, unlockAudio } from "@/lib/sounds";

const statusBadge: Record<ProjectStatus, string> = {
  active: "bg-priority-low text-priority-low-fg",
  paused: "bg-priority-medium text-priority-medium-fg",
  done: "bg-accent text-accent-foreground",
};

export function ProjectsView({ newTick }: { newTick: number }) {
  const { projects, setProjects, tasks, setTasks } = useStore();
  const [open, setOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [dTitle, setDTitle] = useState("");
  const [dDesc, setDDesc] = useState("");
  const [dStatus, setDStatus] = useState<ProjectStatus>("active");
  const [activeProject, setActiveProject] = useState<string | null>(null);
  const [newSubTitle, setNewSubTitle] = useState("");

  const openNew = () => { setEditId(null); setDTitle(""); setDDesc(""); setDStatus("active"); setOpen(true); };
  useEffect(() => { if (newTick > 0) openNew(); }, [newTick]);

  const save = () => {
    const title = dTitle.trim();
    if (!title) return;
    unlockAudio();
    if (editId) {
      setProjects(projects.map(p => p.id === editId ? { ...p, title, description: dDesc.trim(), status: dStatus } : p));
      playTick();
    } else {
      setProjects([{ id: uid(), title, description: dDesc.trim(), status: dStatus, createdAt: Date.now() }, ...projects]);
      playDing();
    }
    setOpen(false);
  };

  const remove = (id: string) => {
    unlockAudio(); playSwipe();
    const proj = projects.find(p => p.id === id);
    const removedTasks = tasks.filter(t => t.projectId === id);
    if (proj) toast({
      title: `Deleted "${proj.title}"`,
      description: removedTasks.length ? `${removedTasks.length} task(s) removed with it.` : undefined,
      action: <ToastAction altText="Undo" onClick={() => { setProjects(ps => [proj, ...ps.filter(p => p.id !== id)]); setTasks(ts => [...removedTasks, ...ts]); }}>Undo</ToastAction>,
    });
    setProjects(projects.filter(p => p.id !== id));
    setTasks(tasks.filter(t => t.projectId !== id));
    if (activeProject === id) setActiveProject(null);
  };

  const edit = (p: Project) => { setEditId(p.id); setDTitle(p.title); setDDesc(p.description); setDStatus(p.status); setOpen(true); };

  const projectTasks = (id: string) => tasks.filter(t => t.projectId === id);
  const progress = (id: string) => {
    const ts = projectTasks(id);
    if (!ts.length) return 0;
    return Math.round((ts.filter(t => t.status === "done").length / ts.length) * 100);
  };

  const current = useMemo(() => projects.find(p => p.id === activeProject) || null, [projects, activeProject]);

  if (current) {
    const myTasks = projectTasks(current.id);
    const addSub = () => {
      const title = newSubTitle.trim();
      if (!title) return;
      setTasks([{ id: uid(), title, priority: "medium", status: "todo", projectId: current.id, createdAt: Date.now() }, ...tasks]);
      setNewSubTitle("");
    };
    const cycleStatus = (t: Task) => {
      const next: Record<string, Task["status"]> = { todo: "in-progress", "in-progress": "done", done: "todo" };
      setTasks(tasks.map(x => x.id === t.id ? { ...x, status: next[x.status] } : x));
    };
    return (
      <div className="animate-fade-in">
        <button onClick={() => setActiveProject(null)} className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground mb-4 transition-soft">
          <ArrowLeft className="w-4 h-4" /> Back to projects
        </button>
        <div className="bg-card rounded-2xl p-6 border border-border mb-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="font-serif text-2xl">{current.title}</h3>
              {current.description && <p className="text-sm text-muted-foreground mt-1">{current.description}</p>}
            </div>
            <span className={cn("text-xs px-2.5 py-1 rounded-full capitalize", statusBadge[current.status])}>{current.status}</span>
          </div>
          <div className="mt-4">
            <div className="flex justify-between text-xs text-muted-foreground mb-1.5"><span>Progress</span><span>{progress(current.id)}%</span></div>
            <div className="h-2 bg-muted rounded-full overflow-hidden">
              <div className="h-full bg-primary transition-all duration-500" style={{ width: `${progress(current.id)}%` }} />
            </div>
          </div>
        </div>

        <div className="bg-card rounded-2xl p-5 border border-border">
          <h4 className="font-serif text-lg mb-3">Tasks</h4>
          <div className="flex gap-2 mb-3">
            <Input value={newSubTitle} onChange={e => setNewSubTitle(e.target.value)} onKeyDown={e => e.key === "Enter" && addSub()} placeholder="Add a task…" className="rounded-xl" />
            <Button onClick={addSub} className="rounded-xl"><Plus className="w-4 h-4" /></Button>
          </div>
          <div className="space-y-2">
            {myTasks.map(t => (
              <div key={t.id} className="flex items-center gap-3 p-3 rounded-xl bg-background border border-border">
                <input type="checkbox" checked={t.status === "done"} onChange={() => setTasks(tasks.map(x => x.id === t.id ? { ...x, status: x.status === "done" ? "todo" : "done" } : x))} className="accent-primary" aria-label={`Mark task ${t.title} as done`} />
                <span className={cn("flex-1 text-sm", t.status === "done" && "line-through text-muted-foreground")}>{t.title}</span>
                <button onClick={() => cycleStatus(t)} aria-label={`Change status, currently ${t.status}`} className="text-[10px] px-2 py-1 rounded-full bg-muted text-muted-foreground capitalize hover:bg-accent">{t.status}</button>
                <button onClick={() => setTasks(tasks.filter(x => x.id !== t.id))} aria-label="Delete task" className="text-muted-foreground hover:text-destructive"><Trash2 className="w-3.5 h-3.5" /></button>
              </div>
            ))}
            {myTasks.length === 0 && <p className="text-xs text-muted-foreground text-center py-4">No tasks for this project yet.</p>}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="animate-fade-in">
      {projects.length === 0 ? <EmptyState variant="projects" /> : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {projects.map(p => (
            <div key={p.id} onClick={() => setActiveProject(p.id)} {...vaultDragProps({ kind: "project", title: p.title, body: p.description }, () => remove(p.id))} className="group bg-card rounded-2xl p-5 border border-border hover:shadow-md transition-soft cursor-pointer">
              <div className="flex items-start justify-between gap-2 mb-1">
                <h3 className="font-serif text-lg leading-tight">{p.title}</h3>
                <span className={cn("text-[10px] px-2 py-0.5 rounded-full capitalize", statusBadge[p.status])}>{p.status}</span>
              </div>
              {p.description && <p className="text-sm text-muted-foreground line-clamp-2 mb-3">{p.description}</p>}
              <div className="mt-3">
                <div className="flex justify-between text-[11px] text-muted-foreground mb-1"><span>{projectTasks(p.id).length} tasks</span><span>{progress(p.id)}%</span></div>
                <div className="h-1.5 bg-muted rounded-full overflow-hidden">
                  <div className="h-full bg-primary transition-all duration-500" style={{ width: `${progress(p.id)}%` }} />
                </div>
              </div>
              <div className="flex justify-end items-center gap-2 mt-3 opacity-0 group-hover:opacity-100 transition-soft">
                <button onClick={e => { e.stopPropagation(); edit(p); }} aria-label={`Edit project ${p.title}`} className="text-xs text-muted-foreground hover:text-foreground">Edit</button>
                <MoveToVaultButton draft={{ kind: "project", title: p.title, body: p.description }} remove={() => remove(p.id)} />
                <button onClick={e => { e.stopPropagation(); const n = projectTasks(p.id).length; if (n === 0 || window.confirm(`Delete "${p.title}" and its ${n} task(s)?`)) remove(p.id); }} aria-label={`Delete project ${p.title}`} className="text-muted-foreground hover:text-destructive"><Trash2 className="w-3.5 h-3.5" /></button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="rounded-2xl">
          <DialogHeader><DialogTitle className="font-serif">{editId ? "Edit project" : "New project"}</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <Input placeholder="Project title" value={dTitle} onChange={e => setDTitle(e.target.value)} className="rounded-xl" autoFocus />
            <Textarea placeholder="Description" value={dDesc} onChange={e => setDDesc(e.target.value)} className="rounded-xl" />
            <Select value={dStatus} onValueChange={(v: ProjectStatus) => setDStatus(v)}>
              <SelectTrigger className="rounded-xl"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="active">Active</SelectItem><SelectItem value="paused">Paused</SelectItem><SelectItem value="done">Done</SelectItem></SelectContent>
            </Select>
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
