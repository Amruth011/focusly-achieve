import { useEffect, useRef, useState } from "react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useStore } from "@/lib/store";
import { uid } from "@/lib/storage";
import { Priority, Subtask } from "@/lib/types";
import { toast } from "sonner";
import { Zap } from "lucide-react";

interface Props {
  open: boolean;
  onOpenChange: (b: boolean) => void;
}

function ymd(d: Date) {
  const y = d.getFullYear(), m = String(d.getMonth() + 1).padStart(2, "0"), day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

const WEEKDAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const canon = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "");

/** Natural-language quick-capture parser.
 * Grammar (all optional, in any position):
 *   !high | !med | !medium | !low        → priority
 *   #tag                                  → tags
 *   @project-name                         → project (matched fuzzily)
 *   / subtitle1 / subtitle2               → subtasks (split remaining text on ' / ')
 *   today | tmrw | tomorrow | mon..sun    → dueDate
 *   in Nd / in Nw                         → dueDate offset
 */
function parseQuick(raw: string, projects: { id: string; title: string }[]) {
  let text = " " + raw + " ";
  let priority: Priority = "medium";
  let dueDate: string | undefined;
  let projectId: string | undefined;
  let projectName: string | undefined;
  const tags: string[] = [];

  text = text.replace(/\s!(high|h)\b/gi, () => { priority = "high"; return " "; });
  text = text.replace(/\s!(med(ium)?|m)\b/gi, () => { priority = "medium"; return " "; });
  text = text.replace(/\s!(low|l)\b/gi, () => { priority = "low"; return " "; });
  text = text.replace(/\s#([a-z0-9_-]{1,20})/gi, (_, t) => { tags.push(String(t).toLowerCase()); return " "; });

  // @project — match fuzzily against known projects; longest match wins
  text = text.replace(/\s@([a-z0-9_-]{1,40})/gi, (_, raw) => {
    const key = canon(raw);
    if (!key) return " ";
    const match = projects
      .slice()
      .sort((a, b) => b.title.length - a.title.length)
      .find(p => canon(p.title) === key || canon(p.title).startsWith(key) || key.startsWith(canon(p.title)));
    if (match) { projectId = match.id; projectName = match.title; }
    else { projectName = raw; } // remember the ask — we won't auto-create
    return " ";
  });

  const setDue = (d: Date) => { dueDate = ymd(d); };

  text = text.replace(/\btoday\b/gi, () => { setDue(new Date()); return ""; });
  text = text.replace(/\b(tmrw|tomorrow|tmr)\b/gi, () => { const d = new Date(); d.setDate(d.getDate() + 1); setDue(d); return ""; });
  text = text.replace(/\bin\s+(\d+)\s*d(ays?)?\b/gi, (_, n) => { const d = new Date(); d.setDate(d.getDate() + Number(n)); setDue(d); return ""; });
  text = text.replace(/\bin\s+(\d+)\s*w(eeks?)?\b/gi, (_, n) => { const d = new Date(); d.setDate(d.getDate() + Number(n) * 7); setDue(d); return ""; });
  text = text.replace(/\b(mon|tue|wed|thu|fri|sat|sun)(day)?\b/gi, (_, d) => {
    const target = WEEKDAYS.indexOf(String(d).toLowerCase().slice(0, 3));
    if (target < 0) return "";
    const now = new Date();
    const cur = now.getDay();
    const delta = ((target - cur + 7) % 7) || 7;
    const dt = new Date(now); dt.setDate(now.getDate() + delta);
    setDue(dt); return "";
  });

  // Subtasks: split remaining text on " / " (space-slash-space) so URLs like https:// survive.
  const cleaned = text.replace(/\s+/g, " ").trim();
  const parts = cleaned.split(/\s+\/\s+/).map(p => p.trim()).filter(Boolean);
  const title = parts.shift() ?? "";
  const subtasks = parts;

  return { title, priority, dueDate, tags: tags.length ? tags : undefined, projectId, projectName, subtasks };
}

export function QuickCapture({ open, onOpenChange }: Props) {
  const { tasks, setTasks, projects } = useStore();
  const [value, setValue] = useState("");
  const ref = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) { setValue(""); setTimeout(() => ref.current?.focus(), 50); }
  }, [open]);

  const preview = parseQuick(value, projects);
  const projectResolved = !!preview.projectId;

  const submit = () => {
    const parsed = parseQuick(value, projects);
    if (!parsed.title) return;
    const subs: Subtask[] = parsed.subtasks.map(t => ({ id: uid(), title: t, done: false }));
    const task = {
      id: uid(),
      title: parsed.title,
      priority: parsed.priority,
      status: "todo" as const,
      dueDate: parsed.dueDate,
      tags: parsed.tags,
      projectId: parsed.projectId,
      subtasks: subs.length ? subs : undefined,
      createdAt: Date.now(),
    };
    setTasks([task, ...tasks]);
    const bits = [
      parsed.projectName && (projectResolved ? `in ${parsed.projectName}` : `(@${parsed.projectName} not found)`),
      subs.length && `${subs.length} subtask${subs.length === 1 ? "" : "s"}`,
    ].filter(Boolean).join(" · ");
    toast.success("Task added", { description: bits ? `${parsed.title} — ${bits}` : parsed.title });
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="rounded-3xl max-w-xl p-0 overflow-hidden">
        <div className="p-4 border-b border-border flex items-center gap-3">
          <Zap className="w-4 h-4 text-primary shrink-0" />
          <Input
            ref={ref}
            value={value}
            onChange={e => setValue(e.target.value)}
            onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); submit(); } }}
            placeholder="Fix resume @lumina !high tmrw / draft outline / write cover letter"
            className="border-0 shadow-none focus-visible:ring-0 text-base px-0 h-9"
          />
        </div>
        <div className="p-4 bg-muted/30 text-xs space-y-2">
          {value.trim() ? (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-muted-foreground">Preview:</span>
              <span className="font-medium text-foreground">{preview.title || "(add a title)"}</span>
              <span className="px-2 py-0.5 rounded-full bg-background border border-border capitalize">{preview.priority}</span>
              {preview.dueDate && <span className="px-2 py-0.5 rounded-full bg-background border border-border">📅 {preview.dueDate}</span>}
              {preview.projectName && (
                <span className={`px-2 py-0.5 rounded-full border ${projectResolved ? "bg-primary/10 border-primary/30 text-primary" : "bg-destructive/10 border-destructive/30 text-destructive"}`}>
                  @{preview.projectName}{!projectResolved && " ?"}
                </span>
              )}
              {preview.tags?.map(t => <span key={t} className="px-2 py-0.5 rounded-full bg-background border border-border">#{t}</span>)}
              {preview.subtasks.length > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-background border border-border">
                  {preview.subtasks.length} subtask{preview.subtasks.length === 1 ? "" : "s"}
                </span>
              )}
            </div>
          ) : (
            <div className="text-muted-foreground space-y-1">
              <div>Try:</div>
              <div><code className="text-foreground">read AI paper tmrw !high #learn</code></div>
              <div><code className="text-foreground">fix resume @lumina / outline / rewrite / proofread</code></div>
              <div><code className="text-foreground">invoice in 3d !med</code></div>
            </div>
          )}
          <div className="text-muted-foreground/70 pt-1 flex justify-between">
            <span><kbd className="font-mono text-[10px]">↵</kbd> add · <kbd className="font-mono text-[10px]">esc</kbd> close</span>
            <span><kbd className="font-mono text-[10px]">⌘⇧K</kbd> anywhere</span>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
