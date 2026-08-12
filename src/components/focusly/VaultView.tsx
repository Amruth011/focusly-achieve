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
import { Lock, LockOpen, Plus, Trash2, Eye, EyeOff, Check, KeyRound } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";

const KIND_META: Record<VaultKind, { label: string; emoji: string }> = {
  note: { label: "Note", emoji: "🗒️" },
  task: { label: "Task", emoji: "✅" },
  project: { label: "Project", emoji: "📁" },
  goal: { label: "Goal", emoji: "🎯" },
  money: { label: "Money", emoji: "💰" },
  other: { label: "Other", emoji: "🔒" },
};

function PasswordField({
  value, onChange, placeholder, autoComplete,
}: { value: string; onChange: (v: string) => void; placeholder: string; autoComplete: string }) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <Input
        type={show ? "text" : "password"}
        autoComplete={autoComplete}
        placeholder={placeholder}
        value={value}
        maxLength={200}
        onChange={(e) => onChange(e.target.value)}
        className="rounded-xl pr-10"
      />
      <button
        type="button"
        onClick={() => setShow(s => !s)}
        aria-label={show ? "Hide password" : "Show password"}
        className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted"
      >
        {show ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
      </button>
    </div>
  );
}

const scorePassword = (pw: string) => {
  if (!pw) return 0;
  let s = 0;
  if (pw.length >= 8) s++;
  if (pw.length >= 12) s++;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) s++;
  if (/\d/.test(pw)) s++;
  if (/[^A-Za-z0-9]/.test(pw)) s++;
  if (/^(.)\1+$/.test(pw) || /^(?:123456|password|qwerty|abc123|letmein)/i.test(pw)) s = Math.min(s, 1);
  return Math.min(4, s);
};

const STRENGTH = [
  { label: "Too weak", color: "bg-destructive" },
  { label: "Weak", color: "bg-destructive" },
  { label: "Fair", color: "bg-amber-500" },
  { label: "Good", color: "bg-primary" },
  { label: "Strong", color: "bg-primary" },
];

function StrengthMeter({ value }: { value: string }) {
  const score = scorePassword(value);
  const meta = STRENGTH[score];
  return (
    <div className="space-y-1.5">
      <div className="flex gap-1.5" role="progressbar" aria-label="Password strength"
        aria-valuemin={0} aria-valuemax={4} aria-valuenow={score} aria-valuetext={meta.label}>
        {[0, 1, 2, 3].map(i => (
          <span key={i} className={cn("h-1.5 flex-1 rounded-full transition-soft", i < score ? meta.color : "bg-muted")} />
        ))}
      </div>
      <p className="text-[11px] text-muted-foreground">
        Strength: <span className="font-medium text-foreground/80">{value ? meta.label : "—"}</span>
        {score < 3 && value ? " · mix upper & lower case, a number and a symbol (12+ chars)" : ""}
      </p>
    </div>
  );
}


function UnlockGate() {
  const { unlock } = useVault();
  const [mode, setMode] = useState<"unlock" | "reset">("unlock");
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const msg = await unlock(pw);
    setBusy(false);
    setPw("");
    setErr(msg || null);
  };

  const submitReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    if (pw.length < 8) { setErr("Use at least 8 characters."); return; }
    if (scorePassword(pw) < 3) { setErr("Password is too weak — mix upper & lower case, a number and a symbol."); return; }
    if (!pw2) { setErr("Please confirm your new password."); return; }
    if (pw !== pw2) { setErr("Passwords don't match."); return; }
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password: pw });
    if (error) {
      setBusy(false);
      setErr(error.message || "Couldn't update your password.");
      return;
    }
    const msg = await unlock(pw);
    setBusy(false);
    setPw(""); setPw2("");
    if (msg) { setErr(msg); return; }
    setMode("unlock");
    toast.success("Account password updated — vault unlocked");
  };

  return (
    <div className="flex justify-center pt-6">
      <Card className="w-full max-w-md p-7 rounded-3xl shadow-soft text-center">
        <div className="w-14 h-14 mx-auto rounded-2xl bg-secondary/40 flex items-center justify-center">
          <Lock className="w-6 h-6 text-foreground/70" />
        </div>
        <h2 className="font-serif text-2xl mt-4">Incognito Vault</h2>
        <p className="text-sm text-muted-foreground mt-2">
          {mode === "unlock"
            ? "Private items live here — hidden from every other screen. Enter your account password to unlock. It re-locks automatically after 5 minutes of inactivity."
            : "Set a new password. This becomes your account password and your vault key — use it to sign in and to unlock the vault."}
        </p>

        {mode === "unlock" ? (
          <form onSubmit={submit} className="mt-5 space-y-3 text-left">
            <PasswordField value={pw} placeholder="Account password" autoComplete="current-password"
              onChange={(v) => { setPw(v); setErr(null); }} />
            {err && <p className="text-xs text-destructive">{err}</p>}
            <Button type="submit" disabled={busy || !pw} className="w-full rounded-xl">
              <LockOpen className="w-4 h-4 mr-2" /> {busy ? "Unlocking…" : "Unlock vault"}
            </Button>
            <button type="button" onClick={() => { setMode("reset"); setErr(null); setPw(""); }}
              className="w-full text-xs text-muted-foreground hover:text-foreground underline underline-offset-4">
              Forgot password? Set a new one
            </button>
          </form>
        ) : (
          <form onSubmit={submitReset} className="mt-5 space-y-3 text-left">
            <PasswordField value={pw} placeholder="New password (min 8 characters)" autoComplete="new-password"
              onChange={(v) => { setPw(v); setErr(null); }} />
            <StrengthMeter value={pw} />
            <PasswordField value={pw2} placeholder="Confirm new password" autoComplete="new-password"
              onChange={(v) => { setPw2(v); setErr(null); }} />
            {pw2 && pw !== pw2 && <p className="text-xs text-destructive">Passwords don't match.</p>}
            {pw2 && pw === pw2 && <p className="text-xs text-muted-foreground flex items-center gap-1"><Check className="w-3 h-3" /> Passwords match</p>}
            {err && <p className="text-xs text-destructive">{err}</p>}
            <Button type="submit" disabled={busy || !pw || !pw2 || pw !== pw2 || scorePassword(pw) < 3} className="w-full rounded-xl">
              <KeyRound className="w-4 h-4 mr-2" /> {busy ? "Updating…" : "Update password & unlock"}
            </Button>
            <button type="button" onClick={() => { setMode("unlock"); setErr(null); setPw(""); setPw2(""); }}
              className="w-full text-xs text-muted-foreground hover:text-foreground underline underline-offset-4">
              Back to unlock
            </button>
          </form>
        )}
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
        </DialogContent>
      </Dialog>
    </div>
  );
}
