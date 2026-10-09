// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";

const store = vi.hoisted(() => ({
  budget: {
    entries: [
      { id: "a", date: "2026-03-14", kind: "expense", amount: 50, category: "Food", createdAt: 1 },
      { id: "b", date: "2026-03-15", kind: "expense", amount: 100, category: "Food", createdAt: 2 },
      { id: "c", date: "2026-06-01", kind: "expense", amount: 250, category: "Bills", createdAt: 3 },
      { id: "d", date: "2026-10-07", kind: "expense", amount: 400, category: "Food", createdAt: 4 },
      { id: "e", date: "2026-10-08", kind: "expense", amount: 900, category: "Food", createdAt: 5 },
    ],
    categories: ["Food", "Bills"],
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
  // Radix needs these in jsdom
  Element.prototype.scrollIntoView = vi.fn();
  (Element.prototype as any).hasPointerCapture = vi.fn(() => false);
  (Element.prototype as any).setPointerCapture = vi.fn();
  (Element.prototype as any).releasePointerCapture = vi.fn();
});

const mouse = { button: 0, ctrlKey: false, pointerId: 1, pointerType: "mouse" } as const;
void mouse;


const openCustomRange = () => {
  const trigger = screen.getByRole("combobox");
  fireEvent.keyDown(trigger, { key: "Enter" });
  const listbox = screen.queryByRole("listbox");
  console.log("opened:", !!listbox, "| active:", document.activeElement?.tagName, JSON.stringify(document.activeElement?.textContent?.slice(0, 20)));
  for (let i = 0; i < 5; i++) {
    fireEvent.keyDown(document.activeElement as Element, { key: "ArrowDown" });
  }
  console.log("highlighted:", JSON.stringify(document.activeElement?.textContent?.slice(0, 24)));
  fireEvent.keyDown(document.activeElement as Element, { key: "Enter" });
  console.log("after select, date inputs:", document.querySelectorAll('input[type="date"]').length);
};


const dateInputs = () =>
  screen.getAllByLabelText(/start date|end date/i) as HTMLInputElement[];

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

    const spent = screen.getByText(/^Spent ·/).parentElement?.textContent ?? "";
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
