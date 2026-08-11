import { useMemo, useState, useEffect } from "react";
import { useStore } from "@/lib/store";
import { useVault } from "@/lib/vault";
import { uid } from "@/lib/storage";
import { VaultItem, VaultKind } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Lock, LockOpen, Plus, Trash2, EyeOff, Check } from "lucide-react";
import { toast } from "sonner";

const KIND_META: Record<VaultKind, { label: string; emoji: string }> = {
  note: { label: "Note", emoji: "🗒️" },
  task: { label: "Task", emoji: "✅" },
  project: { label: "Project", emoji: "📁" },
  goal: { label: "Goal", emoji: "🎯" },
  money: { label: "Money", emoji: "💰" },
  other: { label: "Other", emoji: "🔒" },
};

function UnlockGate() {
  const { unlock } = useVault();
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const msg = await unlock(pw);
    setBusy(false);
    setPw("");
    if (msg) setErr(msg);
    else setErr(null);
  };

  return (
    <div className="flex justify-center pt-6">
      <Card className="w-full max-w-md p-7 rounded-3xl shadow-soft text-center">
        <div className="w-14 h-14 mx-auto rounded-2xl bg-secondary/40 flex items-center justify-center">
          <Lock className="w-6 h-6 text-foreground/70" />
        </div>
        <h2 className="font-serif text-2xl mt-4">Incognito Vault</h2>
        <p className="text-sm text-muted-foreground mt-2">
          Private items live here — hidden from every other screen. Enter your account password to unlock.
          It re-locks automatically after 5 minutes of inactivity.
        </p>
        <form onSubmit={submit} className="mt-5 space-y-3 text-left">
          <Input
            type="password"
            autoComplete="current-password"
            placeholder="Account password"
            value={pw}
            maxLength={200}
            onChange={(e) => { setPw(e.target.value); setErr(null); }}
            className="rounded-xl"
          />
          {err && <p className="text-xs text-destructive">{err}</p>}
          <Button type="submit" disabled={busy || !pw} className="w-full rounded-xl">
            <LockOpen className="w-4 h-4 mr-2" /> {busy ? "Unlocking…" : "Unlock vault"}
          </Button>
        </form>
      </Card>
    </div>
  );
}

export function VaultView({ newTick }: { newTick?: number }) {
  const { vault, setVault } = useStore();
  const { unlocked, lock } = useVault();
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<VaultKind>("note");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [amount, setAmount] = useState("");
  const [filter, setFilter] = useState<VaultKind | "all">("all");

  useEffect(() => {
    if (newTick && unlocked) setOpen(true);
  }, [newTick, unlocked]);

  const items = useMemo(
    () => [...vault].filter(v => filter === "all" || v.kind === filter).sort((a, b) => b.createdAt - a.createdAt),
    [vault, filter],
  );

  if (!unlocked) return <UnlockGate />;

  const add = () => {
    const t = title.trim().slice(0, 200);
    if (!t) return;
    const item: VaultItem = {
      id: uid(),
      kind,
      title: t,
      body: body.trim().slice(0, 5000) || undefined,
      amount: kind === "money" && amount ? Number(amount) : undefined,
      done: kind === "task" ? false : undefined,
      createdAt: Date.now(),
    };
    setVault(prev => [item, ...prev]);
    setTitle(""); setBody(""); setAmount("");
    setOpen(false);
    toast.success("Saved privately");
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={() => setOpen(true)} className="rounded-xl">
          <Plus className="w-4 h-4 mr-1.5" /> Add private item
        </Button>
        <Button variant="outline" onClick={lock} className="rounded-xl">
          <Lock className="w-4 h-4 mr-1.5" /> Lock now
        </Button>
        <span className="text-xs text-muted-foreground flex items-center gap-1.5 ml-auto">
          <EyeOff className="w-3.5 h-3.5" /> Visible only to you, auto-locks after 5 min idle
        </span>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {(["all", ...Object.keys(KIND_META)] as (VaultKind | "all")[]).map(k => (
          <button
            key={k}
            onClick={() => setFilter(k)}
            className={`px-3 py-1.5 rounded-full text-xs border transition-colors ${filter === k ? "bg-foreground text-background border-foreground" : "border-border hover:bg-secondary/30"}`}
          >
            {k === "all" ? "All" : `${KIND_META[k].emoji} ${KIND_META[k].label}`}
          </button>
        ))}
      </div>

      {items.length === 0 ? (
        <Card className="p-10 rounded-3xl text-center text-sm text-muted-foreground">
          Nothing here yet. Anything you add — a note, task, project, goal or amount — stays inside the vault.
        </Card>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {items.map(it => (
            <Card key={it.id} className="p-4 rounded-2xl group">
              <div className="flex items-start gap-2">
                <span aria-hidden className="text-lg leading-none">{KIND_META[it.kind].emoji}</span>
                <div className="min-w-0 flex-1">
                  <div className={`font-medium break-words ${it.done ? "line-through text-muted-foreground" : ""}`}>{it.title}</div>
                  {it.body && <p className="text-sm text-muted-foreground mt-1 whitespace-pre-wrap break-words">{it.body}</p>}
                  {it.amount !== undefined && <div className="text-sm mt-1">Amount: {it.amount}</div>}
                  <div className="text-[11px] text-muted-foreground mt-2">{KIND_META[it.kind].label} · {new Date(it.createdAt).toLocaleDateString()}</div>
                </div>
                <div className="flex flex-col gap-1">
                  {it.kind === "task" && (
                    <Button size="icon" variant="ghost" aria-label="Toggle done" className="h-7 w-7 rounded-lg"
                      onClick={() => setVault(prev => prev.map(v => v.id === it.id ? { ...v, done: !v.done } : v))}>
                      <Check className="w-4 h-4" />
                    </Button>
                  )}
                  <Button size="icon" variant="ghost" aria-label="Delete private item" className="h-7 w-7 rounded-lg text-destructive"
                    onClick={() => setVault(prev => prev.filter(v => v.id !== it.id))}>
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="rounded-3xl">
          <DialogHeader><DialogTitle>New private item</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <Select value={kind} onValueChange={(v) => setKind(v as VaultKind)}>
              <SelectTrigger className="rounded-xl"><SelectValue /></SelectTrigger>
              <SelectContent>
                {(Object.keys(KIND_META) as VaultKind[]).map(k => (
                  <SelectItem key={k} value={k}>{KIND_META[k].emoji} {KIND_META[k].label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Input placeholder="Title" value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} className="rounded-xl" />
            <Textarea placeholder="Details (optional)" value={body} maxLength={5000} onChange={(e) => setBody(e.target.value)} className="rounded-xl min-h-24" />
            {kind === "money" && (
              <Input type="number" inputMode="decimal" placeholder="Amount" value={amount} onChange={(e) => setAmount(e.target.value)} className="rounded-xl" />
            )}
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)} className="rounded-xl">Cancel</Button>
            <Button onClick={add} disabled={!title.trim()} className="rounded-xl">Save privately</Button>
          </DialogFooter>
        </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
