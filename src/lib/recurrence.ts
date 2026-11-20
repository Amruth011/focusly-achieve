import type { Repeat, Task } from "./types";

const iso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const parse = (s: string) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };

/** Next due date after `from` (YYYY-MM-DD). Never returns a date before `today`. */
export function nextDueDate(from: string, repeat: Repeat, today: string = iso(new Date())): string {
  const step = (d: Date) => {
    const n = new Date(d);
    if (repeat === "daily") n.setDate(n.getDate() + 1);
    else if (repeat === "weekly") n.setDate(n.getDate() + 7);
    else if (repeat === "monthly") {
      const day = d.getDate();
      n.setDate(1); n.setMonth(n.getMonth() + 1);
      const last = new Date(n.getFullYear(), n.getMonth() + 1, 0).getDate();
      n.setDate(Math.min(day, last));
    } else {
      do n.setDate(n.getDate() + 1); while (n.getDay() === 0 || n.getDay() === 6);
    }
    return n;
  };
  let d = step(parse(from));
  while (iso(d) < today) d = step(d);
  return iso(d);
}

/** Mark task done; if it repeats, add the next occurrence. */
export function completeWithRepeat(tasks: Task[], id: string, makeId: () => string, now = new Date()) {
  const t = tasks.find(x => x.id === id);
  const done = tasks.map(x => x.id === id ? { ...x, status: "done" as const, completedAt: now.getTime() } : x);
  if (!t || !t.repeat) return { tasks: done, created: undefined };
  const today = iso(now);
  // Streak continues if done on/before its due date; resets if it was overdue.
  const onTime = !t.dueDate || t.dueDate >= today;
  const streak = onTime ? (t.streak || 0) + 1 : 1;
  const created: Task = {
    ...t, id: makeId(), status: "todo", streak, completedAt: undefined, createdAt: now.getTime(),
    dueDate: nextDueDate(t.dueDate || today, t.repeat, today),
    subtasks: t.subtasks?.map(s => ({ ...s, done: false })),
  };
  return { tasks: [created, ...done], created };
}
