import { useEffect, useMemo, useState } from "react";
import { useStore } from "@/lib/store";
import { WishItem } from "@/lib/types";
import { uid } from "@/lib/storage";
import { cn } from "@/lib/utils";
import { Star, ExternalLink, Trash2, Check } from "lucide-react";
import { EmptyState } from "./EmptyState";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

export function WishlistView({ newTick }: { newTick: number }) {
  const { wishes, setWishes } = useStore();
  const [open, setOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [dName, setDName] = useState("");
  const [dCategory, setDCategory] = useState("");
  const [dLink, setDLink] = useState("");
  const [dStar, setDStar] = useState(false);

  const openNew = () => { setEditId(null); setDName(""); setDCategory(""); setDLink(""); setDStar(false); setOpen(true); };
  useEffect(() => { if (newTick > 0) openNew(); }, [newTick]);

  const save = () => {
    const name = dName.trim();
    if (!name) return;
    const link = dLink.trim();
    const validLink = link && (link.startsWith("http://") || link.startsWith("https://")) ? link : (link ? `https://${link}` : undefined);
    const category = dCategory.trim() || "General";
    if (editId) {
      setWishes(wishes.map(w => w.id === editId ? { ...w, name, category, link: validLink, priority: dStar } : w));
    } else {
      setWishes([{ id: uid(), name, category, link: validLink, priority: dStar, acquired: false, createdAt: Date.now() }, ...wishes]);
    }
    setOpen(false);
  };

  const remove = (id: string) => setWishes(wishes.filter(w => w.id !== id));
  const toggleAcquired = (id: string) => setWishes(wishes.map(w => w.id === id ? { ...w, acquired: !w.acquired } : w));
  const toggleStar = (id: string) => setWishes(wishes.map(w => w.id === id ? { ...w, priority: !w.priority } : w));
  const edit = (w: WishItem) => { setEditId(w.id); setDName(w.name); setDCategory(w.category); setDLink(w.link || ""); setDStar(w.priority); setOpen(true); };

  const grouped = useMemo(() => {
    const g: Record<string, WishItem[]> = {};
    wishes.forEach(w => { (g[w.category] ||= []).push(w); });
    return g;
  }, [wishes]);

  return (
    <div className="animate-fade-in">
      {wishes.length === 0 ? <EmptyState message="Your wishlist is empty." /> : (
        <div className="space-y-6">
          {Object.entries(grouped).map(([cat, items]) => (
            <div key={cat}>
              <h3 className="font-serif text-lg mb-2 text-muted-foreground">{cat}</h3>
              <div className="bg-card rounded-2xl border border-border overflow-hidden">
                {items.map((w, i) => (
                  <div key={w.id} className={cn("group flex items-center gap-3 p-4 transition-soft", i > 0 && "border-t border-border", w.acquired && "opacity-50")}>
                    <button onClick={() => toggleAcquired(w.id)} className={cn("w-5 h-5 rounded-full border-2 flex items-center justify-center transition-soft", w.acquired ? "bg-primary border-primary text-primary-foreground" : "border-muted-foreground/40 hover:border-primary")}>
                      {w.acquired && <Check className="w-3 h-3" />}
                    </button>
                    <button onClick={() => toggleStar(w.id)} className={cn("transition-soft", w.priority ? "text-secondary" : "text-muted-foreground/40 hover:text-secondary")}>
                      <Star className={cn("w-4 h-4", w.priority && "fill-current")} />
                    </button>
                    <span onClick={() => edit(w)} className={cn("flex-1 text-sm cursor-pointer", w.acquired && "line-through")}>{w.name}</span>
                    {w.link && (
                      <a href={w.link} target="_blank" rel="noreferrer" className="text-muted-foreground hover:text-primary transition-soft">
                        <ExternalLink className="w-4 h-4" />
                      </a>
                    )}
                    <button onClick={() => remove(w.id)} className="opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-destructive transition-soft">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="rounded-2xl">
          <DialogHeader><DialogTitle className="font-serif">{editId ? "Edit item" : "New wish"}</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <Input placeholder="Item name" value={dName} onChange={e => setDName(e.target.value)} className="rounded-xl" autoFocus />
            <Input placeholder="Category (e.g. Books)" value={dCategory} onChange={e => setDCategory(e.target.value)} className="rounded-xl" />
            <Input placeholder="Link (optional)" value={dLink} onChange={e => setDLink(e.target.value)} className="rounded-xl" />
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <input type="checkbox" checked={dStar} onChange={e => setDStar(e.target.checked)} className="accent-secondary" />
              <Star className={cn("w-4 h-4", dStar && "fill-current text-secondary")} /> Mark as priority
            </label>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)} className="rounded-xl">Cancel</Button>
            <Button onClick={save} className="rounded-xl">Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
