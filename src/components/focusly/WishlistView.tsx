import { useEffect, useMemo, useState } from "react";
import { useStore } from "@/lib/store";
import { WishItem } from "@/lib/types";
import { uid } from "@/lib/storage";
import { cn } from "@/lib/utils";
import { MoveToVaultButton, setVaultDrag, vaultDragProps } from "@/lib/vaultMove";
import { Star, ExternalLink, Trash2, Check, Target as TargetIcon, CalendarDays } from "lucide-react";
import { EmptyState } from "./EmptyState";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { playDing, playTick, playSwipe, unlockAudio } from "@/lib/sounds";

export function WishlistView({ newTick }: { newTick: number }) {
  const { wishes, setWishes } = useStore();
  const [open, setOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [dName, setDName] = useState("");
  const [dCategory, setDCategory] = useState("");
  const [dTarget, setDTarget] = useState("");
  const [dDeadline, setDDeadline] = useState("");
  const [dWhy, setDWhy] = useState("");
  const [dLink, setDLink] = useState("");
  const [dStar, setDStar] = useState(false);

  const reset = () => { setEditId(null); setDName(""); setDCategory(""); setDTarget(""); setDDeadline(""); setDWhy(""); setDLink(""); setDStar(false); };
  const openNew = () => { reset(); setOpen(true); };
  useEffect(() => { if (newTick > 0) openNew(); }, [newTick]);

  const save = () => {
    const name = dName.trim();
    if (!name) return;
    unlockAudio();
    const link = dLink.trim();
    const validLink = link && (link.startsWith("http://") || link.startsWith("https://")) ? link : (link ? `https://${link}` : undefined);
    const category = dCategory.trim() || "Personal";
    const patch = {
      name, category, link: validLink, priority: dStar,
      target: dTarget.trim() || undefined,
      deadline: dDeadline || undefined,
      why: dWhy.trim() || undefined,
    };
    if (editId) {
      setWishes(wishes.map(w => w.id === editId ? { ...w, ...patch } : w));
      playTick();
    } else {
      setWishes([{ id: uid(), ...patch, acquired: false, createdAt: Date.now() }, ...wishes]);
      playDing();
    }
    setOpen(false);
  };

  const remove = (id: string) => { unlockAudio(); playSwipe(); setWishes(wishes.filter(w => w.id !== id)); };
  const toggleDone = (id: string) => {
    const w = wishes.find(x => x.id === id);
    if (w && !w.acquired) { unlockAudio(); playDing(); }
    setWishes(wishes.map(w => w.id === id ? { ...w, acquired: !w.acquired } : w));
  };
  const toggleStar = (id: string) => setWishes(wishes.map(w => w.id === id ? { ...w, priority: !w.priority } : w));
  const edit = (w: WishItem) => {
    setEditId(w.id); setDName(w.name); setDCategory(w.category);
    setDTarget(w.target ?? ""); setDDeadline(w.deadline ?? ""); setDWhy(w.why ?? "");
    setDLink(w.link || ""); setDStar(w.priority); setOpen(true);
  };

  const grouped = useMemo(() => {
    const g: Record<string, WishItem[]> = {};
    wishes.forEach(w => { (g[w.category] ||= []).push(w); });
    return g;
  }, [wishes]);

  const fmtDeadline = (d?: string) => {
    if (!d) return null;
    try {
      const date = new Date(d + "T00:00:00");
      const today = new Date(); today.setHours(0, 0, 0, 0);
      const days = Math.round((date.getTime() - today.getTime()) / 86400000);
      const label = date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
      if (days < 0) return `${label} · overdue`;
      if (days === 0) return `${label} · today`;
      if (days <= 30) return `${label} · ${days}d left`;
      return label;
    } catch { return d; }
  };

  return (
    <div className="animate-fade-in">
      {wishes.length === 0 ? <EmptyState variant="wishlist" /> : (
        <div className="space-y-6">
          {Object.entries(grouped).map(([cat, items]) => (
            <div key={cat}>
              <h3 className="font-serif text-lg mb-2 text-muted-foreground">{cat}</h3>
              <div className="grid gap-3 sm:grid-cols-2">
                {items.map((w) => {
                  const dl = fmtDeadline(w.deadline);
                  const overdue = dl?.includes("overdue");
                  return (
                    <div
                      key={w.id}
                      {...vaultDragProps({ kind: "goal", title: w.name, body: [w.target, w.why].filter(Boolean).join(" — ") || undefined, done: w.acquired }, () => remove(w.id))}
                      className={cn(
                        "group relative bg-card rounded-2xl border border-border p-4 transition-soft hover:shadow-soft",
                        w.acquired && "opacity-60"
                      )}
                    >
                      <div className="flex items-start gap-3">
                        <button
                          onClick={() => toggleDone(w.id)}
                          className={cn(
                            "mt-0.5 w-5 h-5 rounded-full border-2 flex items-center justify-center transition-soft shrink-0",
                            w.acquired ? "bg-primary border-primary text-primary-foreground" : "border-muted-foreground/40 hover:border-primary"
                          )}
                          aria-label={w.acquired ? "Mark not done" : "Mark done"}
                        >
                          {w.acquired && <Check className="w-3 h-3" />}
                        </button>
                        <div className="flex-1 min-w-0">
                          <button onClick={() => edit(w)} className="text-left w-full">
                            <div className={cn("font-medium text-sm leading-snug", w.acquired && "line-through")}>{w.name}</div>
                            {w.target && (
                              <div className="flex items-center gap-1.5 mt-1.5 text-xs text-muted-foreground">
                                <TargetIcon className="w-3 h-3" /> {w.target}
                              </div>
                            )}
                            {w.why && (
                              <div className="text-xs text-muted-foreground/80 mt-1 line-clamp-2 italic">"{w.why}"</div>
                            )}
                          </button>
                          {(dl || w.link) && (
                            <div className="flex items-center gap-3 mt-2 text-xs">
                              {dl && (
                                <span className={cn("inline-flex items-center gap-1", overdue ? "text-destructive" : "text-muted-foreground")}>
                                  <CalendarDays className="w-3 h-3" /> {dl}
                                </span>
                              )}
                              {w.link && (
                                <a href={w.link} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-muted-foreground hover:text-primary">
                                  <ExternalLink className="w-3 h-3" /> link
                                </a>
                              )}
                            </div>
                          )}
                        </div>
                        <div className="flex flex-col items-center gap-1">
                          <button
                            onClick={() => toggleStar(w.id)}
                            className={cn("transition-soft", w.priority ? "text-secondary" : "text-muted-foreground/40 hover:text-secondary")}
                            aria-label="Toggle priority"
                          >
                            <Star className={cn("w-4 h-4", w.priority && "fill-current")} />
                          </button>
                          <MoveToVaultButton
                            draft={{ kind: "goal", title: w.name, body: [w.target, w.why].filter(Boolean).join(" — ") || undefined, done: w.acquired }}
                            remove={() => remove(w.id)}
                          />
                          <button
                            onClick={() => remove(w.id)}
                            className="opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-destructive transition-soft"
                            aria-label="Delete"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) reset(); }}>
        <DialogContent className="rounded-2xl">
          <DialogHeader><DialogTitle className="font-serif">{editId ? "Edit goal" : "New goal"}</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <Input placeholder="Goal name (e.g. Run a marathon)" value={dName} onChange={e => setDName(e.target.value)} className="rounded-xl" autoFocus />
            <div className="grid grid-cols-2 gap-2">
              <Input placeholder="Category (e.g. Health)" value={dCategory} onChange={e => setDCategory(e.target.value)} className="rounded-xl" />
              <Input type="date" value={dDeadline} onChange={e => setDDeadline(e.target.value)} className="rounded-xl" />
            </div>
            <Input placeholder="Target (e.g. 42km, 12 books)" value={dTarget} onChange={e => setDTarget(e.target.value)} className="rounded-xl" />
            <Textarea placeholder="Why does this matter? (your destination)" value={dWhy} onChange={e => setDWhy(e.target.value)} className="rounded-xl resize-none" rows={2} />
            <Input placeholder="Reference link (optional)" value={dLink} onChange={e => setDLink(e.target.value)} className="rounded-xl" />
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <input type="checkbox" checked={dStar} onChange={e => setDStar(e.target.checked)} className="accent-secondary" />
              <Star className={cn("w-4 h-4", dStar && "fill-current text-secondary")} /> Mark as priority
            </label>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)} className="rounded-xl">Cancel</Button>
            <Button onClick={save} className="rounded-xl">Save goal</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
