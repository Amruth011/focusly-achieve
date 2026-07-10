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
import { Trash2, TrendingDown, TrendingUp, PiggyBank, Wallet } from "lucide-react";
import { playDing, playSwipe, unlockAudio } from "@/lib/sounds";
import { cn } from "@/lib/utils";

const todayStr = () => new Date().toISOString().slice(0, 10);
const monthKey = (d: string) => d.slice(0, 7);

export function BudgetView({ newTick }: { newTick: number }) {
  const { budget, setBudget } = useStore();
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<BudgetKind>("expense");
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState(budget.categories[0] ?? "Other");
  const [date, setDate] = useState(todayStr());
  const [note, setNote] = useState("");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [mb, setMb] = useState(String(budget.monthlyBudget || ""));
  const [sg, setSg] = useState(String(budget.savingsGoal || ""));
  const [cur, setCur] = useState(budget.currency ?? "₹");

  const openNew = () => {
    setKind("expense"); setAmount(""); setCategory(budget.categories[0] ?? "Other"); setDate(todayStr()); setNote(""); setOpen(true);
  };
  useEffect(() => { if (newTick > 0) openNew(); }, [newTick]);

  const save = () => {
    const amt = parseFloat(amount);
    if (!amt || amt <= 0) return;
    unlockAudio(); playDing();
    const entry: BudgetEntry = { id: uid(), date, kind, amount: amt, category, note: note.trim() || undefined, createdAt: Date.now() };
    setBudget(b => ({ ...b, entries: [entry, ...b.entries] }));
    setOpen(false);
  };

  const remove = (id: string) => {
    unlockAudio(); playSwipe();
    setBudget(b => ({ ...b, entries: b.entries.filter(e => e.id !== id) }));
  };

  const saveSettings = () => {
    setBudget(b => ({ ...b, monthlyBudget: parseFloat(mb) || 0, savingsGoal: parseFloat(sg) || 0, currency: cur || "₹" }));
    setSettingsOpen(false);
  };

  const currentMonth = monthKey(todayStr());
  const stats = useMemo(() => {
    const monthEntries = budget.entries.filter(e => monthKey(e.date) === currentMonth);
    const spent = monthEntries.filter(e => e.kind === "expense").reduce((s, e) => s + e.amount, 0);
    const income = monthEntries.filter(e => e.kind === "income").reduce((s, e) => s + e.amount, 0);
    const saved = monthEntries.filter(e => e.kind === "savings").reduce((s, e) => s + e.amount, 0);
    const today = budget.entries.filter(e => e.date === todayStr() && e.kind === "expense").reduce((s, e) => s + e.amount, 0);
    const byCat: Record<string, number> = {};
    monthEntries.filter(e => e.kind === "expense").forEach(e => { byCat[e.category] = (byCat[e.category] || 0) + e.amount; });
    return { spent, income, saved, today, byCat, monthEntries };
  }, [budget.entries, currentMonth]);

  const cur$ = budget.currency ?? "₹";
  const budgetPct = budget.monthlyBudget > 0 ? Math.min(100, Math.round((stats.spent / budget.monthlyBudget) * 100)) : 0;
  const savingsPct = budget.savingsGoal > 0 ? Math.min(100, Math.round((stats.saved / budget.savingsGoal) * 100)) : 0;

  const cards = [
    { icon: TrendingDown, label: "Spent this month", value: `${cur$}${stats.spent.toFixed(0)}`, tint: "bg-destructive/10 text-destructive" },
    { icon: TrendingUp, label: "Income this month", value: `${cur$}${stats.income.toFixed(0)}`, tint: "bg-priority-low/20 text-foreground" },
    { icon: PiggyBank, label: "Saved this month", value: `${cur$}${stats.saved.toFixed(0)}`, tint: "bg-accent text-foreground" },
    { icon: Wallet, label: "Today's expenses", value: `${cur$}${stats.today.toFixed(0)}`, tint: "bg-secondary/25 text-foreground" },
  ];

  const grouped = useMemo(() => {
    const g: Record<string, BudgetEntry[]> = {};
    [...budget.entries].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt).forEach(e => {
      (g[e.date] ||= []).push(e);
    });
    return g;
  }, [budget.entries]);

  return (
    <div className="animate-fade-in space-y-6">
      {/* Stat cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {cards.map((c, i) => {
          const Icon = c.icon;
          return (
            <div key={i} className="rounded-2xl border border-border p-4 bg-card">
              <div className={cn("w-9 h-9 rounded-xl flex items-center justify-center mb-2", c.tint)}>
                <Icon className="w-4 h-4" />
              </div>
              <p className="text-[11px] text-muted-foreground">{c.label}</p>
              <p className="font-serif text-xl mt-0.5">{c.value}</p>
            </div>
          );
        })}
      </div>

      {/* Goals */}
      <div className="grid md:grid-cols-2 gap-4">
        <div className="rounded-2xl border border-border p-4 bg-card">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-medium">Monthly budget</span>
            <span className="text-xs text-muted-foreground">{cur$}{stats.spent.toFixed(0)} / {cur$}{budget.monthlyBudget || 0}</span>
          </div>
          <Progress value={budgetPct} className={cn("h-2", budgetPct >= 90 && "[&>div]:bg-destructive")} />
          <p className="text-[11px] text-muted-foreground mt-2">
            {budget.monthlyBudget > 0 ? (stats.spent > budget.monthlyBudget ? `Over by ${cur$}${(stats.spent - budget.monthlyBudget).toFixed(0)}` : `${cur$}${(budget.monthlyBudget - stats.spent).toFixed(0)} left`) : "Set a monthly budget in settings"}
          </p>
        </div>
        <div className="rounded-2xl border border-border p-4 bg-card">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-medium">Savings goal</span>
            <span className="text-xs text-muted-foreground">{cur$}{stats.saved.toFixed(0)} / {cur$}{budget.savingsGoal || 0}</span>
          </div>
          <Progress value={savingsPct} className="h-2" />
          <p className="text-[11px] text-muted-foreground mt-2">
            {budget.savingsGoal > 0 ? `${savingsPct}% of monthly goal` : "Set a savings goal in settings"}
          </p>
        </div>
      </div>

      <div className="flex gap-2">
        <Button onClick={openNew} className="rounded-xl">+ Add entry</Button>
        <Button variant="outline" onClick={() => { setMb(String(budget.monthlyBudget || "")); setSg(String(budget.savingsGoal || "")); setCur(budget.currency ?? "₹"); setSettingsOpen(true); }} className="rounded-xl">Settings</Button>
      </div>

      <Tabs defaultValue="entries" className="w-full">
        <TabsList className="rounded-2xl">
          <TabsTrigger value="entries" className="rounded-xl">Entries</TabsTrigger>
          <TabsTrigger value="categories" className="rounded-xl">By Category</TabsTrigger>
        </TabsList>
        <TabsContent value="entries">
          {budget.entries.length === 0 ? (
            <div className="mt-4"><EmptyState variant="notes" /></div>
          ) : (
            <div className="space-y-4 mt-4">
              {Object.entries(grouped).slice(0, 30).map(([d, list]) => {
                const dayTotal = list.filter(e => e.kind === "expense").reduce((s, e) => s + e.amount, 0);
                return (
                  <div key={d} className="rounded-2xl border border-border bg-card overflow-hidden">
                    <div className="px-4 py-2 bg-muted/30 flex items-center justify-between text-xs">
                      <span className="font-medium">{new Date(d).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })}</span>
                      <span className="text-muted-foreground">Spent: {cur$}{dayTotal.toFixed(0)}</span>
                    </div>
                    <div className="divide-y divide-border">
                      {list.map(e => (
                        <div key={e.id} className="group flex items-center gap-3 px-4 py-3">
                          <div className={cn(
                            "w-2 h-2 rounded-full",
                            e.kind === "expense" && "bg-destructive",
                            e.kind === "income" && "bg-priority-low",
                            e.kind === "savings" && "bg-primary",
                          )} />
                          <div className="flex-1 min-w-0">
                            <div className="text-sm truncate">{e.category}{e.note ? <span className="text-muted-foreground"> · {e.note}</span> : null}</div>
                            <div className="text-[10px] text-muted-foreground uppercase tracking-wider">{e.kind}</div>
                          </div>
                          <div className={cn("font-medium tabular-nums", e.kind === "expense" ? "text-destructive" : "text-foreground")}>
                            {e.kind === "expense" ? "-" : "+"}{cur$}{e.amount.toFixed(0)}
                          </div>
                          <button onClick={() => remove(e.id)} className="opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-destructive transition-soft">
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </TabsContent>
        <TabsContent value="categories">
          <div className="mt-4 rounded-2xl border border-border bg-card p-4 space-y-3">
            {Object.keys(stats.byCat).length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-6">No expenses this month yet.</p>
            ) : (
              Object.entries(stats.byCat).sort((a, b) => b[1] - a[1]).map(([cat, amt]) => {
                const pct = stats.spent > 0 ? Math.round((amt / stats.spent) * 100) : 0;
                return (
                  <div key={cat}>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="font-medium">{cat}</span>
                      <span className="text-muted-foreground">{cur$}{amt.toFixed(0)} · {pct}%</span>
                    </div>
                    <Progress value={pct} className="h-1.5" />
                  </div>
                );
              })
            )}
          </div>
        </TabsContent>
      </Tabs>

      {/* Add entry dialog */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="rounded-2xl">
          <DialogHeader><DialogTitle className="font-serif">New entry</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-2">
              {(["expense", "income", "savings"] as BudgetKind[]).map(k => (
                <button key={k} onClick={() => setKind(k)} className={cn(
                  "px-3 py-2 rounded-xl text-sm capitalize border transition-soft",
                  kind === k ? "bg-foreground text-background border-foreground" : "border-border hover:bg-muted"
                )}>{k}</button>
              ))}
            </div>
            <Input type="number" inputMode="decimal" placeholder="Amount" value={amount} onChange={e => setAmount(e.target.value)} className="rounded-xl text-lg" autoFocus />
            <Select value={category} onValueChange={setCategory}>
              <SelectTrigger className="rounded-xl"><SelectValue placeholder="Category" /></SelectTrigger>
              <SelectContent>
                {budget.categories.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
              </SelectContent>
            </Select>
            <Input type="date" value={date} onChange={e => setDate(e.target.value)} className="rounded-xl" />
            <Input placeholder="Note (optional)" value={note} onChange={e => setNote(e.target.value)} className="rounded-xl" maxLength={140} />
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)} className="rounded-xl">Cancel</Button>
            <Button onClick={save} className="rounded-xl">Save</Button>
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
              <Input value={cur} onChange={e => setCur(e.target.value)} maxLength={3} className="rounded-xl" />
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
