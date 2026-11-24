import { useEffect, useMemo, useRef, useState } from "react";
import { Wand2, Loader2, Send, Mic, MicOff, X, Sparkles, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { toast } from "@/hooks/use-toast";
import { useStore } from "@/lib/store";
import { supabase } from "@/integrations/supabase/client";
import { uid } from "@/lib/storage";
import {
  ScheduleItem, ScheduleCategory, ScheduleRepeat, Priority,
  DailyLog, DailyLogCategory, BinaryStatus, BudgetEntry, BudgetKind,
  Project, ProjectStatus, Note, WishItem, KeyNote, MasterplanTask, TrackerKind, Subtask,
} from "@/lib/types";
import { SectionId } from "@/lib/sections";
import { playWhoosh, playSwoosh, playSuccess, playTick, unlockAudio } from "@/lib/sounds";
import { composeSpeechTranscript } from "@/lib/speechTranscript";

const CATEGORY_COLOR: Record<ScheduleCategory, 1 | 2 | 3 | 4 | 5 | 6> = {
  work: 1, study: 4, personal: 3, health: 2, other: 5,
};

const pad = (n: number) => String(n).padStart(2, "0");
const dateKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

type AiAction = any;

const SLASH_TO_SECTION: Record<string, SectionId> = {
  "/tasks": "tasks", "/task": "tasks",
  "/notes": "notes", "/note": "notes",
  "/projects": "projects", "/project": "projects",
  "/daily": "daily", "/log": "daily", "/dailylog": "daily", "/daily-log": "daily",
  "/tracker": "tracker", "/trackers": "trackers", "/masterplan": "tracker",
  "/schedule": "schedule", "/dailytracker": "schedule", "/daily-tracker": "schedule",
  "/goals": "wishlist", "/goal": "wishlist", "/wishlist": "wishlist",
  "/keynotes": "keynotes", "/keynote": "keynotes", "/key-notes": "keynotes",
  "/focus": "focus", "/home": "home",
};

const SECTION_LABEL: Record<SectionId, string> = {
  home: "Home", tasks: "Tasks", focus: "Focus", daily: "Daily Log",
  trackers: "Trackers", schedule: "Daily Tracker", tracker: "Tracker", notes: "Notes",
  projects: "Projects", wishlist: "Goals", keynotes: "Pinned", budget: "Budget", vault: "Vault",
  widgets: "Screen Widgets",
};

// Which section to jump to for each action type
const ACTION_TO_SECTION: Record<string, SectionId> = {
  add_schedule: "schedule", update_schedule: "schedule", delete_schedule: "schedule",
  add_task: "tasks", delete_task: "tasks", complete_task: "tasks", add_subtask: "tasks", remove_duplicate_tasks: "tasks",
  add_log: "daily", delete_log: "daily",
  add_tracker: "trackers", delete_tracker: "trackers", log_tracker: "trackers",
  add_masterplan_task: "tracker", update_masterplan_task: "tracker", delete_masterplan_task: "tracker",
  log_masterplan: "tracker", set_masterplan_cell: "tracker",
  add_project: "projects", delete_project: "projects", remove_duplicate_projects: "projects",
  add_note: "notes", delete_note: "notes",
  add_goal: "wishlist", delete_goal: "wishlist",
  add_keynote: "keynotes", delete_keynote: "keynotes",
  add_budget_entry: "budget",
};

interface Props {
  currentSection?: SectionId;
  onJump?: (s: SectionId) => void;
}

type HistoryItem = { role: "user" | "agent"; text: string; jumpTo?: SectionId; undo?: () => void; undone?: boolean };
type AgentContext = { lastProjectId?: string; lastProjectName?: string; lastTaskId?: string; lastTaskTitle?: string };
type AgentPosition = { x: number; y: number };

const AGENT_POSITION_KEY = "focusly-ai-launcher-position";

export function FloatingAgent({ currentSection, onJump }: Props) {
  const [open, setOpen] = useState(false);
  const [prompt, setPrompt] = useState("");
  const [loading, setLoading] = useState(false);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [agentContext, setAgentContext] = useState<AgentContext>({});
  const [launcherPosition, setLauncherPosition] = useState<AgentPosition | null>(() => {
    try {
      const saved = localStorage.getItem(AGENT_POSITION_KEY);
      if (!saved) return null;
      const parsed = JSON.parse(saved) as Partial<AgentPosition>;
      return typeof parsed.x === "number" && typeof parsed.y === "number" ? { x: parsed.x, y: parsed.y } : null;
    } catch {
      return null;
    }
  });
  const [draggingLauncher, setDraggingLauncher] = useState(false);
  const launcherRef = useRef<HTMLButtonElement>(null);
  const dragRef = useRef<{ pointerId: number; offsetX: number; offsetY: number; startX: number; startY: number; moved: boolean } | null>(null);
  const suppressLauncherClick = useRef(false);
  const {
    tasks, setTasks, schedule, setSchedule,
    dailyLogs, setDailyLogs, trackers, setTrackers,
    projects, setProjects, notes, setNotes,
    wishes, setWishes, keyNotes, setKeyNotes,
    masterplan, setMasterplan, budget, setBudget,
  } = useStore();
  const [listening, setListening] = useState(false);
  const recogRef = useRef<any>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "/") {
        e.preventDefault();
        setOpen(o => !o);
      }
      if (e.key === "Escape" && open) setOpen(false);
    };
    const onVoice = () => { setOpen(true); toggleVoice(); };
    window.addEventListener("keydown", onKey);
    window.addEventListener("focusly:voice", onVoice);
    return () => { window.removeEventListener("keydown", onKey); window.removeEventListener("focusly:voice", onVoice); };
  }, [open]);

  useEffect(() => {
    const keepLauncherVisible = () => {
      const button = launcherRef.current;
      if (!button || !launcherPosition) return;
      const rect = button.getBoundingClientRect();
      const next = {
        x: Math.max(8, Math.min(launcherPosition.x, window.innerWidth - rect.width - 8)),
        y: Math.max(8, Math.min(launcherPosition.y, window.innerHeight - rect.height - 8)),
      };
      if (next.x !== launcherPosition.x || next.y !== launcherPosition.y) {
        setLauncherPosition(next);
        localStorage.setItem(AGENT_POSITION_KEY, JSON.stringify(next));
      }
    };
    window.addEventListener("resize", keepLauncherVisible);
    keepLauncherVisible();
    return () => window.removeEventListener("resize", keepLauncherVisible);
  }, [launcherPosition]);

  const clampLauncher = (x: number, y: number, button: HTMLButtonElement): AgentPosition => {
    const rect = button.getBoundingClientRect();
    return {
      x: Math.max(8, Math.min(x, window.innerWidth - rect.width - 8)),
      y: Math.max(8, Math.min(y, window.innerHeight - rect.height - 8)),
    };
  };

  const handleLauncherPointerDown = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0) return;
    const rect = event.currentTarget.getBoundingClientRect();
    dragRef.current = {
      pointerId: event.pointerId,
      offsetX: event.clientX - rect.left,
      offsetY: event.clientY - rect.top,
      startX: event.clientX,
      startY: event.clientY,
      moved: false,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const handleLauncherPointerMove = (event: React.PointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    if (Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) > 5) {
      drag.moved = true;
      setDraggingLauncher(true);
    }
    if (!drag.moved) return;
    setLauncherPosition(clampLauncher(event.clientX - drag.offsetX, event.clientY - drag.offsetY, event.currentTarget));
  };

  const handleLauncherPointerUp = (event: React.PointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    if (drag.moved) {
      const next = clampLauncher(event.clientX - drag.offsetX, event.clientY - drag.offsetY, event.currentTarget);
      setLauncherPosition(next);
      localStorage.setItem(AGENT_POSITION_KEY, JSON.stringify(next));
      suppressLauncherClick.current = true;
    }
    dragRef.current = null;
    setDraggingLauncher(false);
  };

  const dk = dateKey(new Date());

  const normalizeTime = (t?: string): string | undefined => {
    if (!t) return t;
    const s = String(t).trim().toLowerCase().replace(/\s+/g, "");
    let m = s.match(/^(\d{1,2}):(\d{2})$/);
    if (m) return `${pad(Math.min(23, parseInt(m[1])))}:${pad(Math.min(59, parseInt(m[2])))}`;
    m = s.match(/^(\d{1,2})(?::(\d{2}))?(am|pm)$/);
    if (m) {
      let h = parseInt(m[1]) % 12;
      if (m[3] === "pm") h += 12;
      return `${pad(h)}:${pad(parseInt(m[2] ?? "0"))}`;
    }
    m = s.match(/^(\d{1,2})$/);
    if (m) return `${pad(Math.min(23, parseInt(m[1])))}:00`;
    return t;
  };

  const normalizeAction = (a: any): AiAction | null => {
    if (!a || typeof a !== "object") return null;
    let action = String(a.action ?? a.type ?? "").toLowerCase();
    const map: Record<string, string> = {
      add: "add_schedule", create: "add_schedule", schedule: "add_schedule", insert: "add_schedule",
      update: "update_schedule", edit: "update_schedule", modify: "update_schedule", change: "update_schedule",
      delete: "delete_schedule", remove: "delete_schedule",
      add_masterplan: "add_masterplan_task", masterplan_add: "add_masterplan_task", masterplan_create: "add_masterplan_task",
      masterplan_update: "update_masterplan_task", edit_masterplan: "update_masterplan_task",
      masterplan_delete: "delete_masterplan_task", remove_masterplan: "delete_masterplan_task",
      masterplan_log: "log_masterplan", log_masterplan_hours: "log_masterplan",
      masterplan_cell: "set_masterplan_cell", set_masterplan_plan: "set_masterplan_cell",
      task_add: "add_task", new_task: "add_task", addtask: "add_task",
      task_delete: "delete_task", remove_task: "delete_task", deletetask: "delete_task",
      task_complete: "complete_task", complete: "complete_task", done: "complete_task", completetask: "complete_task",
      subtask_add: "add_subtask", add_subtask_to_task: "add_subtask",
      task_dedupe: "remove_duplicate_tasks", dedupe_tasks: "remove_duplicate_tasks",
      log_add: "add_log", new_log: "add_log", addlog: "add_log",
      log_delete: "delete_log", removelog: "delete_log",
      tracker_add: "add_tracker", new_tracker: "add_tracker", addtracker: "add_tracker",
      tracker_delete: "delete_tracker", removetracker: "delete_tracker",
      tracker_log: "log_tracker", trackerlog: "log_tracker", track: "log_tracker",
      project_add: "add_project", new_project: "add_project", addproject: "add_project",
      project_delete: "delete_project", removeproject: "delete_project",
      project_dedupe: "remove_duplicate_projects", dedupe_projects: "remove_duplicate_projects",
      note_add: "add_note", addnote: "add_note",
      note_delete: "delete_note", removenote: "delete_note",
      wish_add: "add_goal", add_wish: "add_goal", goal_add: "add_goal", addgoal: "add_goal",
      wish_delete: "delete_goal", delete_wish: "delete_goal", removegoal: "delete_goal",
      keynote_add: "add_keynote", addkeynote: "add_keynote",
      keynote_delete: "delete_keynote", removekeynote: "delete_keynote",
    };
    if (map[action]) action = map[action];
    const out: any = { ...a, action };
    if (a.startTime || a.start || a.from) out.startTime = normalizeTime(a.startTime ?? a.start ?? a.from);
    if (a.endTime || a.end || a.to) out.endTime = normalizeTime(a.endTime ?? a.end ?? a.to);
    return out as AiAction;
  };

  const normalizeHours = (value: unknown) => {
    const num = Number(value);
    if (Number.isNaN(num)) return undefined;
    return Math.max(0, Math.round(num * 4) / 4);
  };

  const canonical = (value: unknown) => String(value ?? "")
    .trim()
    .toLowerCase()
    .replace(/["'`]/g, "")
    .replace(/&/g, "and")
    .replace(/\s+/g, " ");

  const resolveProject = (projectId?: string, projectName?: string, source: Project[] = projects) => {
    if (projectId) {
      const byId = source.find(p => p.id === projectId);
      if (byId) return byId;
    }
    const needle = canonical(projectName);
    if (!needle) return undefined;
    return source.find(p => canonical(p.title) === needle)
      ?? source.find(p => canonical(p.title).includes(needle) || needle.includes(canonical(p.title)));
  };

  const resolveTask = (taskId?: string, taskTitle?: string, projectId?: string, source = tasks) => {
    if (taskId) {
      const byId = source.find(t => t.id === taskId);
      if (byId) return byId;
    }
    const needle = canonical(taskTitle);
    if (!needle) return undefined;
    return source.find(t => canonical(t.title) === needle && (!projectId || t.projectId === projectId))
      ?? source.find(t => canonical(t.title).includes(needle) && (!projectId || t.projectId === projectId));
  };

  const inferProjectFromText = (raw: string) => {
    const text = canonical(raw);
    const direct = projects
      .slice()
      .sort((a, b) => b.title.length - a.title.length)
      .find(p => text.includes(canonical(p.title)));
    return direct ?? (agentContext.lastProjectId ? resolveProject(agentContext.lastProjectId, agentContext.lastProjectName) : undefined);
  };

  const applyActions = (rawActions: any[]) => {
    const actions = (rawActions ?? []).map(normalizeAction).filter(Boolean) as AiAction[];
    console.log("[FocuslyAgent] normalized actions:", actions);
    let added = 0, updated = 0, removed = 0, taskOps = 0, logOps = 0, trackerOps = 0, masterplanOps = 0,
        projectOps = 0, noteOps = 0, goalOps = 0, keynoteOps = 0;

    let nextTasks = [...tasks];

    // projects first, so one prompt can create a project and add tasks inside it.
    let nextProjects = [...projects];
    for (const a of actions) {
      if (a.action === "add_project") {
        if (!a.title) continue;
        const existingProject = resolveProject(undefined, a.title, nextProjects);
        if (existingProject && canonical(existingProject.title) === canonical(a.title)) continue;
        const p: Project = {
          id: uid(), title: a.title, description: a.description ?? "",
          status: (["active","paused","done"].includes(a.status) ? a.status : "active") as ProjectStatus,
          createdAt: Date.now(),
        };
        nextProjects = [p, ...nextProjects]; projectOps++;
      } else if (a.action === "delete_project") {
        // Safety: dedupe must never delete a whole project. Full project deletion needs an explicit confirmation flag.
        if (a.confirmDeleteProject !== true || !a.id) continue;
        const exists = nextProjects.some(p => p.id === a.id);
        if (!exists) continue;
        nextProjects = nextProjects.filter(p => p.id !== a.id);
        nextTasks = nextTasks.map(t => t.projectId === a.id ? { ...t, projectId: undefined } : t);
        projectOps++;
      } else if (a.action === "remove_duplicate_projects") {
        const requested = canonical(a.title ?? a.projectName);
        const keepers = new Map<string, Project>();
        const remap = new Map<string, string>();
        const deduped: Project[] = [];
        for (const p of nextProjects) {
          const key = canonical(p.title);
          if (requested && key !== requested) { deduped.push(p); continue; }
          const keeper = keepers.get(key);
          if (!keeper) {
            keepers.set(key, p);
            deduped.push(p);
          } else {
            remap.set(p.id, keeper.id);
          }
        }
        if (remap.size > 0) {
          nextProjects = deduped;
          nextTasks = nextTasks.map(t => t.projectId && remap.has(t.projectId) ? { ...t, projectId: remap.get(t.projectId) } : t);
          projectOps += remap.size;
        }
      }
    }

    // tasks and subtasks
    for (const a of actions) {
      if (a.action === "add_task") {
        const title = String(a.title ?? "").trim();
        if (!title) continue;
        const resolvedProject = resolveProject(a.projectId, a.projectName ?? agentContext.lastProjectName, nextProjects);
        const projectId = resolvedProject?.id;
        const alreadyExists = nextTasks.some(t => canonical(t.title) === canonical(title) && (t.projectId ?? "") === (projectId ?? ""));
        if (alreadyExists) continue;
        nextTasks = [{
          id: uid(), title, note: a.note,
          priority: (a.priority ?? "medium") as Priority,
          status: "todo", createdAt: Date.now(),
          projectId,
        }, ...nextTasks]; taskOps++;
      } else if (a.action === "delete_task") {
        const exists = nextTasks.some(t => t.id === a.id);
        if (!exists) continue;
        nextTasks = nextTasks.filter(t => t.id !== a.id); taskOps++;
      } else if (a.action === "complete_task") {
        const target = resolveTask(a.id, a.title, a.projectId, nextTasks);
        if (!target) continue;
        nextTasks = nextTasks.map(t => t.id === target.id ? { ...t, status: "done", completedAt: Date.now() } : t); taskOps++;
      } else if (a.action === "add_subtask") {
        const resolvedProject = resolveProject(a.projectId, a.projectName ?? agentContext.lastProjectName, nextProjects);
        const parent = resolveTask(a.taskId ?? a.id, a.taskTitle ?? a.parentTitle, resolvedProject?.id, nextTasks);
        const rawTitles = Array.isArray(a.titles) ? a.titles : [a.title ?? a.name].filter(Boolean);
        const subTitles = rawTitles.map((x: any) => String(x).trim()).filter(Boolean);
        if (!parent || subTitles.length === 0) continue;
        nextTasks = nextTasks.map(t => {
          if (t.id !== parent.id) return t;
          const existing = new Set((t.subtasks ?? []).map(s => canonical(s.title)));
          const additions: Subtask[] = subTitles
            .filter((title) => !existing.has(canonical(title)))
            .map((title) => ({ id: uid(), title, done: false }));
          if (!additions.length) return t;
          taskOps += additions.length;
          return { ...t, subtasks: [...(t.subtasks ?? []), ...additions] };
        });
      } else if (a.action === "remove_duplicate_tasks") {
        const resolvedProject = resolveProject(a.projectId, a.projectName ?? a.title ?? agentContext.lastProjectName, nextProjects);
        const before = nextTasks.length;
        const seen = new Set<string>();
        nextTasks = nextTasks.filter(t => {
          if (resolvedProject && t.projectId !== resolvedProject.id) return true;
          const key = `${t.projectId ?? "none"}:${canonical(t.title)}`;
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        });
        taskOps += before - nextTasks.length;
      }
    }
    if (projectOps > 0) setProjects(nextProjects);
    if (taskOps > 0 || projectOps > 0) setTasks(nextTasks);

    // notes
    let nextNotes = [...notes];
    for (const a of actions) {
      if (a.action === "add_note") {
        if (!a.title) continue;
        const n: Note = { id: uid(), title: a.title, body: a.body ?? "", color: 2, pinned: false, createdAt: Date.now() };
        nextNotes = [n, ...nextNotes]; noteOps++;
      } else if (a.action === "delete_note") {
        nextNotes = nextNotes.filter(n => n.id !== a.id); noteOps++;
      }
    }
    if (noteOps > 0) setNotes(nextNotes);

    // goals (wishes)
    let nextWishes = [...wishes];
    for (const a of actions) {
      if (a.action === "add_goal") {
        const name = a.name ?? a.title;
        if (!name) continue;
        const w: WishItem = {
          id: uid(), name, category: a.category ?? "Personal",
          link: a.link, priority: !!a.priority, acquired: false, createdAt: Date.now(),
          target: a.target,
          deadline: a.deadline,
          why: a.why ?? a.description,
        };
        nextWishes = [w, ...nextWishes]; goalOps++;
      } else if (a.action === "delete_goal") {
        nextWishes = nextWishes.filter(w => w.id !== a.id); goalOps++;
      }
    }
    if (goalOps > 0) setWishes(nextWishes);

    // key notes
    let nextKeyNotes = [...keyNotes];
    for (const a of actions) {
      if (a.action === "add_keynote") {
        if (!a.title) continue;
        const k: KeyNote = { id: uid(), title: a.title, text: a.text ?? a.body ?? "", color: 1, createdAt: Date.now() };
        nextKeyNotes = [k, ...nextKeyNotes]; keynoteOps++;
      } else if (a.action === "delete_keynote") {
        nextKeyNotes = nextKeyNotes.filter(k => k.id !== a.id); keynoteOps++;
      }
    }
    if (keynoteOps > 0) setKeyNotes(nextKeyNotes);

    // daily logs
    let nextLogs = [...dailyLogs];
    for (const a of actions) {
      if (a.action === "add_log") {
        if (!a.title) continue;
        const cat = (["daily","status","log","longterm"].includes(a.category) ? a.category : "daily") as DailyLogCategory;
        const log: DailyLog = {
          id: uid(), date: dk, category: cat, title: a.title, body: a.body ?? "",
          tags: a.tags, mood: a.mood, createdAt: Date.now(),
        };
        nextLogs = [log, ...nextLogs]; logOps++;
      } else if (a.action === "delete_log") {
        nextLogs = nextLogs.filter(l => l.id !== a.id); logOps++;
      }
    }
    if (logOps > 0) setDailyLogs(nextLogs);

    // trackers
    let nextTrackers = [...trackers];
    for (const a of actions) {
      if (a.action === "add_tracker") {
        const name = String(a.name ?? a.title ?? "").trim();
        if (!name) continue;
        const exists = nextTrackers.some(t => canonical(t.name) === canonical(name));
        if (exists) continue;
        const kind = (["count", "binary"].includes(a.kind) ? a.kind : (a.target || a.unit ? "count" : "binary")) as TrackerKind;
        nextTrackers = [{
          id: uid(),
          name,
          kind,
          target: kind === "count" ? (Number.isFinite(Number(a.target)) ? Number(a.target) : undefined) : undefined,
          unit: kind === "count" ? (a.unit ?? undefined) : undefined,
          emoji: a.emoji ?? "📍",
          color: 2,
          createdAt: Date.now(),
          entries: {},
        }, ...nextTrackers];
        trackerOps++;
        continue;
      }
      if (a.action === "delete_tracker") {
        const idx = nextTrackers.findIndex(t => (a.trackerId && t.id === a.trackerId) || (a.name && canonical(t.name) === canonical(a.name)));
        if (idx < 0) continue;
        nextTrackers = nextTrackers.filter((_, i) => i !== idx);
        trackerOps++;
        continue;
      }
      if (a.action !== "log_tracker") continue;
      const idx = nextTrackers.findIndex(t =>
        (a.trackerId && t.id === a.trackerId) ||
        (a.name && canonical(t.name) === canonical(a.name))
      );
      if (idx < 0) continue;
      const t = nextTrackers[idx];
      const entry = { ...(t.entries?.[dk] ?? {}) };
      if (t.kind === "count" && typeof a.value === "number") entry.value = a.value;
      if (t.kind === "binary") entry.status = (["none","partial","done"].includes(a.status) ? a.status : "done") as BinaryStatus;
      if (a.note) entry.note = a.note;
      nextTrackers = nextTrackers.map((x, i) => i === idx ? { ...x, entries: { ...x.entries, [dk]: entry } } : x);
      trackerOps++;
    }
    if (trackerOps > 0) setTrackers(nextTrackers);

    // masterplan
    let nextMasterplan = masterplan;
    const todayPlanDate = dk;
    for (const a of actions) {
      if (a.action === "add_masterplan_task") {
        const title = String(a.title ?? a.name ?? "").trim();
        if (!title) continue;
        const task: MasterplanTask = {
          id: String(a.id ?? uid()),
          title,
          emoji: typeof a.emoji === "string" ? a.emoji : "📚",
          scheduled: normalizeHours(a.scheduled ?? a.hours ?? 1) ?? 1,
          resources: Array.isArray(a.resources)
            ? a.resources.filter((r: any) => r?.label && r?.url).map((r: any) => ({ label: String(r.label), url: String(r.url) }))
            : [],
        };
        nextMasterplan = { ...nextMasterplan, tasks: [...nextMasterplan.tasks, task] };
        masterplanOps++;
      } else if (a.action === "update_masterplan_task") {
        const id = String(a.id ?? "");
        if (!id) continue;
        nextMasterplan = {
          ...nextMasterplan,
          tasks: nextMasterplan.tasks.map((task) => task.id === id ? {
            ...task,
            title: a.title ?? task.title,
            emoji: a.emoji ?? task.emoji,
            scheduled: normalizeHours(a.scheduled ?? a.hours) ?? task.scheduled,
            resources: Array.isArray(a.resources)
              ? a.resources.filter((r: any) => r?.label && r?.url).map((r: any) => ({ label: String(r.label), url: String(r.url) }))
              : task.resources,
          } : task),
        };
        masterplanOps++;
      } else if (a.action === "delete_masterplan_task") {
        const id = String(a.id ?? "");
        if (!id) continue;
        nextMasterplan = {
          ...nextMasterplan,
          tasks: nextMasterplan.tasks.filter((task) => task.id !== id),
          history: Object.fromEntries(Object.entries(nextMasterplan.history).map(([date, values]) => [date, Object.fromEntries(Object.entries(values).filter(([key]) => key !== id))])) as typeof nextMasterplan.history,
          plan: Object.fromEntries(Object.entries(nextMasterplan.plan).map(([date, values]) => [date, Object.fromEntries(Object.entries(values).filter(([key]) => key !== id))])) as typeof nextMasterplan.plan,
        };
        masterplanOps++;
      } else if (a.action === "log_masterplan") {
        const id = String(a.id ?? a.taskId ?? "");
        const hours = normalizeHours(a.hours ?? a.value ?? a.logged);
        if (!id || hours === undefined) continue;
        const date = typeof a.date === "string" ? a.date : todayPlanDate;
        nextMasterplan = {
          ...nextMasterplan,
          history: {
            ...nextMasterplan.history,
            [date]: {
              ...(nextMasterplan.history[date] ?? {}),
              [id]: hours,
            },
          } as typeof nextMasterplan.history,
        };
        masterplanOps++;
      } else if (a.action === "set_masterplan_cell") {
        const id = String(a.id ?? a.taskId ?? "");
        const hours = normalizeHours(a.hours ?? a.value ?? a.planned);
        const date = typeof a.date === "string" ? a.date : todayPlanDate;
        if (!id || hours === undefined) continue;
        const day = { ...(nextMasterplan.plan[date] ?? {}), [id]: hours };
        nextMasterplan = { ...nextMasterplan, plan: { ...nextMasterplan.plan, [date]: day } as typeof nextMasterplan.plan };
        masterplanOps++;
      }
    }
    if (masterplanOps > 0) setMasterplan(nextMasterplan);

    // schedule
    const scheduleActions = actions.filter(a => typeof a.action === "string" && a.action.endsWith("_schedule"));
    if (scheduleActions.length > 0) {
      setSchedule(s => {
        const days = { ...s.days };
        let recurring = [...s.recurring];
        const dayList = [...(days[dk] ?? [])];
        const find = (id: string) => {
          const di = dayList.findIndex(i => i.id === id);
          if (di >= 0) return { kind: "day" as const, idx: di, item: dayList[di] };
          const ri = recurring.findIndex(i => i.id === id);
          if (ri >= 0) return { kind: "rec" as const, idx: ri, item: recurring[ri] };
          return null;
        };
        for (const a of scheduleActions) {
          if (a.action === "add_schedule") {
            if (!a.title || !a.startTime || !a.endTime) continue;
            const cat = (a.category ?? "personal") as ScheduleCategory;
            const rep = (a.repeat ?? "none") as ScheduleRepeat;
            const item: ScheduleItem = {
              id: uid(), title: a.title, startTime: a.startTime, endTime: a.endTime,
              category: cat, color: CATEGORY_COLOR[cat], repeat: rep, notes: a.notes,
              anchorDate: rep !== "none" ? dk : undefined,
            };
            if (rep === "none") dayList.push(item); else recurring.push(item);
            added++;
          } else if (a.action === "update_schedule") {
            const f = find(a.id); if (!f) continue;
            const cat = (a.category ?? f.item.category) as ScheduleCategory;
            const next: ScheduleItem = {
              ...f.item,
              title: a.title ?? f.item.title,
              startTime: a.startTime ?? f.item.startTime,
              endTime: a.endTime ?? f.item.endTime,
              category: cat, color: CATEGORY_COLOR[cat],
              repeat: (a.repeat ?? f.item.repeat) as ScheduleRepeat,
              notes: a.notes ?? f.item.notes,
            };
            if (f.kind === "day") dayList[f.idx] = next; else recurring[f.idx] = next;
            updated++;
          } else if (a.action === "delete_schedule") {
            const f = find(a.id); if (!f) continue;
            if (f.kind === "day") dayList.splice(f.idx, 1); else recurring.splice(f.idx, 1);
            removed++;
          }
        }
        days[dk] = dayList;
        return { ...s, days, recurring };
      });
    }

    // budget
    let budgetOps = 0;
    let navTo: SectionId | undefined;
    const newEntries: BudgetEntry[] = [];
    for (const a of actions) {
      if (a.action === "navigate" && a.section && a.section in SECTION_LABEL && a.section !== "vault") navTo = a.section as SectionId;
      if (a.action !== "add_budget_entry") continue;
      const amount = Number(a.amount ?? a.value);
      if (!Number.isFinite(amount) || amount <= 0) continue;
      const kinds: BudgetKind[] = ["expense", "income", "savings", "borrowed", "lent"];
      const kind = (kinds.includes(a.entryKind) ? a.entryKind : "expense") as BudgetKind;
      const want = String(a.category ?? "Other").trim();
      const category = budget.categories.find(c => c.toLowerCase() === want.toLowerCase()) ?? (want || "Other");
      const date = typeof a.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(a.date) ? a.date : dk;
      newEntries.push({ id: uid(), date, kind, amount, category, note: (a.note ?? a.notes ?? a.description ?? a.title ?? "").toString().trim() || undefined, counterparty: a.counterparty, createdAt: Date.now() });
      budgetOps++;
    }
    if (newEntries.length) {
      setBudget(b => ({
        ...b,
        entries: [...newEntries, ...b.entries],
        categories: Array.from(new Set([...b.categories, ...newEntries.map(e => e.category)])),
      }));
    }
    if (navTo) onJump?.(navTo);

    // Determine primary section for jump button (first action's section)
    const firstAppliedAction = actions.find(a => ACTION_TO_SECTION[a.action]);
    const jumpTo = firstAppliedAction ? ACTION_TO_SECTION[firstAppliedAction.action] : undefined;

    const nextContext: AgentContext = {};
    const lastProjectAction = [...actions].reverse().find(a => ["add_project", "remove_duplicate_projects", "remove_duplicate_tasks", "add_task", "add_subtask"].includes(a.action));
    const lastTaskAction = [...actions].reverse().find(a => ["add_task", "complete_task", "add_subtask", "remove_duplicate_tasks"].includes(a.action));
    if (lastProjectAction) {
      const p = resolveProject(lastProjectAction.projectId, lastProjectAction.projectName ?? lastProjectAction.title ?? agentContext.lastProjectName, nextProjects);
      if (p) { nextContext.lastProjectId = p.id; nextContext.lastProjectName = p.title; }
    }
    if (lastTaskAction) {
      const p = nextContext.lastProjectId ? resolveProject(nextContext.lastProjectId, nextContext.lastProjectName, nextProjects) : undefined;
      const t = resolveTask(lastTaskAction.taskId ?? lastTaskAction.id, lastTaskAction.taskTitle ?? lastTaskAction.parentTitle ?? lastTaskAction.title, p?.id, nextTasks);
      if (t) { nextContext.lastTaskId = t.id; nextContext.lastTaskTitle = t.title; }
    }

    return { addedBudgetIds: newEntries.map(e => e.id), budgetOps, navTo, added, updated, removed, taskOps, logOps, trackerOps, masterplanOps, projectOps, noteOps, goalOps, keynoteOps, jumpTo, context: nextContext };
  };

  const parseSlash = (raw: string): { scope?: SectionId; rest: string } => {
    const m = raw.match(/^\s*(\/[a-z-]+)\s*(.*)$/i);
    if (!m) return { rest: raw };
    const cmd = m[1].toLowerCase();
    const scope = SLASH_TO_SECTION[cmd];
    if (!scope) return { rest: raw };
    return { scope, rest: m[2] };
  };

  const toggleVoice = () => {
    if (listening) { recogRef.current?.stop(); return; }
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) { toast({ title: "Voice not supported", description: "Try Chrome or Edge, or type your command." }); return; }
    const r = new SR();
    r.lang = "en-IN";
    r.interimResults = true; r.continuous = true;
    const base = prompt ? prompt.trim() + " " : "";
    r.onresult = (e: any) => {
      const segments = Array.from(e.results, (result: any) => ({
        transcript: result[0]?.transcript ?? "",
        isFinal: Boolean(result.isFinal),
      }));
      setPrompt(composeSpeechTranscript(base, segments).text);
    };
    r.onerror = (e: any) => { if (e.error !== "no-speech" && e.error !== "aborted") toast({ title: "Microphone problem", description: e.error === "not-allowed" ? "Allow microphone access to use voice." : String(e.error) }); };
    r.onend = () => setListening(false);
    recogRef.current = r;
    unlockAudio(); r.start(); setListening(true);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey && (e.key === "v" || e.key === "V")) { e.preventDefault(); setOpen(true); toggleVoice(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const ask = async () => {
    if (listening) recogRef.current?.stop();
    const raw = prompt.trim();
    if (!raw) return;
    const { scope, rest } = parseSlash(raw);
    const text = rest.trim();

    unlockAudio(); playWhoosh();
    setHistory(h => [...h, { role: "user", text: raw }]);
    setPrompt("");

    if (scope && !text) {
      onJump?.(scope);
      setHistory(h => [...h, { role: "agent", text: `Switched to ${SECTION_LABEL[scope]}. Tell me what to do here.` }]);
      return;
    }

    const activeSection = scope ?? currentSection;
    const inferredProject = inferProjectFromText(raw);
    setLoading(true);
    try {
      const items = [
        ...(schedule.days[dk] ?? []),
        ...schedule.recurring,
      ].map(i => ({ id: i.id, title: i.title, startTime: i.startTime, endTime: i.endTime, category: i.category, repeat: i.repeat }));

      const { data, error } = await supabase.functions.invoke("schedule-ai", {
        body: {
          prompt: text || raw,
          currentItems: items,
          currentTasks: tasks.slice(0, 50).map(t => ({
            id: t.id,
            title: t.title,
            priority: t.priority,
            status: t.status,
            projectId: t.projectId,
            subtasks: t.subtasks?.map(s => ({ id: s.id, title: s.title, done: s.done })),
          })),
          currentMasterplan: masterplan.tasks.slice(0, 50).map(t => ({ id: t.id, title: t.title, scheduled: t.scheduled, emoji: t.emoji })),
          currentLogs: dailyLogs.slice(0, 15).map(l => ({ id: l.id, date: l.date, category: l.category, title: l.title })),
          currentTrackers: trackers.map(t => ({ id: t.id, name: t.name, kind: t.kind, target: t.target, unit: t.unit })),
          currentProjects: projects.slice(0, 25).map(p => ({ id: p.id, title: p.title, status: p.status })),
          currentNotes: notes.slice(0, 25).map(n => ({ id: n.id, title: n.title })),
          currentWishes: wishes.slice(0, 25).map(w => ({ id: w.id, name: w.name, category: w.category })),
          currentKeyNotes: keyNotes.slice(0, 25).map(k => ({ id: k.id, title: k.title })),
          currentSection: activeSection ? SECTION_LABEL[activeSection] : undefined,
          conversationHistory: history.slice(-10).map(({ role, text }) => ({ role, text })),
          context: {
            ...agentContext,
            ...(inferredProject ? { lastProjectId: inferredProject.id, lastProjectName: inferredProject.title } : {}),
          },
          masterplanDate: dk,
          budgetCategories: budget.categories,
          todayISO: dk,
          dateLabel: new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" }),
        },
      });
      if (error) throw error;
      if ((data as any)?.error) throw new Error((data as any).error);
      const actions: AiAction[] = (data as any).actions ?? [];
      const message: string = (data as any).message ?? "";

      // Snapshot state BEFORE applying so we can offer a one-click Undo.
      const snapshot = {
        tasks, projects, notes, wishes, keyNotes,
        dailyLogs, trackers, schedule, masterplan, budget,
      };
      let result: ReturnType<typeof applyActions>;
      const restore = () => {
        setTasks(snapshot.tasks);
        setProjects(snapshot.projects);
        setNotes(snapshot.notes);
        setWishes(snapshot.wishes);
        setKeyNotes(snapshot.keyNotes);
        setDailyLogs(snapshot.dailyLogs);
        setTrackers(snapshot.trackers);
        setSchedule(snapshot.schedule);
        setMasterplan(snapshot.masterplan);
        const added = new Set((result.addedBudgetIds ?? []) as string[]);
        setBudget(b => ({ ...b, entries: b.entries.filter(e => !added.has(e.id)) }));
      };

      result = applyActions(actions);
      if (result.context?.lastProjectId || result.context?.lastTaskId) {
        setAgentContext(prev => ({ ...prev, ...result.context }));
      }
      const totalApplied = result.added + result.updated + result.removed + result.taskOps + result.logOps + result.trackerOps + result.masterplanOps
        + result.projectOps + result.noteOps + result.goalOps + result.keynoteOps + result.budgetOps + (result.navTo ? 1 : 0);
      const parts = [
        result.added && `+${result.added} scheduled`,
        result.updated && `${result.updated} updated`,
        result.removed && `${result.removed} removed`,
        result.taskOps && `${result.taskOps} task ops`,
        result.projectOps && `${result.projectOps} project ops`,
        result.noteOps && `${result.noteOps} note ops`,
        result.goalOps && `${result.goalOps} goal ops`,
        result.keynoteOps && `${result.keynoteOps} key-note ops`,
        result.logOps && `${result.logOps} log ops`,
        result.trackerOps && `${result.trackerOps} tracker ops`,
        result.masterplanOps && `${result.masterplanOps} masterplan ops`,
        result.budgetOps && `${result.budgetOps} budget entries`,
        result.navTo && `opened ${SECTION_LABEL[result.navTo]}`,
      ].filter(Boolean).join(" · ");
      const summary = totalApplied === 0
        ? (actions.length > 0
            ? `${message || "I tried, but couldn't apply that."} (no valid changes — try being more specific)`
            : (message || "No changes proposed."))
        : `${message}${parts ? ` · ${parts}` : ""}`.trim();
      setHistory(h => [...h, {
        role: "agent",
        text: summary,
        jumpTo: totalApplied > 0 ? result.jumpTo : undefined,
        undo: totalApplied > 0 ? restore : undefined,
      }]);
      if (totalApplied > 0) { playSuccess(); toast({ title: "Agent applied changes", description: summary }); }
    } catch (e: any) {
      const msg = e?.message ?? "Please try again.";
      setHistory(h => [...h, { role: "agent", text: `⚠️ ${msg}` }]);
      toast({ title: "AI request failed", description: msg });
    } finally {
      setLoading(false);
    }
  };

  const suggestions = useMemo(() => {
    switch (currentSection) {
      case "tracker": return ["/tracker add Python to masterplan for 1.5 hours daily", "/tracker log 1 hour for Python in masterplan today", "/tracker set SQL masterplan day 3 to 2 hours"];
      case "tasks": return ["/tasks add a high-priority task: Finish portfolio", "/tasks mark 'Plan the week' as done"];
      case "daily": return ["/daily log 'Felt focused today, shipped landing page'", "/daily add status: shipped v2"];
      case "trackers": return ["/tracker log 5 jobs applied", "/tracker mark 'Workout' done"];
      case "schedule": return ["/schedule add 9 pm to 11 pm study AI engineering", "/schedule daily workout 6 to 7 am"];
      case "projects": return ["/projects add new project Lumina", "/projects add project Portfolio v2 (active)"];
      case "notes": return ["/notes add note 'Meeting recap'", "/notes add note Ideas with body 'brainstorm topics'"];
      case "wishlist": return ["/goals add 'Run a marathon' target 42km deadline 2026-10-01", "/goals add 'Read 12 books' deadline 2026-12-31"];
      case "keynotes": return ["/keynotes add 'Remember' text 'slow is smooth'", "/keynotes add 'Mantra' text 'ship daily'"];
      default:
        return [
          "Add 9 pm to 11 pm to study AI engineering",
          "/tasks add a high-priority task: Finish portfolio",
          "/projects add new project Lumina",
          "/goals add goal Run a marathon",
        ];
    }
  }, [currentSection]);

  return (
    <>
      {!open && (
        <button
          ref={launcherRef}
          onClick={() => {
            if (suppressLauncherClick.current) { suppressLauncherClick.current = false; return; }
            unlockAudio(); playSwoosh(); setOpen(true);
          }}
          onPointerDown={handleLauncherPointerDown}
          onPointerMove={handleLauncherPointerMove}
          onPointerUp={handleLauncherPointerUp}
          onPointerCancel={() => { dragRef.current = null; setDraggingLauncher(false); }}
          style={launcherPosition ? { left: launcherPosition.x, top: launcherPosition.y, touchAction: "none" } : { touchAction: "none" }}
          className={cn(
            "fixed z-40 group flex items-center gap-2 pl-3 pr-4 py-3 rounded-full bg-gradient-to-br from-primary to-secondary text-primary-foreground shadow-soft hover:shadow-lg transition-shadow select-none",
            launcherPosition ? "right-auto bottom-auto" : "bottom-24 md:bottom-6 right-5",
            draggingLauncher ? "cursor-grabbing" : "cursor-grab",
          )}
          aria-label="Open AI agent"
          title="Drag to move · Click to open AI agent (⌘/)"
        >
          <span className="relative flex">
            <Sparkles className="w-4 h-4" />
            <span className="absolute inset-0 animate-ping opacity-60"><Sparkles className="w-4 h-4" /></span>
          </span>
          <span className="text-sm font-medium">Ask AI</span>
        </button>
      )}

      <div className={cn(
        "fixed z-50 bg-card border border-border rounded-3xl shadow-xl flex flex-col overflow-hidden transition-all",
        "bottom-24 md:bottom-6 right-5 w-[min(92vw,400px)] h-[min(70vh,560px)]",
        open ? "opacity-100 translate-y-0 pointer-events-auto" : "opacity-0 translate-y-4 pointer-events-none",
      )}>
        <div className="flex items-center justify-between px-4 py-3 border-b border-border bg-gradient-to-br from-primary/10 to-secondary/10">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-primary to-secondary flex items-center justify-center">
              <Wand2 className="w-4 h-4 text-primary-foreground" />
            </div>
            <div>
              <div className="font-serif text-sm leading-tight">Focusly Achieve Agent</div>
              <div className="text-[10px] text-muted-foreground">
                {currentSection ? `On ${SECTION_LABEL[currentSection]} · works across Tasks, Focus, Tracker, Notes, Projects, Pinned, Daily Log, Goals` : "Tasks · Tracker · Notes · Projects · Pinned · Daily Log · Goals"}
              </div>
            </div>
          </div>
          <button onClick={() => { playTick(); setOpen(false); }} className="p-1.5 rounded-lg hover:bg-muted" aria-label="Close">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-2">
          {history.length === 0 ? (
            <div className="space-y-3 pt-2">
              <p className="text-xs text-muted-foreground px-1">Try things like:</p>
              <div className="space-y-1.5">
                {suggestions.map(s => (
                  <button key={s} onClick={() => setPrompt(s)}
                    className="w-full text-left text-xs px-3 py-2 rounded-xl border border-border hover:bg-muted transition-colors">
                    {s}
                  </button>
                ))}
              </div>
            </div>
          ) : history.map((m, i) => (
            <div key={i} className={cn("flex flex-col gap-1.5", m.role === "user" ? "items-end" : "items-start")}>
              <div className={cn(
                "max-w-[85%] text-sm px-3 py-2 rounded-2xl whitespace-pre-wrap leading-snug",
                m.role === "user" ? "bg-primary text-primary-foreground" : "bg-muted",
              )}>{m.text}</div>
              {m.role === "agent" && (m.jumpTo || m.undo) && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {m.jumpTo && (
                    <button
                      onClick={() => { if (m.jumpTo) onJump?.(m.jumpTo); setOpen(false); }}
                      className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-full border border-primary/40 bg-primary/10 text-primary hover:bg-primary/20 transition-colors"
                    >
                      View in {SECTION_LABEL[m.jumpTo]}
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  )}
                  {m.undo && !m.undone && (
                    <button
                      onClick={() => {
                        m.undo?.();
                        setHistory(h => h.map((x, xi) => xi === i ? { ...x, undone: true } : x));
                        toast({ title: "Undone", description: "Restored previous state." });
                      }}
                      className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-full border border-border bg-background hover:bg-muted transition-colors"
                      title="Revert the changes this action just made"
                    >
                      ↶ Undo
                    </button>
                  )}
                  {m.undone && (
                    <span className="text-[10px] text-muted-foreground px-2">Undone</span>
                  )}
                </div>
              )}
            </div>
          ))}
          {loading && (
            <div className="flex items-center gap-2 text-xs text-muted-foreground px-2">
              <Loader2 className="w-3 h-3 animate-spin" /> Thinking…
            </div>
          )}
        </div>

        <div className="border-t border-border p-2 flex items-end gap-2">
          <Textarea
            value={prompt}
            onChange={e => setPrompt(e.target.value)}
            placeholder={listening ? "Listening in Indian English… stop to review your words" : "Type or tap the mic: “spent 100 on food, 80 on travel on 17th”"}
            rows={2}
            className="rounded-xl resize-none min-h-[42px]"
            disabled={listening}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); ask(); } }}
          />
          <Button
            size="icon"
            variant={listening ? "destructive" : "outline"}
            className={cn("rounded-xl shrink-0", listening && "animate-pulse")}
            onClick={toggleVoice}
            aria-label={listening ? "Stop voice input" : "Speak a command (Alt+V)"}
            title={listening ? "Stop listening" : "Speak (Alt+V)"}
          >
            {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          </Button>
          <Button size="icon" className="rounded-xl shrink-0" onClick={ask} disabled={loading || listening || !prompt.trim()} aria-label="Send command">
            <Send className="w-4 h-4" />
          </Button>
        </div>
      </div>
    </>
  );
}
