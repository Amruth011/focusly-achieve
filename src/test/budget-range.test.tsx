// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";

const store = vi.hoisted(() => ({
  budget: {
    entries: [
      { id: "a", date: "2026-03-14", kind: "expense", amount: 50, category: "Food", createdAt: 1 },
      { id: "b", date: "2026-03-15", kind: "expense", amount: 100, category: "Food", createdAt: 2 },
      { id: "c", date: "2026-06-01", kind: "expense", amount: 250, category: "Bills", createdAt: 3 },
      { id: "d", date: "2026-10-07", kind: "expense", amount: 400, category: "Food", createdAt: 4 },
      { id: "e", date: "2026-10-08", kind: "expense", amount: 900, category: "Food", createdAt: 5 },
      { id: "f", date: "2026-03-20", kind: "income", amount: 3000, category: "Salary", createdAt: 6 },
    ],
    categories: ["Food", "Bills", "Salary"],
    categoryEmojis: { Food: "🍔", Bills: "🧾" },
    monthlyBudget: 0,
    savingsGoal: 0,
    currency: "Rup",
  } as any,
  setBudget: vi.fn(),
}));

vi.mock("@/lib/store", () => ({ useStore: () => store }));
vi.mock("@/lib/sounds", () => ({ playDing: vi.fn(), playSwipe: vi.fn(), unlockAudio: vi.fn() }));

import { BudgetView } from "@/components/focusly/BudgetView";

beforeEach(() => {
  cleanup();
  store.setBudget.mockClear();
  // Radix needs these in jsdom
  Element.prototype.scrollIntoView = vi.fn();
  (Element.prototype as any).hasPointerCapture = vi.fn(() => false);
  (Element.prototype as any).setPointerCapture = vi.fn();
  (Element.prototype as any).releasePointerCapture = vi.fn();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const openCustomRange = () => {
  const trigger = screen.getByRole("combobox");
  fireEvent.keyDown(trigger, { key: "Enter" });
  const option = screen.getByRole("option", { name: "Custom dates" });
  fireEvent.keyDown(option, { key: "Enter" });
};

const dateInputs = () => screen.getAllByLabelText(/start date|end date/i) as HTMLInputElement[];

const cardValue = (label: RegExp) =>
  screen.getByText(label).parentElement?.textContent ?? "";

describe("Budget time range", () => {
  it("shows the ₹ symbol even when the saved currency is the word 'Rup'", () => {
    const { container } = render(<BudgetView newTick={0} />);
    expect(container.textContent).toContain("₹");
    expect(container.textContent).not.toContain("Rup");
  });

  it("filters to a custom start → end range", () => {
    render(<BudgetView newTick={0} />);
    openCustomRange();

    const inputs = dateInputs();
    expect(inputs.length).toBe(2);
    expect(document.querySelectorAll('input[type="date"]').length).toBe(2);

    fireEvent.change(inputs[0], { target: { value: "2026-03-15" } });
    fireEvent.change(inputs[1], { target: { value: "2026-10-07" } });

    const spent = cardValue(/^Spent ·/);
    expect(spent).toContain("₹750");
    expect(spent).not.toContain("₹1700");
  });

  it("offers quick ranges so users don't have to type dates", () => {
    render(<BudgetView newTick={0} />);
    openCustomRange();
    expect(screen.getByText("All time")).toBeTruthy();
    expect(screen.getByText("Last month")).toBeTruthy();
  });
});

describe("Budget money left", () => {
  it("is income minus expenses for the shown range", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-10-15T12:00:00"));
    render(<BudgetView newTick={0} />);
    // Default range is this month (October): spent 1300, no income in it yet.
    expect(cardValue(/^Money left ·/)).toContain("-₹1300");
  });

  it("goes positive when the range includes the salary", () => {
    render(<BudgetView newTick={0} />);
    openCustomRange();
    fireEvent.click(screen.getByRole("button", { name: "All time" }));
    // income 3000 - spent 1700 = 1300
    expect(cardValue(/^Money left ·/)).toContain("₹1300");
    expect(cardValue(/^Money left ·/)).not.toContain("-₹");
  });
});


describe("Budget currency settings", () => {
  it("offers named currency symbols and saves the picked one", () => {
    render(<BudgetView newTick={0} />);
    fireEvent.click(screen.getByRole("button", { name: "Settings" }));

    // A handful of the defaults must be tappable
    for (const code of ["INR", "USD", "EUR", "GBP", "JPY", "AUD", "SAR", "KES"]) {
      expect(screen.getByRole("button", { name: new RegExp(code) })).toBeTruthy();
    }

    fireEvent.click(screen.getByRole("button", { name: /USD/ }));
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    const updater = store.setBudget.mock.calls.at(-1)?.[0];
    const next = typeof updater === "function" ? updater(store.budget) : updater;
    expect(next.currency).toBe("$");
  });

  it("still accepts a symbol typed by hand", () => {
    render(<BudgetView newTick={0} />);
    fireEvent.click(screen.getByRole("button", { name: "Settings" }));
    fireEvent.change(screen.getByLabelText("Custom currency symbol"), { target: { value: "KSh" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    const updater = store.setBudget.mock.calls.at(-1)?.[0];
    const next = typeof updater === "function" ? updater(store.budget) : updater;
    expect(next.currency).toBe("KSh");
  });
});
