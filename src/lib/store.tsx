import { createContext, useContext, ReactNode, useEffect, useRef, useState } from "react";
import { uid } from "./storage";
import { Task, Note, Project, WishItem, KeyNote } from "./types";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "./auth";

interface Store {
  tasks: Task[]; setTasks: (t: Task[]) => void;
  notes: Note[]; setNotes: (n: Note[]) => void;
  projects: Project[]; setProjects: (p: Project[]) => void;
  wishes: WishItem[]; setWishes: (w: WishItem[]) => void;
  keyNotes: KeyNote[]; setKeyNotes: (k: KeyNote[]) => void;
  loading: boolean;
}

const Ctx = createContext<Store | null>(null);

const seedTasks = (): Task[] => [
  { id: uid(), title: "Welcome to Focusly ✨", note: "Drag me between columns", priority: "medium", status: "todo", createdAt: Date.now() },
  { id: uid(), title: "Plan the week", priority: "high", status: "in-progress", createdAt: Date.now() },
  { id: uid(), title: "Read for 20 minutes", priority: "low", status: "done", createdAt: Date.now() },
];
const seedNotes = (): Note[] => [
  { id: uid(), title: "Morning ritual", body: "Water → stretch → journal → coffee.", color: 2, pinned: true, createdAt: Date.now() },
  { id: uid(), title: "Book ideas", body: "Atomic Habits, Deep Work, The Creative Act.", color: 4, pinned: false, createdAt: Date.now() },
];
const seedProjects = (): Project[] => [
  { id: uid(), title: "Launch portfolio", description: "Personal site v2 with case studies.", status: "active", createdAt: Date.now() },
];
const seedWishes = (): WishItem[] => [
  { id: uid(), name: "Linen throw blanket", category: "Home", priority: true, acquired: false, createdAt: Date.now() },
  { id: uid(), name: "The Creative Act", category: "Books", link: "https://", priority: false, acquired: false, createdAt: Date.now() },
];
const seedKey = (): KeyNote[] => [
  { id: uid(), title: "Remember", text: "Slow is smooth, smooth is fast.", color: 1, createdAt: Date.now() },
  { id: uid(), title: "This week", text: "Ship one small thing every day.", color: 3, createdAt: Date.now() },
];

const LEGACY_KEYS = {
  tasks: "focusly.tasks",
  notes: "focusly.notes",
  projects: "focusly.projects",
  wishes: "focusly.wishes",
  keyNotes: "focusly.keynotes",
};

function readLegacy<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch { return null; }
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [notes, setNotes] = useState<Note[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [wishes, setWishes] = useState<WishItem[]>([]);
  const [keyNotes, setKeyNotes] = useState<KeyNote[]>([]);
  const [loading, setLoading] = useState(true);
  const hydrated = useRef(false);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Load from cloud on user change
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    hydrated.current = false;
    setLoading(true);
    (async () => {
      const { data, error } = await supabase
        .from("user_data")
        .select("tasks, notes, projects, wishes, key_notes")
        .eq("user_id", user.id)
        .maybeSingle();
      if (cancelled) return;

      if (error) {
        console.error("Load failed", error);
      }

      let t: Task[] = (data?.tasks as unknown as Task[]) ?? [];
      let n: Note[] = (data?.notes as unknown as Note[]) ?? [];
      let p: Project[] = (data?.projects as unknown as Project[]) ?? [];
      let w: WishItem[] = (data?.wishes as unknown as WishItem[]) ?? [];
      let k: KeyNote[] = (data?.key_notes as unknown as KeyNote[]) ?? [];

      const empty = !t.length && !n.length && !p.length && !w.length && !k.length;
      if (empty) {
        // Try migrating legacy localStorage data first; otherwise seed.
        const lt = readLegacy<Task[]>(LEGACY_KEYS.tasks);
        const ln = readLegacy<Note[]>(LEGACY_KEYS.notes);
        const lp = readLegacy<Project[]>(LEGACY_KEYS.projects);
        const lw = readLegacy<WishItem[]>(LEGACY_KEYS.wishes);
        const lk = readLegacy<KeyNote[]>(LEGACY_KEYS.keyNotes);
        const hasLegacy = !!(lt?.length || ln?.length || lp?.length || lw?.length || lk?.length);
        if (hasLegacy) {
          t = lt ?? []; n = ln ?? []; p = lp ?? []; w = lw ?? []; k = lk ?? [];
        } else {
          t = seedTasks(); n = seedNotes(); p = seedProjects(); w = seedWishes(); k = seedKey();
        }
      }

      setTasks(t); setNotes(n); setProjects(p); setWishes(w); setKeyNotes(k);
      setLoading(false);
      // mark hydrated next tick so save effect doesn't fire on initial set
      setTimeout(() => { hydrated.current = true; }, 0);
    })();
    return () => { cancelled = true; };
  }, [user]);

  // Debounced save to cloud
  useEffect(() => {
    if (!user || !hydrated.current) return;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(async () => {
      const { error } = await supabase
        .from("user_data")
        .upsert({
          user_id: user.id,
          tasks: tasks as any,
          notes: notes as any,
          projects: projects as any,
          wishes: wishes as any,
          key_notes: keyNotes as any,
          updated_at: new Date().toISOString(),
        }, { onConflict: "user_id" });
      if (error) console.error("Save failed", error);
    }, 500);
    return () => { if (saveTimer.current) clearTimeout(saveTimer.current); };
  }, [tasks, notes, projects, wishes, keyNotes, user]);

  return (
    <Ctx.Provider value={{ tasks, setTasks, notes, setNotes, projects, setProjects, wishes, setWishes, keyNotes, setKeyNotes, loading }}>
      {children}
    </Ctx.Provider>
  );
}

export function useStore() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useStore outside provider");
  return ctx;
}
