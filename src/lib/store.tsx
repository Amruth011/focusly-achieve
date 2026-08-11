import { createContext, useContext, ReactNode, useEffect, useRef, useState } from "react";
import { uid } from "./storage";
import { Task, Note, Project, WishItem, KeyNote, DailyLog, Tracker, ScheduleStore, MasterplanState, BudgetState, VaultItem } from "./types";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "./auth";

interface Store {
  tasks: Task[]; setTasks: (t: Task[]) => void;
  notes: Note[]; setNotes: (n: Note[]) => void;
  projects: Project[]; setProjects: (p: Project[]) => void;
  wishes: WishItem[]; setWishes: (w: WishItem[]) => void;
  keyNotes: KeyNote[]; setKeyNotes: (k: KeyNote[]) => void;
  dailyLogs: DailyLog[]; setDailyLogs: (d: DailyLog[]) => void;
  trackers: Tracker[]; setTrackers: (t: Tracker[]) => void;
  schedule: ScheduleStore; setSchedule: (s: ScheduleStore | ((p: ScheduleStore) => ScheduleStore)) => void;
  masterplan: MasterplanState; setMasterplan: (m: MasterplanState | ((p: MasterplanState) => MasterplanState)) => void;
  budget: BudgetState; setBudget: (b: BudgetState | ((p: BudgetState) => BudgetState)) => void;
  vault: VaultItem[]; setVault: (v: VaultItem[] | ((p: VaultItem[]) => VaultItem[])) => void;
  loading: boolean;
}



const Ctx = createContext<Store | null>(null);

const seedTasks = (): Task[] => [
  { id: uid(), title: "Welcome to Focusly Achieve ✨", note: "Drag me between columns", priority: "medium", status: "todo", createdAt: Date.now() },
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

const DEFAULT_MASTERPLAN: MasterplanState = {
  tasks: [],
  settings: {
    goalDays: 30,
    startDate: new Date().toISOString().slice(0, 10),
    dailyTargetHours: 12,
    pomodoro: false,
    focusMin: 25,
    breakMin: 5,
  },
  history: {},
  notes: {},
  plan: {},
};

function readLocalMasterplan(): MasterplanState {
  try {
    const raw = localStorage.getItem("focusly.masterplan");
    if (!raw) return DEFAULT_MASTERPLAN;
    const parsed = JSON.parse(raw) as Partial<MasterplanState>;
    return {
      tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [],
      settings: { ...DEFAULT_MASTERPLAN.settings, ...(parsed.settings ?? {}) },
      history: parsed.history ?? {},
      notes: parsed.notes ?? {},
      plan: parsed.plan ?? {},
    };
  } catch {
    return DEFAULT_MASTERPLAN;
  }
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [notes, setNotes] = useState<Note[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [wishes, setWishes] = useState<WishItem[]>([]);
  const [keyNotes, setKeyNotes] = useState<KeyNote[]>([]);
  const [dailyLogs, setDailyLogs] = useState<DailyLog[]>([]);
  const [trackers, setTrackers] = useState<Tracker[]>([]);
  const [schedule, setSchedule] = useState<ScheduleStore>({ days: {}, recurring: [], templates: [] });
  const [masterplan, setMasterplan] = useState<MasterplanState>(() => readLocalMasterplan());
  const [budget, setBudget] = useState<BudgetState>({ entries: [], categories: ["Food", "Transport", "Bills", "Shopping", "Entertainment", "Health", "Other"], categoryEmojis: { Food: "🍔", Transport: "🚗", Bills: "🧾", Shopping: "🛍️", Entertainment: "🎬", Health: "💊", Other: "📦" }, monthlyBudget: 0, savingsGoal: 0, currency: "₹" });


  const [vault, setVault] = useState<VaultItem[]>([]);

  const [loading, setLoading] = useState(true);
  const hydrated = useRef(false);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    try {
      Object.values(LEGACY_KEYS).forEach((k) => localStorage.removeItem(k));
    } catch {}
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem("focusly.masterplan", JSON.stringify(masterplan));
    } catch {}
  }, [masterplan]);

  useEffect(() => {
    hydrated.current = false;
    setTasks([]); setNotes([]); setProjects([]); setWishes([]); setKeyNotes([]); setDailyLogs([]); setTrackers([]); setSchedule({ days: {}, recurring: [], templates: [] }); setVault([]); setBudget({ entries: [], categories: ["Food", "Transport", "Bills", "Shopping", "Entertainment", "Health", "Other"], categoryEmojis: { Food: "🍔", Transport: "🚗", Bills: "🧾", Shopping: "🛍️", Entertainment: "🎬", Health: "💊", Other: "📦" }, monthlyBudget: 0, savingsGoal: 0, currency: "₹" });

    if (!user) {
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    (async () => {
      const { data, error } = await supabase
        .from("user_data")
        .select("tasks, notes, projects, wishes, key_notes, daily_logs, trackers, schedule, budget, vault")
        .eq("user_id", user.id)
        .maybeSingle();
      if (cancelled) return;

      if (error) console.error("Load failed", error);

      const t: Task[] = (data?.tasks as unknown as Task[]) ?? [];
      const n: Note[] = (data?.notes as unknown as Note[]) ?? [];
      const p: Project[] = (data?.projects as unknown as Project[]) ?? [];
      const w: WishItem[] = (data?.wishes as unknown as WishItem[]) ?? [];
      const k: KeyNote[] = (data?.key_notes as unknown as KeyNote[]) ?? [];
      const dl: DailyLog[] = ((data as any)?.daily_logs as unknown as DailyLog[]) ?? [];
      const tr: Tracker[] = ((data as any)?.trackers as unknown as Tracker[]) ?? [];
      const sc: ScheduleStore = ((data as any)?.schedule as unknown as ScheduleStore) ?? { days: {}, recurring: [], templates: [] };
      const bg: BudgetState = ((data as any)?.budget as unknown as BudgetState) ?? { entries: [], categories: ["Food", "Transport", "Bills", "Shopping", "Entertainment", "Health", "Other"], monthlyBudget: 0, savingsGoal: 0, currency: "₹" };

      setTasks(t); setNotes(n); setProjects(p); setWishes(w); setKeyNotes(k); setDailyLogs(dl); setTrackers(tr); setSchedule({ days: sc.days ?? {}, recurring: sc.recurring ?? [], templates: sc.templates ?? [] });
      const defaultEmojis: Record<string, string> = { Food: "🍔", Transport: "🚗", Bills: "🧾", Shopping: "🛍️", Entertainment: "🎬", Health: "💊", Other: "📦" };
      setBudget({ entries: bg.entries ?? [], categories: bg.categories?.length ? bg.categories : ["Food", "Transport", "Bills", "Shopping", "Entertainment", "Health", "Other"], categoryEmojis: { ...defaultEmojis, ...(bg.categoryEmojis ?? {}) }, monthlyBudget: bg.monthlyBudget ?? 0, savingsGoal: bg.savingsGoal ?? 0, currency: bg.currency ?? "₹" });
      setVault((((data as any)?.vault as unknown as VaultItem[]) ?? []));
      setLoading(false);
      setTimeout(() => { hydrated.current = true; }, 0);

    })();
    return () => { cancelled = true; };
  }, [user?.id]);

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
          daily_logs: dailyLogs as any,
          trackers: trackers as any,
          schedule: schedule as any,
          budget: budget as any,
          vault: vault as any,
          updated_at: new Date().toISOString(),
        }, { onConflict: "user_id" });
      if (error) console.error("Save failed", error);
    }, 500);
    return () => { if (saveTimer.current) clearTimeout(saveTimer.current); };
  }, [tasks, notes, projects, wishes, keyNotes, dailyLogs, trackers, schedule, budget, vault, user]);

  return (
    <Ctx.Provider value={{ tasks, setTasks, notes, setNotes, projects, setProjects, wishes, setWishes, keyNotes, setKeyNotes, dailyLogs, setDailyLogs, trackers, setTrackers, schedule, setSchedule, masterplan, setMasterplan, budget, setBudget, vault, setVault, loading }}>
      {children}
    </Ctx.Provider>

  );
}


export function useStore() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useStore outside provider");
  return ctx;
}
