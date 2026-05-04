import { createContext, useContext, ReactNode } from "react";
import { useLocalStorage, uid } from "./storage";
import { Task, Note, Project, WishItem, KeyNote } from "./types";

interface Store {
  tasks: Task[]; setTasks: (t: Task[]) => void;
  notes: Note[]; setNotes: (n: Note[]) => void;
  projects: Project[]; setProjects: (p: Project[]) => void;
  wishes: WishItem[]; setWishes: (w: WishItem[]) => void;
  keyNotes: KeyNote[]; setKeyNotes: (k: KeyNote[]) => void;
}

const Ctx = createContext<Store | null>(null);

const seedTasks: Task[] = [
  { id: uid(), title: "Welcome to Focusly ✨", note: "Drag me between columns", priority: "medium", status: "todo", createdAt: Date.now() },
  { id: uid(), title: "Plan the week", priority: "high", status: "in-progress", createdAt: Date.now() },
  { id: uid(), title: "Read for 20 minutes", priority: "low", status: "done", createdAt: Date.now() },
];
const seedNotes: Note[] = [
  { id: uid(), title: "Morning ritual", body: "Water → stretch → journal → coffee.", color: 2, pinned: true, createdAt: Date.now() },
  { id: uid(), title: "Book ideas", body: "Atomic Habits, Deep Work, The Creative Act.", color: 4, pinned: false, createdAt: Date.now() },
];
const seedProjects: Project[] = [
  { id: uid(), title: "Launch portfolio", description: "Personal site v2 with case studies.", status: "active", createdAt: Date.now() },
];
const seedWishes: WishItem[] = [
  { id: uid(), name: "Linen throw blanket", category: "Home", priority: true, acquired: false, createdAt: Date.now() },
  { id: uid(), name: "The Creative Act", category: "Books", link: "https://", priority: false, acquired: false, createdAt: Date.now() },
];
const seedKey: KeyNote[] = [
  { id: uid(), title: "Remember", text: "Slow is smooth, smooth is fast.", color: 1, createdAt: Date.now() },
  { id: uid(), title: "This week", text: "Ship one small thing every day.", color: 3, createdAt: Date.now() },
];

export function StoreProvider({ children }: { children: ReactNode }) {
  const [tasks, setTasks] = useLocalStorage<Task[]>("focusly.tasks", seedTasks);
  const [notes, setNotes] = useLocalStorage<Note[]>("focusly.notes", seedNotes);
  const [projects, setProjects] = useLocalStorage<Project[]>("focusly.projects", seedProjects);
  const [wishes, setWishes] = useLocalStorage<WishItem[]>("focusly.wishes", seedWishes);
  const [keyNotes, setKeyNotes] = useLocalStorage<KeyNote[]>("focusly.keynotes", seedKey);
  return (
    <Ctx.Provider value={{ tasks, setTasks, notes, setNotes, projects, setProjects, wishes, setWishes, keyNotes, setKeyNotes }}>
      {children}
    </Ctx.Provider>
  );
}

export function useStore() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useStore outside provider");
  return ctx;
}
