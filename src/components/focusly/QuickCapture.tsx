import { useEffect, useRef, useState } from "react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useStore } from "@/lib/store";
import { uid } from "@/lib/storage";
import { Priority } from "@/lib/types";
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

/** Natural-language quick-capture parser.
 * Grammar (all optional, in any position):
 *   !high | !med | !medium | !low        → priority
 *   #tag                                  → tags
 *   today | tmrw | tomorrow | mon..sun    → dueDate
 *   in Nd / in Nw                         → dueDate offset
 */
function parseQuick(raw: string) {
  let text = " " + raw + " ";
  let priority: Priority = "medium";
  let dueDate: string | undefined;
  const tags: string[] = [];

  text = text.replace(/\s!(high|h)\b/gi, () => { priority = "high"; return " "; });
  text = text.replace(/\s!(med(ium)?|m)\b/gi, () => { priority = "medium"; return " "; });
  text = text.replace(/\s!(low|l)\b/gi, () => { priority = "low"; return " "; });
  text = text.replace(/\s#([a-z0-9_-]{1,20})/gi, (_, t) => { tags.push(String(t).toLowerCase()); return " "; });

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

  const title = text.replace(/\s+/g, " ").trim();
  return { title, priority, dueDate, tags: tags.length ? tags : undefined };
}

export function QuickCapture({ open, onOpenChange }: Props) {
  const { tasks, setTasks } = useStore();
  const [value, setValue] = useState("");
  const ref = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) { setValue(""); setTimeout(() => ref.current?.focus(), 50); }
  }, [open]);

  const preview = parseQuick(value);

  const submit = () => {
    const parsed = parseQuick(value);
    if (!parsed.title) return;
    const task = {
      id: uid(),
      title: parsed.title,
      priority: parsed.priority,
      status: "todo" as const,
      dueDate: parsed.dueDate,
      tags: parsed.tags,
      createdAt: Date.now(),
    };
    setTasks([task, ...tasks]);
    toast.success("Task added", { description: parsed.title });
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
            placeholder="Buy milk tmrw !high #errand"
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
              {preview.tags?.map(t => <span key={t} className="px-2 py-0.5 rounded-full bg-background border border-border">#{t}</span>)}
            </div>
          ) : (
            <div className="text-muted-foreground">
              Try: <code className="text-foreground">read AI paper tmrw !high #learn</code> · <code className="text-foreground">gym mon</code> · <code className="text-foreground">invoice in 3d !med</code>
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
