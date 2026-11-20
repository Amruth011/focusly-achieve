import { describe, it, expect } from "vitest";
import { nextDueDate, completeWithRepeat } from "@/lib/recurrence";

describe("recurring tasks", () => {
  it("daily moves to next day", () => expect(nextDueDate("2026-11-20", "daily", "2026-11-20")).toBe("2026-11-21"));
  it("weekdays skip weekend (Fri -> Mon)", () => expect(nextDueDate("2026-11-20", "weekdays", "2026-11-20")).toBe("2026-11-23"));
  it("weekly adds 7 days", () => expect(nextDueDate("2026-11-20", "weekly", "2026-11-20")).toBe("2026-11-27"));
  it("monthly clamps to month end", () => expect(nextDueDate("2027-01-31", "monthly", "2027-01-31")).toBe("2027-02-28"));
  it("overdue daily task jumps to today or later", () => expect(nextDueDate("2026-11-10", "daily", "2026-11-20")).toBe("2026-11-20"));
  it("completing a repeating task creates next one with fresh subtasks", () => {
    const tasks = [{ id: "a", title: "Gym", priority: "medium" as const, status: "todo" as const, createdAt: 0, dueDate: "2026-11-20", repeat: "daily" as const, subtasks: [{ id: "s", title: "x", done: true }] }];
    const r = completeWithRepeat(tasks, "a", () => "b", new Date(2026, 10, 20));
    expect(r.tasks.find(t => t.id === "a")?.status).toBe("done");
    expect(r.created?.dueDate).toBe("2026-11-21");
    expect(r.created?.subtasks?.[0].done).toBe(false);
  });
  it("non-repeating task creates nothing", () => {
    const r = completeWithRepeat([{ id: "a", title: "x", priority: "low", status: "todo", createdAt: 0 }], "a", () => "b");
    expect(r.created).toBeUndefined();
  });
});

describe("habit streak", () => {
  const base = { id: "a", title: "Gym", priority: "medium", status: "todo", createdAt: 0, repeat: "daily" } as any;
  it("grows when done on time", () => {
    const r = completeWithRepeat([{ ...base, dueDate: "2026-11-20", streak: 2 }], "a", () => "b", new Date(2026, 10, 20));
    expect(r.created?.streak).toBe(3);
  });
  it("resets to 1 when done late", () => {
    const r = completeWithRepeat([{ ...base, dueDate: "2026-11-18", streak: 5 }], "a", () => "b", new Date(2026, 10, 20));
    expect(r.created?.streak).toBe(1);
  });
});
