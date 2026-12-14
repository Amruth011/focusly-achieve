import { BudgetEntry, BudgetState } from "./types";

export interface BudgetMergeGroup {
  mergedEntry: BudgetEntry;
  originalEntries: BudgetEntry[];
}

const normalized = (value: string) => value.trim().toLocaleLowerCase().replace(/\s+/g, " ");
const roundMoney = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;
const amountLabel = (value: number) => Number.isInteger(value) ? String(value) : String(roundMoney(value));

/** Use only a category the user already has; unknown model output safely falls back. */
export function resolveBudgetCategory(requested: string | undefined, categories: string[]): string {
  const needle = normalized(requested ?? "");
  return categories.find((category) => normalized(category) === needle) ??
    categories.find((category) => normalized(category) === "other") ?? "Other";
}

function parseExistingBreakdown(entry: BudgetEntry): { purpose: string; amounts: number[] } {
  const note = entry.note?.trim() ?? "";
  const match = note.match(/^(.*?)\s*\(((?:\d+(?:\.\d+)?\s*\+\s*)+\d+(?:\.\d+)?)\)$/);
  if (!match) return { purpose: note, amounts: [entry.amount] };

  const amounts = match[2].split("+").map((part) => Number(part.trim()));
  const total = roundMoney(amounts.reduce((sum, amount) => sum + amount, 0));
  if (amounts.some((amount) => !Number.isFinite(amount)) || total !== roundMoney(entry.amount)) {
    return { purpose: note, amounts: [entry.amount] };
  }
  return { purpose: match[1].trim(), amounts };
}

/** Parse a simple amount expression without eval; invalid or unsafe input returns undefined. */
export function parseBudgetAmount(input: string): number | undefined {
  const source = input.trim().replace(/,/g, "").replace(/[×x]/gi, "*").replace(/÷/g, "/");
  if (!source || !/^[\d.+*/()\s-]+$/.test(source)) return undefined;

  const tokens: string[] = [];
  const tokenPattern = /\s*(\d+(?:\.\d+)?|[()+\-*/])\s*/gy;
  let position = 0;
  while (position < source.length) {
    tokenPattern.lastIndex = position;
    const match = tokenPattern.exec(source);
    if (!match) return undefined;
    tokens.push(match[1]);
    position = tokenPattern.lastIndex;
  }

  let cursor = 0;
  const parsePrimary = (): number | undefined => {
    const token = tokens[cursor];
    if (token === "(") {
      cursor++;
      const value = parseExpression();
      if (value === undefined || tokens[cursor] !== ")") return undefined;
      cursor++;
      return value;
    }
    if (!token || !/^\d+(?:\.\d+)?$/.test(token)) return undefined;
    cursor++;
    return Number(token);
  };

  const parseUnary = (): number | undefined => {
    const token = tokens[cursor];
    if (token === "+" || token === "-") {
      cursor++;
      const value = parseUnary();
      return value === undefined ? undefined : token === "-" ? -value : value;
    }
    return parsePrimary();
  };

  const parseTerm = (): number | undefined => {
    let value = parseUnary();
    if (value === undefined) return undefined;
    while (tokens[cursor] === "*" || tokens[cursor] === "/") {
      const operator = tokens[cursor++];
      const right = parseUnary();
      if (right === undefined || (operator === "/" && right === 0)) return undefined;
      value = operator === "*" ? value * right : value / right;
    }
    return value;
  };

  function parseExpression(): number | undefined {
    let value = parseTerm();
    if (value === undefined) return undefined;
    while (tokens[cursor] === "+" || tokens[cursor] === "-") {
      const operator = tokens[cursor++];
      const right = parseTerm();
      if (right === undefined) return undefined;
      value = operator === "+" ? value + right : value - right;
    }
    return value;
  }

  const result = parseExpression();
  if (result === undefined || cursor !== tokens.length || !Number.isFinite(result)) return undefined;
  return roundMoney(result);
}

export function renameBudgetCategory(
  budget: BudgetState,
  oldName: string,
  newName: string,
  emoji?: string,
): BudgetState {
  const name = newName.trim();
  if (!name || oldName === "Other" || !budget.categories.includes(oldName)) return budget;
  if (budget.categories.some((category) => category !== oldName && normalized(category) === normalized(name))) return budget;

  const categoryEmojis = { ...(budget.categoryEmojis ?? {}) };
  const nextEmoji = emoji?.trim() || categoryEmojis[oldName];
  delete categoryEmojis[oldName];
  if (nextEmoji) categoryEmojis[name] = nextEmoji;

  return {
    ...budget,
    categories: budget.categories.map((category) => category === oldName ? name : category),
    categoryEmojis,
    entries: budget.entries.map((entry) => entry.category === oldName ? { ...entry, category: name } : entry),
    quickChips: budget.quickChips?.map((chip) => chip.category === oldName ? { ...chip, category: name } : chip),
  };
}

export function deleteBudgetCategory(budget: BudgetState, category: string): BudgetState {
  if (category === "Other" || !budget.categories.includes(category)) return budget;
  const categories = budget.categories.filter((name) => name !== category);
  if (!categories.includes("Other")) categories.push("Other");
  const categoryEmojis = { ...(budget.categoryEmojis ?? {}) };
  delete categoryEmojis[category];
  if (!categoryEmojis.Other) categoryEmojis.Other = "📦";

  return {
    ...budget,
    categories,
    categoryEmojis,
    entries: budget.entries.map((entry) => entry.category === category ? { ...entry, category: "Other" } : entry),
    quickChips: budget.quickChips?.map((chip) => chip.category === category ? { ...chip, category: "Other" } : chip),
  };
}

function getPurpose(entry: BudgetEntry): string {
  return parseExistingBreakdown(entry).purpose;
}

export function findConsolidatableGroups(entries: BudgetEntry[]): BudgetEntry[][] {
  const byKey = new Map<string, BudgetEntry[]>();
  for (const entry of entries) {
    if (entry.kind !== "expense") continue;
    const purpose = normalized(getPurpose(entry));
    const key = [entry.date, entry.kind, normalized(entry.category), purpose].join("\u001f");
    const group = byKey.get(key) ?? [];
    group.push(entry);
    byKey.set(key, group);
  }
  return Array.from(byKey.values()).filter((group) => group.length > 1);
}

export function consolidateBudgetEntries(entries: BudgetEntry[]): BudgetMergeGroup[] {
  return findConsolidatableGroups(entries).map((group) => {
    const originalEntries = [...group];
    const oldest = [...group].sort((a, b) => a.createdAt - b.createdAt)[0];
    const purpose = getPurpose(oldest);
    const amounts = group.flatMap((entry) => parseExistingBreakdown(entry).amounts);
    const amount = roundMoney(amounts.reduce((sum, value) => sum + value, 0));
    const breakdown = amounts.map(amountLabel).join(" + ");
    const label = purpose || oldest.category;
    return {
      originalEntries,
      mergedEntry: {
        ...oldest,
        amount,
        note: `${label} (${breakdown})`,
      },
    };
  });
}

/** Restores only groups whose merged row has not since been edited or removed. */
export function undoBudgetConsolidation(
  currentEntries: BudgetEntry[],
  groups: BudgetMergeGroup[],
): BudgetEntry[] {
  let entries = [...currentEntries];
  for (const group of groups) {
    const current = entries.find((entry) => entry.id === group.mergedEntry.id);
    const expected = group.mergedEntry;
    if (!current || current.date !== expected.date || current.kind !== expected.kind ||
      current.category !== expected.category || current.amount !== expected.amount || current.note !== expected.note) continue;
    entries = entries.filter((entry) => entry.id !== expected.id);
    const present = new Set(entries.map((entry) => entry.id));
    entries.push(...group.originalEntries.filter((entry) => !present.has(entry.id)));
  }
  return entries;
}