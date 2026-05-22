import { useEffect, useState } from "react";
import { Wand2, Loader2, Send, X, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { toast } from "@/hooks/use-toast";
import { useStore } from "@/lib/store";
import { supabase } from "@/integrations/supabase/client";
import { uid } from "@/lib/storage";
import { ScheduleItem, ScheduleCategory, ScheduleRepeat, Task, Priority } from "@/lib/types";

const CATEGORY_COLOR: Record<ScheduleCategory, 1 | 2 | 3 | 4 | 5 | 6> = {
  work: 1, study: 4, personal: 3, health: 2, other: 5,
};

const pad = (n: number) => String(n).padStart(2, "0");
const dateKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

type AiAction =
  | { action: "add_schedule"; title: string; startTime: string; endTime: string; category?: ScheduleCategory; repeat?: ScheduleRepeat; notes?: string }
  | { action: "update_schedule"; id: string; title?: string; startTime?: string; endTime?: string; category?: ScheduleCategory; repeat?: ScheduleRepeat; notes?: string }
  | { action: "delete_schedule"; id: string }
  | { action: "add_task"; title: string; priority?: Priority; note?: string }
  | { action: "delete_task"; id: string }
  | { action: "complete_task"; id: string };

export function FloatingAgent() {
  const [open, setOpen] = useState(false);
  const [prompt, setPrompt] = useState("");
  const [loading, setLoading] = useState(false);
  const [history, setHistory] = useState<{ role: "user" | "agent"; text: string }[]>([]);
  const { tasks, setTasks, schedule, setSchedule } = useStore();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "/") {
        e.preventDefault();
        setOpen(o => !o);
      }
      if (e.key === "Escape" && open) setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const dk = dateKey(new Date());

  const normalizeTime = (t?: string): string | undefined => {
    if (!t) return t;
    const s = String(t).trim().toLowerCase().replace(/\s+/g, "");
    let m = s.match(/^(\d{1,2}):(\d{2})$/);
    if (m) return `${pad(Math.min(23, parseInt(m[1])))}:${pad(Math.min(59, parseInt(m[2])))}`;
    m = s.match(/^(\d{1,2})(?::(\d{2}))?(am|pm)$/);
    if (m) {
      let h = parseInt(m[1]) % 12;
      if (m[3] === "pm") h += 12;
      return `${pad(h)}:${pad(parseInt(m[2] ?? "0"))}`;
    }
    m = s.match(/^(\d{1,2})$/);
    if (m) return `${pad(Math.min(23, parseInt(m[1])))}:00`;
    return t;
  };

  const normalizeAction = (a: any): AiAction | null => {
    if (!a || typeof a !== "object") return null;
    let action = String(a.action ?? a.type ?? "").toLowerCase();
    const map: Record<string, string> = {
      add: "add_schedule", create: "add_schedule", schedule: "add_schedule", insert: "add_schedule",
      update: "update_schedule", edit: "update_schedule", modify: "update_schedule", change: "update_schedule",
      delete: "delete_schedule", remove: "delete_schedule",
      task_add: "add_task", new_task: "add_task", addtask: "add_task",
      task_delete: "delete_task", remove_task: "delete_task", deletetask: "delete_task",
      task_complete: "complete_task", complete: "complete_task", done: "complete_task", completetask: "complete_task",
    };
    if (map[action]) action = map[action];
    const out: any = { ...a, action };
    if (a.startTime || a.start || a.from) out.startTime = normalizeTime(a.startTime ?? a.start ?? a.from);
    if (a.endTime || a.end || a.to) out.endTime = normalizeTime(a.endTime ?? a.end ?? a.to);
    return out as AiAction;
  };

  const applyActions = (rawActions: any[]) => {
    const actions = (rawActions ?? []).map(normalizeAction).filter(Boolean) as AiAction[];
    console.log("[FocuslyAgent] normalized actions:", actions);
    let added = 0, updated = 0, removed = 0, taskOps = 0;


    // tasks
    let nextTasks = [...tasks];
    for (const a of actions) {
      if (a.action === "add_task") {
        nextTasks = [{
          id: uid(),
          title: a.title,
          note: a.note,
          priority: (a.priority ?? "medium") as Priority,
          status: "todo",
          createdAt: Date.now(),
        }, ...nextTasks];
        taskOps++;
      } else if (a.action === "delete_task") {
        nextTasks = nextTasks.filter(t => t.id !== a.id);
        taskOps++;
      } else if (a.action === "complete_task") {
        nextTasks = nextTasks.map(t => t.id === a.id ? { ...t, status: "done", completedAt: Date.now() } : t);
        taskOps++;
      }
    }
    if (taskOps > 0) setTasks(nextTasks);

    // schedule
    const scheduleActions = actions.filter(a => a.action.endsWith("_schedule"));
    if (scheduleActions.length > 0) {
      setSchedule(s => {
        const days = { ...s.days };
        let recurring = [...s.recurring];
        const dayList = [...(days[dk] ?? [])];
        const find = (id: string) => {
          const di = dayList.findIndex(i => i.id === id);
          if (di >= 0) return { kind: "day" as const, idx: di, item: dayList[di] };
          const ri = recurring.findIndex(i => i.id === id);
          if (ri >= 0) return { kind: "rec" as const, idx: ri, item: recurring[ri] };
          return null;
        };
        for (const a of scheduleActions) {
          if (a.action === "add_schedule") {
            if (!a.title || !a.startTime || !a.endTime) { console.warn("[FocuslyAgent] skip add_schedule, missing fields", a); continue; }
            const cat = (a.category ?? "personal") as ScheduleCategory;
            const rep = (a.repeat ?? "none") as ScheduleRepeat;
            const item: ScheduleItem = {
              id: uid(), title: a.title, startTime: a.startTime, endTime: a.endTime,
              category: cat, color: CATEGORY_COLOR[cat], repeat: rep, notes: a.notes,
              anchorDate: rep !== "none" ? dk : undefined,
            };
            if (rep === "none") dayList.push(item); else recurring.push(item);
            added++;

          } else if (a.action === "update_schedule") {
            const f = find(a.id);
            if (!f) continue;
            const cat = (a.category ?? f.item.category) as ScheduleCategory;
            const next: ScheduleItem = {
              ...f.item,
              title: a.title ?? f.item.title,
              startTime: a.startTime ?? f.item.startTime,
              endTime: a.endTime ?? f.item.endTime,
              category: cat, color: CATEGORY_COLOR[cat],
              repeat: (a.repeat ?? f.item.repeat) as ScheduleRepeat,
              notes: a.notes ?? f.item.notes,
            };
            if (f.kind === "day") dayList[f.idx] = next; else recurring[f.idx] = next;
            updated++;
          } else if (a.action === "delete_schedule") {
            const f = find(a.id);
            if (!f) continue;
            if (f.kind === "day") dayList.splice(f.idx, 1); else recurring.splice(f.idx, 1);
            removed++;
          }
        }
        days[dk] = dayList;
        return { ...s, days, recurring };
      });
    }

    return { added, updated, removed, taskOps };
  };

  const ask = async () => {
    const text = prompt.trim();
    if (!text) return;
    setHistory(h => [...h, { role: "user", text }]);
    setPrompt("");
    setLoading(true);
    try {
      const items = [
        ...(schedule.days[dk] ?? []),
        ...schedule.recurring,
      ].map(i => ({ id: i.id, title: i.title, startTime: i.startTime, endTime: i.endTime, category: i.category, repeat: i.repeat }));
      const taskSummary = tasks.slice(0, 25).map(t => ({ id: t.id, title: t.title, priority: t.priority, status: t.status }));

      const { data, error } = await supabase.functions.invoke("schedule-ai", {
        body: {
          prompt: text,
          currentItems: items,
          currentTasks: taskSummary,
          dateLabel: new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" }),
        },
      });
      if (error) throw error;
      if ((data as any)?.error) throw new Error((data as any).error);
      const actions: AiAction[] = (data as any).actions ?? [];
      const message: string = (data as any).message ?? "";
      const result = applyActions(actions);
      const totalApplied = result.added + result.updated + result.removed + result.taskOps;
      const summary = totalApplied === 0
        ? (actions.length > 0
            ? `${message || "I tried, but couldn't apply that."} (no valid changes — try being more specific, e.g. "add tiffin break 6:00 to 7:00")`
            : (message || "No changes proposed."))
        : `${message} ${result.added ? `· +${result.added} scheduled` : ""}${result.updated ? ` · ${result.updated} updated` : ""}${result.removed ? ` · ${result.removed} removed` : ""}${result.taskOps ? ` · ${result.taskOps} task ops` : ""}`.trim();
      setHistory(h => [...h, { role: "agent", text: summary }]);
      if (totalApplied > 0) toast({ title: "Agent applied changes", description: summary });

    } catch (e: any) {
      const msg = e?.message ?? "Please try again.";
      setHistory(h => [...h, { role: "agent", text: `⚠️ ${msg}` }]);
      toast({ title: "AI request failed", description: msg });
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      {/* Floating launcher */}
      {!open && (
        <button
          onClick={() => setOpen(true)}
          className="fixed bottom-24 md:bottom-6 right-5 z-40 group flex items-center gap-2 pl-3 pr-4 py-3 rounded-full bg-gradient-to-br from-primary to-secondary text-primary-foreground shadow-soft hover:shadow-lg transition-all hover:-translate-y-0.5"
          aria-label="Open AI agent"
          title="AI agent (⌘/)"
        >
          <span className="relative flex">
            <Sparkles className="w-4 h-4" />
            <span className="absolute inset-0 animate-ping opacity-60"><Sparkles className="w-4 h-4" /></span>
          </span>
          <span className="text-sm font-medium">Ask AI</span>
        </button>
      )}

      {/* Panel */}
      <div className={cn(
        "fixed z-50 bg-card border border-border rounded-3xl shadow-xl flex flex-col overflow-hidden transition-all",
        "bottom-24 md:bottom-6 right-5 w-[min(92vw,400px)] h-[min(70vh,560px)]",
        open ? "opacity-100 translate-y-0 pointer-events-auto" : "opacity-0 translate-y-4 pointer-events-none",
      )}>
        <div className="flex items-center justify-between px-4 py-3 border-b border-border bg-gradient-to-br from-primary/10 to-secondary/10">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-primary to-secondary flex items-center justify-center">
              <Wand2 className="w-4 h-4 text-primary-foreground" />
            </div>
            <div>
              <div className="font-serif text-sm leading-tight">Focusly Agent</div>
              <div className="text-[10px] text-muted-foreground">Add tasks, edit your schedule, get things done</div>
            </div>
          </div>
          <button onClick={() => setOpen(false)} className="p-1.5 rounded-lg hover:bg-muted" aria-label="Close">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-2">
          {history.length === 0 ? (
            <div className="space-y-3 pt-2">
              <p className="text-xs text-muted-foreground px-1">
                Try things like:
              </p>
              <div className="space-y-1.5">
                {[
                  "Add 9 pm to 11 pm to study AI engineering",
                  "Add a high-priority task: Finish portfolio",
                  "Schedule daily workout 6 to 7 am",
                  "Mark 'Plan the week' as done",
                ].map(s => (
                  <button key={s} onClick={() => setPrompt(s)}
                    className="w-full text-left text-xs px-3 py-2 rounded-xl border border-border hover:bg-muted transition-colors">
                    {s}
                  </button>
                ))}
              </div>
            </div>
          ) : history.map((m, i) => (
            <div key={i} className={cn("flex", m.role === "user" ? "justify-end" : "justify-start")}>
              <div className={cn(
                "max-w-[85%] text-sm px-3 py-2 rounded-2xl whitespace-pre-wrap leading-snug",
                m.role === "user" ? "bg-primary text-primary-foreground" : "bg-muted",
              )}>{m.text}</div>
            </div>
          ))}
          {loading && (
            <div className="flex items-center gap-2 text-xs text-muted-foreground px-2">
              <Loader2 className="w-3 h-3 animate-spin" /> Thinking…
            </div>
          )}
        </div>

        <div className="border-t border-border p-2 flex items-end gap-2">
          <Textarea
            value={prompt}
            onChange={e => setPrompt(e.target.value)}
            placeholder="Tell me what to add or change…"
            rows={2}
            className="rounded-xl resize-none min-h-[42px]"
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); ask(); } }}
          />
          <Button size="icon" className="rounded-xl shrink-0" onClick={ask} disabled={loading || !prompt.trim()}>
            <Send className="w-4 h-4" />
          </Button>
        </div>
      </div>
    </>
  );
}
