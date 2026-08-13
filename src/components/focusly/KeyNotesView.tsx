import { useEffect, useState } from "react";
import { useStore } from "@/lib/store";
import { KeyNote } from "@/lib/types";
import { uid } from "@/lib/storage";
import { cn } from "@/lib/utils";
import { MoveToVaultButton, setVaultDrag, vaultDragProps } from "@/lib/vaultMove";
import { Trash2 } from "lucide-react";
import { EmptyState } from "./EmptyState";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { playDing, playTick, playSwipe, unlockAudio } from "@/lib/sounds";

const swatchBg = ["bg-swatch-1", "bg-swatch-2", "bg-swatch-3", "bg-swatch-4", "bg-swatch-5", "bg-swatch-6"];
const rotations = ["-rotate-1", "rotate-1", "-rotate-2", "rotate-2", "rotate-0", "-rotate-1"];

export function KeyNotesView({ newTick }: { newTick: number }) {
  const { keyNotes, setKeyNotes } = useStore();
  const [open, setOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [dTitle, setDTitle] = useState("");
  const [dText, setDText] = useState("");
  const [dColor, setDColor] = useState<KeyNote["color"]>(1);

  const openNew = () => { setEditId(null); setDTitle(""); setDText(""); setDColor(((keyNotes.length % 6) + 1) as KeyNote["color"]); setOpen(true); };
  useEffect(() => { if (newTick > 0) openNew(); }, [newTick]);

  const save = () => {
    const title = dTitle.trim();
    const text = dText.trim();
    if (!title && !text) return;
    unlockAudio();
    if (editId) {
      setKeyNotes(keyNotes.map(k => k.id === editId ? { ...k, title, text, color: dColor } : k));
      playTick();
    } else {
      setKeyNotes([{ id: uid(), title, text, color: dColor, createdAt: Date.now() }, ...keyNotes]);
      playDing();
    }
    setOpen(false);
  };

  const remove = (id: string) => { unlockAudio(); playSwipe(); setKeyNotes(keyNotes.filter(k => k.id !== id)); };
  const edit = (k: KeyNote) => { setEditId(k.id); setDTitle(k.title); setDText(k.text); setDColor(k.color); setOpen(true); };

  return (
    <div className="animate-fade-in">
      {keyNotes.length === 0 ? <EmptyState variant="keynotes" /> : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 p-2">
          {keyNotes.map((k, i) => (
            <div
              key={k.id}
              onClick={() => edit(k)}
              {...vaultDragProps({ kind: "note", title: k.title || "Pinned note", body: k.text }, () => remove(k.id))}
              className={cn(
                "group rounded-2xl p-6 cursor-pointer transition-soft hover:scale-[1.02] hover:shadow-lg shadow-md min-h-[180px] flex flex-col",
                swatchBg[k.color - 1],
                rotations[i % rotations.length]
              )}
            >
              {k.title && <h3 className="font-serif text-2xl mb-2 text-foreground">{k.title}</h3>}
              {k.text && <p className="text-foreground/85 flex-1">{k.text}</p>}
              <div className="flex justify-between items-end mt-3">
                <span className="text-[10px] text-foreground/50">{new Date(k.createdAt).toLocaleDateString()}</span>
                <div className="flex items-center gap-2">
                  <MoveToVaultButton draft={{ kind: "note", title: k.title || "Pinned note", body: k.text }} remove={() => remove(k.id)} className="text-foreground/40" size={4} />
                  <button onClick={e => { e.stopPropagation(); remove(k.id); }} className="opacity-0 group-hover:opacity-100 text-foreground/40 hover:text-destructive transition-soft" aria-label="Delete pinned note">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="rounded-2xl">
          <DialogHeader><DialogTitle className="font-serif">{editId ? "Edit pinned note" : "New pinned note"}</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <Input placeholder="Title" value={dTitle} onChange={e => setDTitle(e.target.value)} className="rounded-xl text-lg font-serif" autoFocus />
            <Textarea placeholder="Short reminder…" value={dText} onChange={e => setDText(e.target.value)} className="rounded-xl" />
            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground">Color:</span>
              {[1, 2, 3, 4, 5, 6].map(c => (
                <button key={c} onClick={() => setDColor(c as KeyNote["color"])} className={cn("w-7 h-7 rounded-full transition-soft", swatchBg[c - 1], dColor === c && "ring-2 ring-foreground ring-offset-2 ring-offset-background")} />
              ))}
            </div>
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
