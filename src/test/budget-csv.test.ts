import { describe, it, expect } from "vitest";
import { budgetCsv } from "@/lib/exportData";
describe("budget CSV", () => {
  it("sorts by date and escapes commas in notes", () => {
    const csv = budgetCsv([
      { id: "2", date: "2026-11-17", kind: "expense", amount: 15, category: "Food", note: "snacks, tea", createdAt: 0 },
      { id: "1", date: "2026-11-15", kind: "borrowed", amount: 2000, category: "Borrowed", counterparty: "Ravi", settled: false, createdAt: 0 },
    ] as any);
    const lines = csv.replace("\uFEFF", "").split("\n");
    expect(lines[1]).toBe("2026-11-15,borrowed,Borrowed,2000,,Ravi,no");
    expect(lines[2]).toBe('2026-11-17,expense,Food,15,"snacks, tea",,');
  });
});
