import { exportBudgetCsv } from "@/lib/exportData";
import { useEffect, useMemo, useState } from "react";
import { useStore } from "@/lib/store";
import { BudgetEntry, BudgetKind } from "@/lib/types";
import { uid } from "@/lib/storage";
import { EmptyState } from "./EmptyState";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Trash2, TrendingDown, TrendingUp, PiggyBank, Wallet, Banknote, ArrowDownLeft, ArrowUpRight, Check, Plus, Pencil, ChevronLeft, ChevronRight, CalendarRange, Download } from "lucide-react";
import { playDing, playSwipe, unlockAudio } from "@/lib/sounds";
import { cn, normalizeCurrency } from "@/lib/utils";


const localDate = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const todayStr = () => localDate(new Date());
const monthKey = (d: string) => d.slice(0, 7);
const firstOfMonth = (offset = 0) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + offset); return localDate(d); };
const lastDayOfMonth = (offset = 0) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + offset + 1); d.setDate(0); return localDate(d); };
// Accepts either order, so a range typed backwards still works.
const sortedRange = (from: string, to: string): [string, string] => (from && to && from > to ? [to, from] : [from, to]);
const fmtDay = (d: string, withYear = true) => d
  ? new Date(`${d}T00:00:00`).toLocaleDateString(undefined, { day: "numeric", month: "short", ...(withYear ? { year: "numeric" } : {}) })
  : "";
const RANGE_PRESETS: { label: string; from: () => string; to: () => string }[] = [
  { label: "This month", from: () => firstOfMonth(0), to: () => todayStr() },
  { label: "Last month", from: () => firstOfMonth(-1), to: () => lastDayOfMonth(-1) },
  { label: "Last 3 months", from: () => firstOfMonth(-2), to: () => todayStr() },
  { label: "This year", from: () => `${new Date().getFullYear()}-01-01`, to: () => todayStr() },
  { label: "All time", from: () => "", to: () => "" },
];


const KIND_META: Record<BudgetKind, { label: string; emoji: string; color: string }> = {
  expense: { label: "Expense", emoji: "💸", color: "bg-destructive" },
  income: { label: "Income", emoji: "💰", color: "bg-priority-low" },
  savings: { label: "Savings", emoji: "🐷", color: "bg-primary" },
  borrowed: { label: "Borrowed (I owe)", emoji: "🤝", color: "bg-warning" },
  lent: { label: "Lent (they owe)", emoji: "📤", color: "bg-info" },
};

// Symbols offered in Budget → Settings. `symbol` is what gets stored and
// printed; `code` is the short name shown under it.
const CURRENCY_PRESETS: { symbol: string; code: string; name: string }[] = [
  { symbol: "₹", code: "INR", name: "Indian Rupee" },
  { symbol: "$", code: "USD", name: "US Dollar" },
  { symbol: "€", code: "EUR", name: "Euro" },
  { symbol: "£", code: "GBP", name: "British Pound" },
  { symbol: "¥", code: "JPY", name: "Japanese Yen" },
  { symbol: "₨", code: "PKR", name: "Pakistani Rupee" },
  { symbol: "৳", code: "BDT", name: "Bangladeshi Taka" },
  { symbol: "₱", code: "PHP", name: "Philippine Peso" },
  { symbol: "Rp", code: "IDR", name: "Indonesian Rupiah" },
  { symbol: "RM", code: "MYR", name: "Malaysian Ringgit" },
  { symbol: "฿", code: "THB", name: "Thai Baht" },
  { symbol: "₽", code: "RUB", name: "Russian Ruble" },
  { symbol: "R", code: "ZAR", name: "South African Rand" },
  { symbol: "₺", code: "TRY", name: "Turkish Lira" },
  { symbol: "R$", code: "BRL", name: "Brazilian Real" },
  { symbol: "C$", code: "CAD", name: "Canadian Dollar" },
  { symbol: "A$", code: "AUD", name: "Australian Dollar" },
  { symbol: "S$", code: "SGD", name: "Singapore Dollar" },
  { symbol: "₪", code: "ILS", name: "Israeli Shekel" },
  { symbol: "₦", code: "NGN", name: "Nigerian Naira" },
  { symbol: "₫", code: "VND", name: "Vietnamese Dong" },
  { symbol: "zł", code: "PLN", name: "Polish Zloty" },
  { symbol: "kr", code: "SEK", name: "Swedish Krona" },
  { symbol: "Fr", code: "CHF", name: "Swiss Franc" },
  { symbol: "KSh", code: "KES", name: "Kenyan Shilling" },
  { symbol: "﷼", code: "SAR", name: "Saudi Riyal" },
];


export function BudgetView({ newTick }: { newTick: number }) {
  const { budget, setBudget } = useStore();
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [kind, setKind] = useState<BudgetKind>("expense");
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState(budget.categories[0] ?? "Other");
  const [date, setDate] = useState(todayStr());
  const [note, setNote] = useState("");
  const [counterparty, setCounterparty] = useState("");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [mb, setMb] = useState(String(budget.monthlyBudget || ""));
  const [sg, setSg] = useState(String(budget.savingsGoal || ""));
  const [cur, setCur] = useState(normalizeCurrency(budget.currency));
  const [catOpen, setCatOpen] = useState(false);
  const [newCatName, setNewCatName] = useState("");
  const [newCatEmoji, setNewCatEmoji] = useState("🏷️");
  // Time range filter: a specific month, last N days, or a custom start→end range
  const [rangeMode, setRangeMode] = useState<"month" | "days" | "custom">("month");
  const [daysBack, setDaysBack] = useState(30);
  const [viewMonth, setViewMonth] = useState(monthKey(todayStr()));
  const [fromDate, setFromDate] = useState(() => `${monthKey(todayStr())}-01`);
  const [toDate, setToDate] = useState(todayStr());
  const [showAllDays, setShowAllDays] = useState(false);


  const emojis = budget.categoryEmojis ?? {};
  const emojiOf = (c: string) => emojis[c] ?? "🏷️";

  const openNew = () => {
    setEditingId(null); setKind("expense"); setAmount(""); setCategory(budget.categories[0] ?? "Other"); setDate(todayStr()); setNote(""); setCounterparty(""); setOpen(true);
  };

  const openEdit = (entry: BudgetEntry) => {
    setEditingId(entry.id);
    setKind(entry.kind);
    setAmount(String(entry.amount));
    setCategory(entry.category);
    setDate(entry.date);
    setNote(entry.note ?? "");
    setCounterparty(entry.counterparty ?? "");
    setOpen(true);
  };
  useEffect(() => { if (newTick > 0) openNew(); }, [newTick]);

  const isLoan = kind === "borrowed" || kind === "lent";

  const save = () => {
    const amt = parseFloat(amount);
    if (!amt || amt <= 0) return;
    if (isLoan && !counterparty.trim()) return;
    unlockAudio(); playDing();
    setBudget(b => {
      const existing = editingId ? b.entries.find(entry => entry.id === editingId) : undefined;
      const entry: BudgetEntry = {
        id: existing?.id ?? uid(), date, kind, amount: amt,
        category: isLoan ? (kind === "borrowed" ? "Borrowed" : "Lent") : category,
        note: note.trim() || undefined,
        createdAt: existing?.createdAt ?? Date.now(),
        counterparty: isLoan ? counterparty.trim() : undefined,
        settled: isLoan ? (existing?.settled ?? false) : undefined,
        settledDate: isLoan ? existing?.settledDate : undefined,
      };
      return {
        ...b,
        entries: existing ? b.entries.map(item => item.id === existing.id ? entry : item) : [entry, ...b.entries],
      };
    });
    setOpen(false);
    setEditingId(null);
  };

  const remove = (id: string) => {
    unlockAudio(); playSwipe();
    setBudget(b => ({ ...b, entries: b.entries.filter(e => e.id !== id) }));
  };

  const toggleSettled = (id: string) => {
    unlockAudio(); playDing();
    setBudget(b => ({
      ...b,
      entries: b.entries.map(e => e.id === id ? { ...e, settled: !e.settled, settledDate: !e.settled ? todayStr() : undefined } : e),
    }));
  };

  const saveSettings = () => {
    setBudget(b => ({ ...b, monthlyBudget: parseFloat(mb) || 0, savingsGoal: parseFloat(sg) || 0, currency: normalizeCurrency(cur) }));
    setSettingsOpen(false);
  };

  const addCategory = () => {
    const name = newCatName.trim();
    if (!name) return;
    if (budget.categories.includes(name)) { setCategory(name); setCatOpen(false); return; }
    setBudget(b => ({
      ...b,
      categories: [...b.categories, name],
      categoryEmojis: { ...(b.categoryEmojis ?? {}), [name]: newCatEmoji || "🏷️" },
    }));
    setCategory(name);
    setNewCatName(""); setNewCatEmoji("🏷️"); setCatOpen(false);
  };

  const removeCategory = (c: string) => {
    setBudget(b => {
      const next = { ...(b.categoryEmojis ?? {}) };
      delete next[c];
      return { ...b, categories: b.categories.filter(x => x !== c), categoryEmojis: next };
    });
  };

  const currentMonth = monthKey(todayStr());

  // Entries inside the selected time range
  const rangeEntries = useMemo(() => {
    if (rangeMode === "month") {
      return budget.entries.filter(e => monthKey(e.date) === viewMonth);
    }
    if (rangeMode === "days") {
      const cutoff = new Date();
      cutoff.setDate(cutoff.getDate() - (daysBack - 1));
      const cutoffStr = localDate(cutoff);
      return budget.entries.filter(e => e.date >= cutoffStr && e.date <= todayStr());
    }
    const [f, t] = sortedRange(fromDate, toDate);
    return budget.entries.filter(e => (!f || e.date >= f) && (!t || e.date <= t));
  }, [budget.entries, rangeMode, viewMonth, daysBack, fromDate, toDate]);

  // Oldest entry date — used so "All time" can still show a real range label
  const earliest = useMemo(
    () => budget.entries.reduce((min, e) => (!min || e.date < min ? e.date : min), ""),
    [budget.entries],
  );

  const rangeLabel = useMemo(() => {
    if (rangeMode === "days") return `Last ${daysBack} days`;
    if (rangeMode === "custom") {
      const [f, t] = sortedRange(fromDate, toDate);
      if (!f && !t) return "All time";
      return `${fmtDay(f || earliest || todayStr())} → ${fmtDay(t || todayStr())}`;
    }
    const [y, m] = viewMonth.split("-").map(Number);
    const name = new Date(y, m - 1, 1).toLocaleDateString(undefined, { month: "long", year: "numeric" });
    return viewMonth === currentMonth ? `This month (${name})` : name;
  }, [rangeMode, daysBack, viewMonth, currentMonth, fromDate, toDate, earliest]);

  // Compact label for the stat cards
  const rangeChip = useMemo(() => {
    if (rangeMode !== "custom") return rangeLabel;
    const [f, t] = sortedRange(fromDate, toDate);
    if (!f && !t) return "all time";
    return `${fmtDay(f || earliest || todayStr(), false)} → ${fmtDay(t || todayStr(), false)}`;
  }, [rangeMode, rangeLabel, fromDate, toDate, earliest]);


  const shiftMonth = (delta: number) => {
    const [y, m] = viewMonth.split("-").map(Number);
    const d = new Date(y, m - 1 + delta, 1);
    setViewMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
  };

  const stats = useMemo(() => {
    const spent = rangeEntries.filter(e => e.kind === "expense").reduce((s, e) => s + e.amount, 0);
    const income = rangeEntries.filter(e => e.kind === "income").reduce((s, e) => s + e.amount, 0);
    const saved = rangeEntries.filter(e => e.kind === "savings").reduce((s, e) => s + e.amount, 0);
    const today = budget.entries.filter(e => e.date === todayStr() && e.kind === "expense").reduce((s, e) => s + e.amount, 0);
    const owe = budget.entries.filter(e => e.kind === "borrowed" && !e.settled).reduce((s, e) => s + e.amount, 0);
    const owed = budget.entries.filter(e => e.kind === "lent" && !e.settled).reduce((s, e) => s + e.amount, 0);
    const byCat: Record<string, number> = {};
    rangeEntries.filter(e => e.kind === "expense").forEach(e => { byCat[e.category] = (byCat[e.category] || 0) + e.amount; });
    return { spent, income, saved, today, byCat, owe, owed };
  }, [budget.entries, rangeEntries]);

  // Budget/savings goal progress only makes sense against the current month
  const currentMonthSpent = useMemo(() => budget.entries.filter(e => monthKey(e.date) === currentMonth && e.kind === "expense").reduce((s, e) => s + e.amount, 0), [budget.entries, currentMonth]);
  const currentMonthSaved = useMemo(() => budget.entries.filter(e => monthKey(e.date) === currentMonth && e.kind === "savings").reduce((s, e) => s + e.amount, 0), [budget.entries, currentMonth]);

  const cur$ = normalizeCurrency(budget.currency);
  const budgetPct = budget.monthlyBudget > 0 ? Math.min(100, Math.round((currentMonthSpent / budget.monthlyBudget) * 100)) : 0;
  const savingsPct = budget.savingsGoal > 0 ? Math.min(100, Math.round((currentMonthSaved / budget.savingsGoal) * 100)) : 0;

  const money = (v: number) => `${v < 0 ? "-" : ""}${cur$}${Math.abs(v).toFixed(0)}`;
  // What's still yours after the range's spending: income minus expenses.
  const moneyLeft = stats.income - stats.spent;

  const cards = [
    { icon: TrendingDown, label: `Spent · ${rangeChip}`, value: money(stats.spent), tint: "bg-destructive/10 text-destructive" },
    { icon: TrendingUp, label: `Income · ${rangeChip}`, value: money(stats.income), tint: "bg-priority-low/20 text-foreground" },
    { icon: Banknote, label: `Money left · ${rangeChip}`, value: money(moneyLeft), tint: moneyLeft >= 0 ? "bg-success/10 text-success-foreground" : "bg-destructive/15 text-destructive" },
    { icon: PiggyBank, label: `Saved · ${rangeChip}`, value: money(stats.saved), tint: "bg-accent text-foreground" },
    { icon: Wallet, label: "Today's expenses", value: money(stats.today), tint: "bg-secondary/25 text-foreground" },
    { icon: ArrowDownLeft, label: "I owe (borrowed)", value: money(stats.owe), tint: "bg-warning/15 text-warning-foreground" },
    { icon: ArrowUpRight, label: "Owed to me (lent)", value: money(stats.owed), tint: "bg-info/15 text-info-foreground" },
  ];



  const grouped = useMemo(() => {
    const g: Record<string, BudgetEntry[]> = {};
    [...rangeEntries].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt).forEach(e => {
      (g[e.date] ||= []).push(e);
    });
    return g;
  }, [rangeEntries]);

  const loans = useMemo(() => {
    return [...budget.entries]
      .filter(e => e.kind === "borrowed" || e.kind === "lent")
      .sort((a, b) => Number(a.settled) - Number(b.settled) || b.date.localeCompare(a.date));
  }, [budget.entries]);

  return (
    <div className="animate-fade-in space-y-6">
      {/* Time range filter */}
      <div className="flex items-center gap-2 flex-wrap">
        <Select
          value={rangeMode === "days" ? `days-${daysBack}` : rangeMode}
          onValueChange={(v) => {
            if (v === "month") { setRangeMode("month"); setViewMonth(currentMonth); }
            else if (v === "custom") { setRangeMode("custom"); setShowAllDays(false); }
            else { setRangeMode("days"); setDaysBack(parseInt(v.replace("days-", ""), 10)); }
          }}
        >
          <SelectTrigger className="rounded-xl w-[180px] h-9 text-xs"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="month">By month</SelectItem>
            <SelectItem value="days-10">Last 10 days</SelectItem>
            <SelectItem value="days-20">Last 20 days</SelectItem>
            <SelectItem value="days-30">Last 30 days</SelectItem>
            <SelectItem value="days-50">Last 50 days</SelectItem>
            <SelectItem value="custom">Custom dates</SelectItem>
          </SelectContent>
        </Select>
        {rangeMode === "month" && (
          <div className="flex items-center gap-1">
            <Button variant="outline" size="icon" onClick={() => shiftMonth(-1)} className="h-9 w-9 rounded-xl" aria-label="Previous month">
              <ChevronLeft className="w-4 h-4" />
            </Button>
            <span className="text-sm font-medium max-w-[190px] text-center leading-snug">{rangeLabel}</span>
            <Button variant="outline" size="icon" onClick={() => shiftMonth(1)} disabled={viewMonth >= currentMonth} className="h-9 w-9 rounded-xl" aria-label="Next month">
              <ChevronRight className="w-4 h-4" />
            </Button>
          </div>
        )}
        {rangeMode === "days" && <span className="text-xs text-muted-foreground">{rangeLabel}</span>}
        {rangeMode === "custom" && (
          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex items-center gap-1 rounded-lg border border-border bg-card px-2 h-10 max-w-full">
              <CalendarRange className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
              <Input
                type="date"
                value={fromDate}
                max={toDate || undefined}
                onChange={e => { setFromDate(e.target.value); setShowAllDays(false); }}
                aria-label="Start date"
                className="border-0 bg-transparent h-7 px-1 text-xs rounded-none focus-visible:ring-0 w-[115px] min-w-0 sm:w-[140px]"
              />
              <span className="text-xs text-muted-foreground">→</span>
              <Input
                type="date"
                value={toDate}
                min={fromDate || undefined}
                onChange={e => { setToDate(e.target.value); setShowAllDays(false); }}
                aria-label="End date"
                className="border-0 bg-transparent h-7 px-1 text-xs rounded-none focus-visible:ring-0 w-[115px] min-w-0 sm:w-[140px]"
              />
            </div>
            <div className="flex items-center gap-1 flex-wrap">
              {RANGE_PRESETS.map(p => (
                <Button key={p.label} variant="outline" size="sm" onClick={() => { setFromDate(p.from()); setToDate(p.to()); setShowAllDays(false); }} className="h-7 rounded-lg px-2.5 text-[11px]">
                  {p.label}
                </Button>
              ))}
            </div>
          </div>
        )}
      </div>


      {/* Stat cards */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
        {cards.map((c, i) => {
          const Icon = c.icon;
          return (
            <div key={i} className="rounded-2xl border border-border p-4 sm:p-5 bg-card">
              <div className={cn("w-9 h-9 rounded-xl flex items-center justify-center mb-2", c.tint)}>
                <Icon className="w-4 h-4" />
              </div>
              <p className="text-xs leading-relaxed text-muted-foreground">{c.label}</p>
              <p className="font-serif text-2xl mt-2 tabular-nums break-all">{c.value}</p>
            </div>
          );
        })}
      </div>

      {/* Goals */}
      <div className="grid md:grid-cols-2 gap-4">
        <div className="rounded-2xl border border-border p-4 sm:p-5 bg-card">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <span className="text-sm font-medium">Monthly budget</span>
            <span className="text-xs text-muted-foreground">{cur$}{currentMonthSpent.toFixed(0)} / {cur$}{budget.monthlyBudget || 0}</span>
          </div>
          <Progress value={budgetPct} className={cn("h-2", budgetPct >= 90 && "[&>div]:bg-destructive")} />
          <p className="text-[11px] text-muted-foreground mt-2">
            {budget.monthlyBudget > 0 ? (currentMonthSpent > budget.monthlyBudget ? `Over by ${cur$}${(currentMonthSpent - budget.monthlyBudget).toFixed(0)}` : `${cur$}${(budget.monthlyBudget - currentMonthSpent).toFixed(0)} left`) : "Set a monthly budget in settings"}
          </p>
        </div>
        <div className="rounded-2xl border border-border p-4 sm:p-5 bg-card">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <span className="text-sm font-medium">Savings goal</span>
            <span className="text-xs text-muted-foreground">{cur$}{currentMonthSaved.toFixed(0)} / {cur$}{budget.savingsGoal || 0}</span>
          </div>
          <Progress value={savingsPct} className="h-2" />
          <p className="text-[11px] text-muted-foreground mt-2">
            {budget.savingsGoal > 0 ? `${savingsPct}% of monthly goal` : "Set a savings goal in settings"}
          </p>
        </div>
      </div>

      <div className="flex gap-2 flex-wrap">
        <Button onClick={openNew} className="rounded-xl">+ Add entry</Button>
        <Button variant="outline" onClick={() => { setMb(String(budget.monthlyBudget || "")); setSg(String(budget.savingsGoal || "")); setCur(normalizeCurrency(budget.currency)); setSettingsOpen(true); }} className="rounded-xl">Settings</Button>
        <Button variant="outline" disabled={rangeEntries.length === 0} onClick={() => exportBudgetCsv(rangeEntries)} className="rounded-xl"><Download className="h-4 w-4 mr-1" />Export CSV ({rangeEntries.length})</Button>
      </div>

      <Tabs defaultValue="entries" className="w-full">
        <TabsList className="rounded-lg h-auto flex-wrap gap-1">
          <TabsTrigger value="entries" className="rounded-xl">Entries</TabsTrigger>
          <TabsTrigger value="categories" className="rounded-xl">By Category</TabsTrigger>
          <TabsTrigger value="loans" className="rounded-xl">Loans {stats.owe + stats.owed > 0 ? `(${cur$}${(stats.owe + stats.owed).toFixed(0)})` : ""}</TabsTrigger>
        </TabsList>
        <TabsContent value="entries">
          {rangeEntries.length === 0 ? (
            <div className="mt-4"><EmptyState variant="notes" /></div>
          ) : (
            <div className="space-y-4 mt-4">
              {(showAllDays ? Object.entries(grouped) : Object.entries(grouped).slice(0, 30)).map(([d, list]) => {
                const dayTotal = list.filter(e => e.kind === "expense").reduce((s, e) => s + e.amount, 0);
                return (
                  <div key={d} className="rounded-2xl border border-border bg-card overflow-hidden">
                    <div className="px-4 py-2 bg-muted/30 flex items-center justify-between text-xs">
                      <span className="font-medium">{new Date(d).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })}</span>
                      <span className="text-muted-foreground">Spent: {cur$}{dayTotal.toFixed(0)}</span>
                    </div>
                    <div className="divide-y divide-border">
                      {list.map(e => {
                        const meta = KIND_META[e.kind];
                        const isExpense = e.kind === "expense" || e.kind === "borrowed";
                        const catEmoji = (e.kind === "expense" || e.kind === "income" || e.kind === "savings") ? emojiOf(e.category) : meta.emoji;
                        return (
                          <div key={e.id} className="group flex flex-wrap sm:flex-nowrap items-center gap-2 sm:gap-3 px-3 sm:px-4 py-3">
                            <div className="w-8 h-8 rounded-lg bg-muted/50 flex items-center justify-center text-base shrink-0">{catEmoji}</div>
                            <div className="flex-1 min-w-0">
                              <div className="text-sm break-words">
                                {e.counterparty ? <span className="font-medium">{e.counterparty}</span> : e.category}
                                {e.note ? <span className="text-muted-foreground"> · {e.note}</span> : null}
                              </div>
                              <div className="text-[10px] text-muted-foreground uppercase tracking-wider flex items-center gap-1">
                                <span className={cn("w-1.5 h-1.5 rounded-full", meta.color)} />
                                {meta.label}{e.settled ? " · settled" : ""}
                              </div>
                            </div>
                            <div className={cn("font-medium tabular-nums ml-auto break-all", isExpense ? "text-destructive" : "text-foreground", e.settled && "line-through opacity-60")}>
                              {isExpense ? "-" : "+"}{cur$}{e.amount.toFixed(0)}
                            </div>
                            {(e.kind === "borrowed" || e.kind === "lent") && (
                              <button onClick={() => toggleSettled(e.id)} title={e.settled ? "Mark unpaid" : "Mark settled"} className={cn("w-7 h-7 rounded-lg flex items-center justify-center transition-soft", e.settled ? "bg-priority-low/30" : "bg-muted hover:bg-muted/70")}>
                                <Check className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <Button variant="ghost" size="icon" onClick={() => openEdit(e)} className="h-7 w-7 text-muted-foreground hover:text-foreground" aria-label={`Edit ${e.counterparty || e.category} entry`}>
                              <Pencil className="w-3.5 h-3.5" />
                            </Button>
                            <Button variant="ghost" size="icon" onClick={() => remove(e.id)} aria-label={`Delete ${e.counterparty || e.category} entry`} className="h-7 w-7 shrink-0 text-muted-foreground hover:text-destructive transition-soft">
                              <Trash2 className="w-4 h-4" />
                            </Button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
              {Object.keys(grouped).length > 30 && (
                <Button
                  variant={showAllDays ? "ghost" : "outline"}
                  onClick={() => setShowAllDays(v => !v)}
                  className={cn("rounded-xl w-full", showAllDays && "text-xs text-muted-foreground")}
                >
                  {showAllDays ? "Show less" : `Show all ${Object.keys(grouped).length} days`}
                </Button>
              )}
            </div>

          )}
        </TabsContent>
        <TabsContent value="categories">
          <div className="mt-4 rounded-2xl border border-border bg-card p-4 space-y-3">
            {Object.keys(stats.byCat).length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-6">No expenses in {rangeLabel.toLowerCase()} yet.</p>
            ) : (
              Object.entries(stats.byCat).sort((a, b) => b[1] - a[1]).map(([cat, amt]) => {
                const pct = stats.spent > 0 ? Math.round((amt / stats.spent) * 100) : 0;
                return (
                  <div key={cat}>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="font-medium flex items-center gap-1.5"><span>{emojiOf(cat)}</span>{cat}</span>
                      <span className="text-muted-foreground">{cur$}{amt.toFixed(0)} · {pct}%</span>
                    </div>
                    <Progress value={pct} className="h-1.5" />
                  </div>
                );
              })
            )}
          </div>
          <div className="mt-4 rounded-2xl border border-border bg-card p-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-medium">Manage categories</h3>
              <Button size="sm" variant="outline" onClick={() => setCatOpen(true)} className="rounded-lg h-8"><Plus className="w-3.5 h-3.5 mr-1" />New</Button>
            </div>
            <div className="flex flex-wrap gap-2">
              {budget.categories.map(c => (
                <div key={c} className="group flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-border text-xs bg-muted/30">
                  <span>{emojiOf(c)}</span>
                  <span>{c}</span>
                  {budget.categories.length > 1 && (
                    <button onClick={() => removeCategory(c)} className="opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-destructive"><Trash2 className="w-3 h-3" /></button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </TabsContent>
        <TabsContent value="loans">
          <div className="mt-4 space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-2xl border border-border p-4 sm:p-5 bg-card">
                <p className="text-[11px] text-muted-foreground">You owe (debit)</p>
                <p className="font-serif text-2xl text-warning-foreground break-all tabular-nums">{cur$}{stats.owe.toFixed(0)}</p>
              </div>
              <div className="rounded-2xl border border-border p-4 sm:p-5 bg-card">
                <p className="text-[11px] text-muted-foreground">Owed to you (credit)</p>
                <p className="font-serif text-2xl text-info-foreground break-all tabular-nums">{cur$}{stats.owed.toFixed(0)}</p>
              </div>
            </div>
            {loans.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-8">No loans yet. Add a Borrowed or Lent entry to track it.</p>
            ) : (
              <div className="rounded-2xl border border-border bg-card divide-y divide-border overflow-hidden">
                {loans.map(e => {
                  const meta = KIND_META[e.kind];
                  return (
                    <div key={e.id} className="group flex flex-wrap sm:flex-nowrap items-center gap-2 sm:gap-3 px-3 sm:px-4 py-3">
                      <div className="w-8 h-8 rounded-lg bg-muted/50 flex items-center justify-center text-base shrink-0">{meta.emoji}</div>
                      <div className="flex-1 min-w-0">
                        <div className="text-sm break-words"><span className="font-medium">{e.counterparty || "—"}</span>{e.note ? <span className="text-muted-foreground"> · {e.note}</span> : null}</div>
                        <div className="text-[10px] text-muted-foreground uppercase tracking-wider">{meta.label} · {new Date(e.date).toLocaleDateString(undefined, { month: "short", day: "numeric" })}{e.settled ? ` · settled ${e.settledDate ?? ""}` : ""}</div>
                      </div>
                      <div className={cn("font-medium tabular-nums ml-auto break-all", e.settled && "line-through opacity-60", e.kind === "borrowed" ? "text-warning-foreground" : "text-info-foreground")}>{cur$}{e.amount.toFixed(0)}</div>
                      <button onClick={() => toggleSettled(e.id)} className={cn("text-[11px] px-2.5 py-1 rounded-lg transition-soft", e.settled ? "bg-priority-low/30" : "bg-muted hover:bg-muted/70")}>{e.settled ? "Reopen" : "Mark paid"}</button>
                      <Button variant="ghost" size="icon" onClick={() => openEdit(e)} className="h-7 w-7 text-muted-foreground hover:text-foreground" aria-label={`Edit ${e.counterparty || "loan"} entry`}>
                        <Pencil className="w-3.5 h-3.5" />
                      </Button>
                      <Button variant="ghost" size="icon" onClick={() => remove(e.id)} aria-label={`Delete ${e.counterparty || "loan"} entry`} className="h-7 w-7 text-muted-foreground hover:text-destructive"><Trash2 className="w-4 h-4" /></Button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </TabsContent>
      </Tabs>

      {/* Add entry dialog */}
      <Dialog open={open} onOpenChange={(next) => { setOpen(next); if (!next) setEditingId(null); }}>
        <DialogContent className="rounded-2xl">
          <DialogHeader><DialogTitle className="font-serif">{editingId ? "Edit entry" : "New entry"}</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
              {(Object.keys(KIND_META) as BudgetKind[]).map(k => (
                <button key={k} onClick={() => setKind(k)} className={cn(
                  "px-1 py-2 rounded-xl text-[11px] border transition-soft flex flex-col items-center gap-0.5",
                  kind === k ? "bg-foreground text-background border-foreground" : "border-border hover:bg-muted"
                )}>
                  <span className="text-base leading-none">{KIND_META[k].emoji}</span>
                  <span className="capitalize">{k}</span>
                </button>
              ))}
            </div>
            <Input type="number" inputMode="decimal" placeholder={`Amount (${cur$})`} value={amount} onChange={e => setAmount(e.target.value)} className="rounded-xl text-lg" autoFocus />
            {isLoan ? (
              <Input placeholder={kind === "borrowed" ? "Who did you borrow from?" : "Who borrowed from you?"} value={counterparty} onChange={e => setCounterparty(e.target.value)} className="rounded-xl" />
            ) : (
              <div className="flex gap-2">
                <Select value={category} onValueChange={(v) => { if (v === "__new__") { setCatOpen(true); } else setCategory(v); }}>
                  <SelectTrigger className="rounded-xl"><SelectValue placeholder="Category" /></SelectTrigger>
                  <SelectContent>
                    {budget.categories.map(c => <SelectItem key={c} value={c}><span className="mr-2">{emojiOf(c)}</span>{c}</SelectItem>)}
                    <SelectItem value="__new__">➕ Create new…</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}
            <Input type="date" value={date} onChange={e => setDate(e.target.value)} className="rounded-xl" />
            <Input placeholder="Note (optional)" value={note} onChange={e => setNote(e.target.value)} className="rounded-xl" maxLength={140} />
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => { setOpen(false); setEditingId(null); }} className="rounded-xl">Cancel</Button>
            <Button onClick={save} className="rounded-xl">{editingId ? "Save changes" : "Save"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* New category dialog */}
      <Dialog open={catOpen} onOpenChange={setCatOpen}>
        <DialogContent className="rounded-2xl max-w-sm">
          <DialogHeader><DialogTitle className="font-serif">New category</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div>
              <label className="text-xs text-muted-foreground">Emoji</label>
              <Input value={newCatEmoji} onChange={e => setNewCatEmoji(e.target.value)} maxLength={4} className="rounded-xl text-xl w-20" />
              <div className="flex flex-wrap gap-1 mt-2">
                {["🏷️","🍔","🚗","🧾","🛍️","🎬","💊","🎓","✈️","🏠","🎁","☕","💻","🐾","👶","💼","🎮","💪","📚","🍕","⛽"].map(e => (
                  <button key={e} type="button" onClick={() => setNewCatEmoji(e)} className={cn("w-8 h-8 rounded-lg text-base hover:bg-muted", newCatEmoji === e && "bg-muted ring-1 ring-foreground/30")}>{e}</button>
                ))}
              </div>
            </div>
            <div>
              <label className="text-xs text-muted-foreground">Name</label>
              <Input value={newCatName} onChange={e => setNewCatName(e.target.value)} placeholder="e.g. Coffee" className="rounded-xl" autoFocus />
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setCatOpen(false)} className="rounded-xl">Cancel</Button>
            <Button onClick={addCategory} className="rounded-xl">Add</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Settings dialog */}
      <Dialog open={settingsOpen} onOpenChange={setSettingsOpen}>
        <DialogContent className="rounded-2xl">
          <DialogHeader><DialogTitle className="font-serif">Budget settings</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div>
              <label className="text-xs text-muted-foreground">Currency symbol</label>
              <div className="grid grid-cols-4 gap-1.5 mt-1.5 max-h-[176px] overflow-y-auto pr-1">
                {CURRENCY_PRESETS.map(p => {
                  const active = normalizeCurrency(cur) === p.symbol;
                  return (
                    <Button
                      key={p.code}
                      type="button"
                      variant={active ? "default" : "outline"}
                      onClick={() => setCur(p.symbol)}
                      aria-pressed={active}
                      title={p.name}
                      className="h-12 rounded-xl flex-col gap-0.5 px-1"
                    >
                      <span className="text-sm leading-none">{p.symbol}</span>
                      <span className="text-[9px] leading-none opacity-70">{p.code}</span>
                    </Button>
                  );
                })}
              </div>
              <Input value={cur} onChange={e => setCur(e.target.value)} maxLength={3} placeholder="₹" aria-label="Custom currency symbol" className="rounded-xl mt-2" />
              <p className="text-[11px] text-muted-foreground mt-1">Tap a symbol, or type your own (up to 3 characters) — "Rup", "Rs" and "INR" all show as ₹.</p>

            </div>

            <div>
              <label className="text-xs text-muted-foreground">Monthly budget</label>
              <Input type="number" value={mb} onChange={e => setMb(e.target.value)} className="rounded-xl" />
            </div>
            <div>
              <label className="text-xs text-muted-foreground">Monthly savings goal</label>
              <Input type="number" value={sg} onChange={e => setSg(e.target.value)} className="rounded-xl" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setSettingsOpen(false)} className="rounded-xl">Cancel</Button>
            <Button onClick={saveSettings} className="rounded-xl">Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
