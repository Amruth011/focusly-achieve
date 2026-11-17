import { createContext, useContext, ReactNode, useEffect, useRef, useState } from "react";
import { uid } from "./storage";
import { normalizeCurrency } from "./utils";

import { Task, Note, Project, WishItem, KeyNote, DailyLog, Tracker, ScheduleStore, MasterplanState, BudgetState, VaultItem } from "./types";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "./auth";
import { toast } from "@/hooks/use-toast";

interface Store {
  tasks: Task[]; setTasks: (t: Task[] | ((p: Task[]) => Task[])) => void;
  notes: Note[]; setNotes: (n: Note[]) => void;
  projects: Project[]; setProjects: (p: Project[] | ((x: Project[]) => Project[])) => void;
  wishes: WishItem[]; setWishes: (w: WishItem[]) => void;
  keyNotes: KeyNote[]; setKeyNotes: (k: KeyNote[]) => void;
  dailyLogs: DailyLog[]; setDailyLogs: (d: DailyLog[] | ((p: DailyLog[]) => DailyLog[])) => void;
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

// ================= Multi-device sync helpers =================
// Every synced column of user_data. Saves are per-column so a budget edit on
// the phone can never clobber newer tasks edited on the laptop.
const SYNC_COLUMNS = [
  "tasks", "notes", "projects", "wishes", "key_notes",
  "daily_logs", "trackers", "schedule", "budget", "vault",
] as const;
type SyncColumn = (typeof SYNC_COLUMNS)[number];

const jsonEqual = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

type AnyItem = { id?: string; createdAt?: number };
const itemKey = (it: AnyItem) => it?.id ?? `c:${(it as any)?.createdAt ?? JSON.stringify(it)}`;

/**
 * Merge two versions of the same list column.
 * - Items that exist on only one side are kept (nothing is ever "lost").
 * - Items on both sides: if this device has UNSAVED local edits for the column,
 *   the local version wins (it will be saved next tick); otherwise the remote
 *   (newer on the server) version wins.
 */
function mergeLists<T extends AnyItem>(local: T[], remote: T[], pending: boolean): T[] {
  const localKeys = new Set(local.map(itemKey));
  const remoteKeys = new Set(remote.map(itemKey));
  const seen = new Set<string>();
  const out: T[] = [];
  // Local items first (keeps on-screen order stable): local-only items always
  // kept; shared items kept only when this device has unsaved edits (pending),
  // otherwise the newer remote version replaces them.
  for (const it of local) {
    const k = itemKey(it);
    if (!remoteKeys.has(k) || pending) { out.push(it); seen.add(k); }
  }
  // Then remote-only items, plus the remote version of shared ones when clean.
  for (const it of remote) {
    const k = itemKey(it);
    if (seen.has(k)) continue;
    if (!localKeys.has(k) || !pending) { out.push(it); seen.add(k); }
  }
  return out;
}


function mergeSchedule(local: ScheduleStore, remote: ScheduleStore, pending: boolean): ScheduleStore {
  const days: ScheduleStore["days"] = { ...local.days };
  for (const [date, items] of Object.entries(remote.days ?? {})) {
    days[date] = days[date] ? mergeLists(days[date], items ?? [], pending) : items ?? [];
  }
  return {
    days,
    recurring: mergeLists(local.recurring ?? [], remote.recurring ?? [], pending),
    templates: mergeLists(local.templates ?? [], remote.templates ?? [], pending),
  };
}

function mergeBudget(local: BudgetState, remote: BudgetState, pending: boolean): BudgetState {
  return {
    entries: mergeLists(local.entries ?? [], remote.entries ?? [], pending),
    categories: Array.from(new Set([...(local.categories ?? []), ...(remote.categories ?? [])])),
    categoryEmojis: { ...(local.categoryEmojis ?? {}), ...(remote.categoryEmojis ?? {}) },
    monthlyBudget: pending ? local.monthlyBudget : remote.monthlyBudget ?? local.monthlyBudget,
    savingsGoal: pending ? local.savingsGoal : remote.savingsGoal ?? local.savingsGoal,
    currency: pending ? local.currency : remote.currency ?? local.currency,
  };
}

function mergeColumn<T>(col: SyncColumn, local: T, remote: any, pending: boolean): T {
  switch (col) {
    case "schedule": return mergeSchedule(local as ScheduleStore, remote as ScheduleStore, pending) as unknown as T;
    case "budget": return mergeBudget(local as BudgetState, remote as BudgetState, pending) as unknown as T;
    default: return mergeLists(local as unknown as AnyItem[], remote ?? [], pending) as unknown as T;
  }
}
// =============================================================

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
  const saving = useRef(false);
  const saveQueued = useRef(false);
  const failCount = useRef(0);
  // Last state that we know is on the server. Diffs against this decide what
  // actually gets uploaded, so untouched columns are never overwritten.
  const savedRef = useRef<Record<SyncColumn, any>>({
    tasks: [], notes: [], projects: [], wishes: [], key_notes: [],
    daily_logs: [], trackers: [], schedule: { days: {}, recurring: [], templates: [] },
    budget: {}, vault: [],
  });
  // Live copy of current state for async callbacks (realtime, save timer).
  const stateRef = useRef<Record<SyncColumn, any>>({
    tasks: [], notes: [], projects: [], wishes: [], key_notes: [],
    daily_logs: [], trackers: [], schedule: { days: {}, recurring: [], templates: [] },
    budget: {}, vault: [],
  });

  const currentColumns = (): Record<SyncColumn, any> => ({
    tasks, notes, projects, wishes, key_notes: keyNotes,
    daily_logs: dailyLogs, trackers, schedule, budget, vault,
  });
  stateRef.current = currentColumns();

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
      setBudget({ entries: bg.entries ?? [], categories: bg.categories?.length ? bg.categories : ["Food", "Transport", "Bills", "Shopping", "Entertainment", "Health", "Other"], categoryEmojis: { ...defaultEmojis, ...(bg.categoryEmojis ?? {}) }, monthlyBudget: bg.monthlyBudget ?? 0, savingsGoal: bg.savingsGoal ?? 0, currency: normalizeCurrency(bg.currency) });
      setVault((((data as any)?.vault as unknown as VaultItem[]) ?? []));

      savedRef.current = currentColumns();
      setLoading(false);
      setTimeout(() => { hydrated.current = true; }, 0);

    })();
    return () => { cancelled = true; };
  }, [user?.id]);

  // Upload ONLY the columns that actually changed on this device.
  useEffect(() => {
    if (!user || !hydrated.current) return;
    const cols = currentColumns();
    const changed = SYNC_COLUMNS.filter((c) => !jsonEqual(cols[c], savedRef.current[c]));
    if (!changed.length) return;

    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(async () => {
      const payload: Record<string, any> = {
        user_id: user.id,
        updated_at: new Date().toISOString(),
      };
      changed.forEach((c) => { payload[c] = cols[c]; });
      // Snapshot of what we're about to persist, used only on success.
      const snapshot = Object.fromEntries(changed.map((c) => [c, cols[c]]));

      if (saving.current) { saveQueued.current = true; return; }
      saving.current = true;
      const { error } = await supabase
        .from("user_data")
        .upsert(payload, { onConflict: "user_id" });
      saving.current = false;

      if (error) {
        console.error("Save failed", error);
        failCount.current++;
        if (failCount.current === 1 || failCount.current % 5 === 0) {
          toast({ title: "Couldn't save your changes", description: "Retrying automatically — keep this tab open." });
        }
        setTimeout(() => setVault((v) => [...v]), Math.min(30_000, 2000 * failCount.current));
      } else {
        if (failCount.current > 0) toast({ title: "All changes saved" });
        failCount.current = 0;
        Object.assign(savedRef.current, snapshot);
      }
      if (saveQueued.current) {
        saveQueued.current = false;
        // Re-run by nudging state: trigger effect via savedRef mismatch.
        setVault((v) => [...v]);
      }
    }, 500);
    return () => { if (saveTimer.current) clearTimeout(saveTimer.current); };
  }, [tasks, notes, projects, wishes, keyNotes, dailyLogs, trackers, schedule, budget, vault, user]);

  // Live sync: when another device or tab saves, pull the change in and merge.
  useEffect(() => {
    if (!user) return;

    const applyRemote = (row: Record<string, any>) => {
      if (!row) return;
      const pending = SYNC_COLUMNS.filter((c) => !jsonEqual(stateRef.current[c], savedRef.current[c]));
      const adopted: Partial<Record<SyncColumn, any>> = {};
      const merged: Partial<Record<SyncColumn, any>> = {};

      for (const c of SYNC_COLUMNS) {
        const remoteVal = row[c];
        if (remoteVal === undefined || remoteVal === null) continue;
        if (jsonEqual(remoteVal, savedRef.current[c]) || jsonEqual(remoteVal, stateRef.current[c])) continue;
        if (pending.includes(c)) {
          merged[c] = mergeColumn(c, stateRef.current[c], remoteVal, true);
        } else {
          adopted[c] = remoteVal;
        }
      }
      if (!Object.keys(adopted).length && !Object.keys(merged).length) return;

      const set = (c: SyncColumn, v: any) => {
        switch (c) {
          case "tasks": setTasks(v); break;
          case "notes": setNotes(v); break;
          case "projects": setProjects(v); break;
          case "wishes": setWishes(v); break;
          case "key_notes": setKeyNotes(v); break;
          case "daily_logs": setDailyLogs(v); break;
          case "trackers": setTrackers(v); break;
          case "schedule": setSchedule(v); break;
          case "budget": setBudget(v); break;
          case "vault": setVault(v); break;
        }
      };

      // Adopted columns: mark as already-synced so we don't echo them back.
      for (const c of Object.keys(adopted) as SyncColumn[]) {
        savedRef.current[c] = adopted[c];
        set(c, adopted[c]);
      }
      // Merged columns: keep old savedRef so the save effect uploads the union.
      for (const c of Object.keys(merged) as SyncColumn[]) {
        set(c, merged[c]);
      }
    };

    const channel = supabase
      .channel(`user-data-${user.id}`)
      .on("postgres_changes" as any, {
        event: "*" as any,
        schema: "public",
        table: "user_data",
        filter: `user_id=eq.${user.id}`,
      } as any, (payload: any) => applyRemote(payload.new))
      .subscribe();

    // Safety net: poll every 45s in case a realtime message was missed
    // (e.g. while the tab slept or the socket was reconnecting).
    const poll = setInterval(async () => {
      if (document.visibilityState !== "visible" || !hydrated.current) return;
      const { data } = await supabase
        .from("user_data")
        .select("tasks, notes, projects, wishes, key_notes, daily_logs, trackers, schedule, budget, vault")
        .eq("user_id", user.id)
        .maybeSingle();
      if (data) applyRemote(data as Record<string, any>);
    }, 45_000);

    return () => {
      supabase.removeChannel(channel);
      clearInterval(poll);
    };
  }, [user?.id]);

  // Warn before closing the tab while changes are still unsaved.
  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (!hydrated.current) return;
      const dirty = SYNC_COLUMNS.some((c) => !jsonEqual(stateRef.current[c], savedRef.current[c]));
      if (dirty) { e.preventDefault(); e.returnValue = ""; }
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, []);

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
