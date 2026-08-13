import { useEffect, useState } from "react";
import { useStore } from "@/lib/store";
import { Note } from "@/lib/types";
import { uid } from "@/lib/storage";
import { cn } from "@/lib/utils";
import { MoveToVaultButton, setVaultDrag, vaultDragProps } from "@/lib/vaultMove";
import { Pin, Trash2, Search, Eye, Pencil } from "lucide-react";
import { EmptyState } from "./EmptyState";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { renderMarkdown } from "@/lib/markdown";
import { playDing, playTick, playSwipe, unlockAudio } from "@/lib/sounds";

const swatchBg = ["bg-swatch-1", "bg-swatch-2", "bg-swatch-3", "bg-swatch-4", "bg-swatch-5", "bg-swatch-6"];

export function NotesView({ newTick }: { newTick: number }) {
  const { notes, setNotes } = useStore();
  const [open, setOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [dTitle, setDTitle] = useState("");
  const [dBody, setDBody] = useState("");
  const [dColor, setDColor] = useState<Note["color"]>(1);
  const [preview, setPreview] = useState(false);
  const [q, setQ] = useState("");

  const openNew = () => { setEditId(null); setDTitle(""); setDBody(""); setDColor(1); setPreview(false); setOpen(true); };
  useEffect(() => { if (newTick > 0) openNew(); }, [newTick]);

  const save = () => {
    const title = dTitle.trim();
    const body = dBody.trim();
    if (!title && !body) return;
    unlockAudio();
    if (editId) {
      setNotes(notes.map(n => n.id === editId ? { ...n, title, body, color: dColor } : n));
      playTick();
    } else {
      setNotes([{ id: uid(), title, body, color: dColor, pinned: false, createdAt: Date.now() }, ...notes]);
      playDing();
    }
    setOpen(false);
  };

  const remove = (id: string) => { unlockAudio(); playSwipe(); setNotes(notes.filter(n => n.id !== id)); };
  const togglePin = (id: string) => { unlockAudio(); playTick(); setNotes(notes.map(n => n.id === id ? { ...n, pinned: !n.pinned } : n)); };

  const edit = (n: Note) => { setEditId(n.id); setDTitle(n.title); setDBody(n.body); setDColor(n.color); setPreview(true); setOpen(true); };

  const filtered = notes.filter(n => (n.title + " " + n.body).toLowerCase().includes(q.toLowerCase()));
  const sorted = [...filtered].sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAt - a.createdAt);

  return (
    <div className="animate-fade-in">
      <div className="relative mb-5 max-w-md">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
        <Input value={q} onChange={e => setQ(e.target.value)} placeholder="Search notes…" className="pl-9 rounded-xl" />
      </div>

      {sorted.length === 0 ? <EmptyState variant="notes" /> : (
        <div className="columns-1 sm:columns-2 lg:columns-3 xl:columns-4 gap-4 [column-fill:_balance]">
          {sorted.map(n => (
            <div key={n.id} onClick={() => edit(n)} {...vaultDragProps({ kind: "note", title: n.title || "Untitled", body: n.body }, () => remove(n.id))} className={cn("group break-inside-avoid mb-4 rounded-2xl p-4 cursor-pointer hover:shadow-md transition-soft", swatchBg[n.color - 1])}>
              <div className="flex items-start justify-between gap-2 mb-1">
                <h3 className="font-serif text-lg leading-tight text-foreground">{n.title || "Untitled"}</h3>
                <button onClick={e => { e.stopPropagation(); togglePin(n.id); }} aria-label={n.pinned ? "Unpin note" : "Pin note"} className={cn("p-1 rounded-lg transition-soft", n.pinned ? "text-foreground" : "text-foreground/30 hover:text-foreground")}>
                  <Pin className={cn("w-4 h-4", n.pinned && "fill-current")} />
                </button>
              </div>
              {n.body && (
                <div
                  className="text-sm text-foreground/80 prose-sm max-w-none [&_h1]:font-serif [&_h2]:font-serif [&_h3]:font-serif [&_h4]:font-serif"
                  dangerouslySetInnerHTML={{ __html: renderMarkdown(n.body) }}
                />
              )}
              <div className="flex items-center justify-between mt-3">
                <span className="text-[10px] text-foreground/50">{new Date(n.createdAt).toLocaleDateString()}</span>
                <div className="flex items-center gap-2">
                  <MoveToVaultButton draft={{ kind: "note", title: n.title || "Untitled", body: n.body }} remove={() => remove(n.id)} className="text-foreground/40" />
                  <button onClick={e => { e.stopPropagation(); remove(n.id); }} aria-label="Delete note" className="opacity-0 group-hover:opacity-100 transition-soft text-foreground/40 hover:text-destructive">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="rounded-2xl max-w-2xl">
          <DialogHeader>
            <div className="flex items-center justify-between gap-2">
              <DialogTitle className="font-serif">{editId ? "Note" : "New note"}</DialogTitle>
              <Button type="button" variant="outline" size="sm" onClick={() => setPreview(p => !p)} className="rounded-xl gap-1.5 h-8">
                {preview ? <><Pencil className="w-3.5 h-3.5" />Edit</> : <><Eye className="w-3.5 h-3.5" />Preview</>}
              </Button>
            </div>
          </DialogHeader>
          <div className="space-y-3">
            <Input placeholder="Title" value={dTitle} onChange={e => setDTitle(e.target.value)} className="rounded-xl text-lg font-serif" autoFocus={!preview} />
            {preview ? (
              <div
                className="rounded-xl border border-border bg-muted/30 p-4 min-h-[200px] text-sm prose-sm max-w-none [&_h1]:font-serif [&_h2]:font-serif [&_h3]:font-serif [&_h4]:font-serif"
                dangerouslySetInnerHTML={{ __html: renderMarkdown(dBody || "_Nothing yet._") }}
              />
            ) : (
              <Textarea placeholder="Write something… markdown supported (# heading, **bold**, - bullet, `code`)" value={dBody} onChange={e => setDBody(e.target.value)} className="rounded-xl min-h-[200px] font-mono text-sm" />
            )}
            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground">Color:</span>
              {[1, 2, 3, 4, 5, 6].map(c => (
                <button key={c} onClick={() => setDColor(c as Note["color"])} aria-label={`Note color ${c}`} className={cn("w-7 h-7 rounded-full transition-soft", swatchBg[c - 1], dColor === c && "ring-2 ring-foreground ring-offset-2 ring-offset-background")} />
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
