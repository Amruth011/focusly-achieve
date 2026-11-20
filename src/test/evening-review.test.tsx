// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const fixture = vi.hoisted(() => ({
  state: {
    tasks: [] as any[],
    setTasks: vi.fn(),
    notes: [] as any[],
    projects: [] as any[],
    trackers: [] as any[],
    setTrackers: vi.fn(),
    masterplan: {
      tasks: [], settings: { goalDays: 30, startDate: "2026-11-19", dailyTargetHours: 2, pomodoro: false, focusMin: 25, breakMin: 5 },
      history: {}, notes: {}, plan: {},
    },
    setMasterplan: vi.fn(),
    budget: { currency: "₹", categories: [], entries: [] as any[] },
    setBudget: vi.fn(),
  },
}));

vi.mock("@/lib/store", () => ({ useStore: () => fixture.state }));
vi.mock("@/lib/auth", () => ({ useAuth: () => ({ user: null }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn() } }));

import { HomeView } from "@/components/focusly/HomeView";

const today = "2026-11-19";
const task = (id: string, title: string, dueDate?: string, status = "todo", completedAt?: number) => ({
  id, title, dueDate, status, completedAt, priority: "medium", createdAt: 1,
});

function renderHome() {
  return render(<HomeView onJump={vi.fn()} />);
}

describe("Home evening review", () => {
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  beforeEach(() => {
    cleanup();
    vi.useFakeTimers();
    vi.setSystemTime(new Date(`${today}T18:15:00`));
    localStorage.clear();
    fixture.state.tasks = [
      task("today", "Finish report", today),
      task("yesterday", "Reply to email", "2026-11-18"),
      task("future", "Prepare slides", "2026-11-20"),
      task("no-date", "Read notes"),
      task("done-today", "Send update", undefined, "done", new Date(`${today}T10:00:00`).getTime()),
      task("done-yesterday", "Review plan", undefined, "done", new Date("2026-11-18T10:00:00").getTime()),
    ];
    fixture.state.budget.entries = [
      { id: "expense-today", date: today, kind: "expense", amount: 23 },
      { id: "income-today", date: today, kind: "income", amount: 100 },
      { id: "expense-yesterday", date: "2026-11-18", kind: "expense", amount: 50 },
    ];
    fixture.state.setTasks.mockClear();
  });

  it("appears at 6 PM and summarizes only today's completed tasks and expenses", () => {
    renderHome();

    expect(screen.getByText(/60-second evening review/)).toBeTruthy();
    expect(screen.getByText("Done today").parentElement?.textContent).toContain("1");
    expect(screen.getByText("Still open").parentElement?.textContent).toContain("2");
    expect(screen.getByText("Spent today").parentElement?.textContent).toContain("₹23");
  });

  it("becomes available when an open Home page reaches 6 PM", () => {
    vi.setSystemTime(new Date(`${today}T17:59:30`));
    renderHome();
    expect(screen.queryByText(/60-second evening review/)).toBeNull();

    act(() => vi.advanceTimersByTime(30_000));

    expect(screen.getByText(/60-second evening review/)).toBeTruthy();
  });

  it("shows again on the next evening after it was closed today", () => {
    renderHome();
    fireEvent.click(screen.getByRole("button", { name: "Close the day" }));
    expect(screen.queryByText(/60-second evening review/)).toBeNull();

    act(() => {
      vi.setSystemTime(new Date("2026-11-20T18:00:00"));
      vi.advanceTimersByTime(30_000);
    });

    expect(screen.getByText(/60-second evening review/)).toBeTruthy();
  });

  it("moves only unfinished tasks due today or earlier to tomorrow", () => {
    renderHome();
    fireEvent.click(screen.getByRole("button", { name: "Move open to tomorrow & close day" }));

    const updated = fixture.state.setTasks.mock.calls.at(-1)?.[0] as any[];
    expect(updated.find(item => item.id === "today")?.dueDate).toBe("2026-11-20");
    expect(updated.find(item => item.id === "yesterday")?.dueDate).toBe("2026-11-20");
    expect(updated.find(item => item.id === "future")?.dueDate).toBe("2026-11-20");
    expect(updated.find(item => item.id === "no-date")?.dueDate).toBeUndefined();
    expect(updated.find(item => item.id === "done-today")?.status).toBe("done");
    expect(localStorage.getItem("focusly:review")).toBe(today);
    expect(screen.queryByText(/60-second evening review/)).toBeNull();
  });
});