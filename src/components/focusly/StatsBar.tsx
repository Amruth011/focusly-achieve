import { useStore } from "@/lib/store";
import { CheckCircle2, ListTodo, Pin, FolderKanban, Heart } from "lucide-react";
import { Progress } from "@/components/ui/progress";

export function StatsBar() {
  const { tasks, notes, projects, wishes, keyNotes } = useStore();
  const done = tasks.filter(t => t.status === "done").length;
  const pct = tasks.length ? Math.round((done / tasks.length) * 100) : 0;
  const activeProjects = projects.filter(p => p.status === "active").length;
  const wishOpen = wishes.filter(w => !w.acquired).length;

  const items = [
    { icon: ListTodo, label: "Open tasks", value: tasks.length - done, tint: "bg-priority-medium/40" },
    { icon: CheckCircle2, label: "Completed", value: done, tint: "bg-accent" },
    { icon: FolderKanban, label: "Active projects", value: activeProjects, tint: "bg-priority-low/40" },
    { icon: Heart, label: "Wishlist", value: wishOpen, tint: "bg-priority-high/40" },
    { icon: Pin, label: "Key notes", value: keyNotes.length, tint: "bg-secondary/25" },
  ];

  return (
    <div className="mb-6 rounded-2xl border border-border glass shadow-soft p-4 md:p-5 gradient-hero">
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {items.map((it, i) => {
          const Icon = it.icon;
          return (
            <div key={i} className="flex items-center gap-3 rounded-xl bg-card/70 border border-border/60 p-3 transition-soft hover:-translate-y-0.5 hover:shadow-soft">
              <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${it.tint}`}>
                <Icon className="w-4 h-4 text-foreground/70" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] text-muted-foreground truncate">{it.label}</p>
                <p className="font-serif text-xl leading-tight">{it.value}</p>
              </div>
            </div>
          );
        })}
      </div>
      {tasks.length > 0 && (
        <div className="mt-4">
          <div className="flex items-center justify-between text-xs text-muted-foreground mb-1.5">
            <span>Today's progress</span>
            <span className="font-medium text-foreground/80">{pct}%</span>
          </div>
          <Progress value={pct} className="h-2 bg-muted" />
        </div>
      )}
    </div>
  );
}
