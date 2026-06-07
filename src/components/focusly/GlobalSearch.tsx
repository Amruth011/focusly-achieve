import { useEffect, useMemo, useState } from "react";
import { useStore } from "@/lib/store";
import { SectionId } from "@/lib/sections";
import { CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { CheckSquare, StickyNote, FolderKanban, Heart, Pin } from "lucide-react";

interface Props {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onJump: (s: SectionId) => void;
}

export function GlobalSearch({ open, onOpenChange, onJump }: Props) {
  const { tasks, notes, projects, wishes, keyNotes } = useStore();
  const [q, setQ] = useState("");

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        onOpenChange(!open);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onOpenChange]);

  const matches = useMemo(() => {
    const m = q.toLowerCase().trim();
    const filt = <T extends { id: string }>(arr: T[], get: (x: T) => string) =>
      m ? arr.filter(x => get(x).toLowerCase().includes(m)).slice(0, 6) : arr.slice(0, 4);
    return {
      tasks: filt(tasks, t => t.title + " " + (t.note || "")),
      notes: filt(notes, n => n.title + " " + n.body),
      projects: filt(projects, p => p.title + " " + p.description),
      wishes: filt(wishes, w => w.name + " " + w.category),
      keyNotes: filt(keyNotes, k => k.title + " " + k.text),
    };
  }, [q, tasks, notes, projects, wishes, keyNotes]);

  const go = (s: SectionId) => { onOpenChange(false); onJump(s); };

  return (
    <CommandDialog open={open} onOpenChange={onOpenChange}>
      <CommandInput placeholder="Search across Focusly Achieve…" value={q} onValueChange={setQ} />
      <CommandList>
        <CommandEmpty>No results.</CommandEmpty>
        {matches.tasks.length > 0 && (
          <CommandGroup heading="Tasks">
            {matches.tasks.map(t => (
              <CommandItem key={t.id} onSelect={() => go("tasks")}><CheckSquare className="w-4 h-4 mr-2" />{t.title}</CommandItem>
            ))}
          </CommandGroup>
        )}
        {matches.notes.length > 0 && (
          <CommandGroup heading="Notes">
            {matches.notes.map(n => (
              <CommandItem key={n.id} onSelect={() => go("notes")}><StickyNote className="w-4 h-4 mr-2" />{n.title || n.body.slice(0, 40)}</CommandItem>
            ))}
          </CommandGroup>
        )}
        {matches.projects.length > 0 && (
          <CommandGroup heading="Projects">
            {matches.projects.map(p => (
              <CommandItem key={p.id} onSelect={() => go("projects")}><FolderKanban className="w-4 h-4 mr-2" />{p.title}</CommandItem>
            ))}
          </CommandGroup>
        )}
        {matches.wishes.length > 0 && (
          <CommandGroup heading="Wishlist">
            {matches.wishes.map(w => (
              <CommandItem key={w.id} onSelect={() => go("wishlist")}><Heart className="w-4 h-4 mr-2" />{w.name}</CommandItem>
            ))}
          </CommandGroup>
        )}
        {matches.keyNotes.length > 0 && (
          <CommandGroup heading="Key Notes">
            {matches.keyNotes.map(k => (
              <CommandItem key={k.id} onSelect={() => go("keynotes")}><Pin className="w-4 h-4 mr-2" />{k.title || k.text.slice(0, 40)}</CommandItem>
            ))}
          </CommandGroup>
        )}
      </CommandList>
    </CommandDialog>
  );
}
