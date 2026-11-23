import { Task, Note, Project, WishItem, KeyNote, DailyLog, Tracker, MasterplanState, BudgetState, BudgetEntry } from "./types";

function download(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function csvEscape(v: string) {
  if (/[",\n]/.test(v)) return '"' + v.replace(/"/g, '""') + '"';
  return v;
}

export function exportTasksCsv(tasks: Task[]) {
  const rows = [["Title", "Status", "Priority", "Due Date", "Tags", "Note", "Subtasks done", "Created"]];
  for (const t of tasks) {
    const subs = t.subtasks?.length ? `${t.subtasks.filter(s => s.done).length}/${t.subtasks.length}` : "";
    rows.push([t.title, t.status, t.priority, t.dueDate || "", (t.tags || []).join(" "), t.note || "", subs, new Date(t.createdAt).toISOString()]);
  }
  download("focusly-tasks.csv", rows.map(r => r.map(csvEscape).join(",")).join("\n"), "text/csv");
}

export function exportNotesTxt(notes: Note[]) {
  const text = notes.map(n => `# ${n.title || "Untitled"}\n${n.body}\n\n— ${new Date(n.createdAt).toLocaleString()}\n${"=".repeat(40)}`).join("\n\n");
  download("focusly-notes.txt", text, "text/plain");
}

export interface BackupShape {
  app: "focusly";
  version: 1;
  exportedAt: string;
  tasks: Task[];
  notes: Note[];
  projects: Project[];
  wishes: WishItem[];
  keyNotes: KeyNote[];
  dailyLogs?: DailyLog[];
  trackers?: Tracker[];
  masterplan?: MasterplanState;
  budget?: BudgetState;
}

export function exportBackupJson(data: Omit<BackupShape, "app" | "version" | "exportedAt">) {
  const payload: BackupShape = { app: "focusly", version: 1, exportedAt: new Date().toISOString(), ...data };
  download(`focusly-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(payload, null, 2), "application/json");
}

export function parseBackupJson(text: string): BackupShape | null {
  try {
    const j = JSON.parse(text);
    if (j && j.app === "focusly" && Array.isArray(j.tasks)) return j as BackupShape;
  } catch {}
  return null;
}


export function budgetCsv(entries: BudgetEntry[]) {
  const rows = [["Date", "Type", "Category", "Amount", "Note", "Person", "Settled"]];
  const sorted = [...entries].sort((a, b) => a.date.localeCompare(b.date));
  for (const e of sorted) {
    const loan = e.kind === "borrowed" || e.kind === "lent";
    rows.push([e.date, e.kind, e.category, String(e.amount), e.note || "", e.counterparty || "", loan ? (e.settled ? "yes" : "no") : ""]);
  }
  return "\uFEFF" + rows.map(r => r.map(csvEscape).join(",")).join("\n");
}

export function exportBudgetCsv(entries: BudgetEntry[]) {
  download(`focusly-budget-${new Date().toISOString().slice(0, 10)}.csv`, budgetCsv(entries), "text/csv;charset=utf-8");
}
