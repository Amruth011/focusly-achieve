import { useState } from "react";
import { useStore } from "@/lib/store";
import { uid } from "@/lib/storage";
import { SectionId } from "@/lib/sections";
import { useAuth } from "@/lib/auth";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ListTodo, AlertTriangle, FolderKanban, Plus } from "lucide-react";
import { cn } from "@/lib/utils";

const todayStr = () => new Date().toISOString().slice(0, 10);

export function HomeView({ onJump }: { onJump: (s: SectionId) => void }) {
  const { tasks, setTasks, notes, projects } = useStore();
  const { user } = useAuth();
  const [quick, setQuick] = useState("");

  const t = todayStr();
  const pending = tasks.filter(x => x.status !== "done");
  const overdue = pending.filter(x => x.dueDate && x.dueDate < t);
  const activeProjects = projects.filter(p => p.status === "active");
  const recentNotes = [...notes].sort((a, b) => b.createdAt - a.createdAt).slice(0, 3);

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
  ];

  return (
    <div className="animate-fade-in space-y-6">
      <div>
        <h2 className="font-serif text-3xl">{greet}, {name}.</h2>
        <p className="text-sm text-muted-foreground mt-1">Here's a calm look at your day.</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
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

      <div className="rounded-2xl border border-border bg-card p-5">
        <h3 className="font-serif text-lg mb-3">Quick add task</h3>
        <div className="flex gap-2">
          <Input value={quick} onChange={e => setQuick(e.target.value)} onKeyDown={e => e.key === "Enter" && addQuick()} placeholder="What needs doing? Press Enter…" className="rounded-xl" />
          <Button onClick={addQuick} className="rounded-xl gap-1.5"><Plus className="w-4 h-4" />Add</Button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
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
  );
}
