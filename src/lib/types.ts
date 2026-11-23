export type Priority = "low" | "medium" | "high";
export type TaskStatus = "todo" | "in-progress" | "done";

export interface Subtask {
  id: string;
  title: string;
  done: boolean;
}

export interface Task {
  id: string;
  title: string;
  note?: string;
  priority: Priority;
  dueDate?: string;
  dueTime?: string;
  status: TaskStatus;
  projectId?: string;
  createdAt: number;
  subtasks?: Subtask[];
  tags?: string[];
  completedAt?: number;
  repeat?: Repeat;
  streak?: number;
}

export type Repeat = "daily" | "weekdays" | "weekly" | "monthly";

export interface Note {
  id: string;
  title: string;
  body: string;
  color: 1 | 2 | 3 | 4 | 5 | 6;
  pinned: boolean;
  createdAt: number;
}

export type ProjectStatus = "active" | "paused" | "done";
export interface Project {
  id: string;
  title: string;
  description: string;
  status: ProjectStatus;
  createdAt: number;
}

export interface WishItem {
  id: string;
  name: string;
  category: string;
  link?: string;
  priority: boolean; // starred
  acquired: boolean;
  createdAt: number;
  // Goal-specific fields
  target?: string;    // e.g. "Run 42km", "Read 12 books"
  deadline?: string;  // YYYY-MM-DD
  why?: string;       // motivation / destination
}

export type DailyLogCategory = "daily" | "status" | "log" | "longterm";

export interface DailyLog {
  id: string;
  date: string; // YYYY-MM-DD
  category: DailyLogCategory;
  title: string;
  body: string;
  tags?: string[];
  mood?: 1 | 2 | 3 | 4 | 5;
  createdAt: number;
}

export type TrackerKind = "count" | "binary";
export type BinaryStatus = "none" | "partial" | "done";

export interface TrackerEntry {
  // For count: number actually achieved that day
  value?: number;
  // For binary: progress state
  status?: BinaryStatus;
  // Optional short note
  note?: string;
}

export interface Tracker {
  id: string;
  name: string;
  kind: TrackerKind;
  target?: number; // for "count" kind, e.g. 5 jobs/day
  unit?: string;   // e.g. "jobs", "pages"
  emoji?: string;
  color: 1 | 2 | 3 | 4 | 5 | 6;
  createdAt: number;
  // date string YYYY-MM-DD -> entry
  entries: Record<string, TrackerEntry>;
}

export interface KeyNote {
  id: string;
  title: string;
  text: string;
  color: 1 | 2 | 3 | 4 | 5 | 6;
  createdAt: number;
}

export type ScheduleCategory = "work" | "study" | "personal" | "health" | "other";
export type ScheduleRepeat = "none" | "daily" | "weekly" | "custom";

export interface ScheduleItem {
  id: string;
  title: string;
  startTime: string; // HH:MM (24h)
  endTime: string;
  category: ScheduleCategory;
  color: 1 | 2 | 3 | 4 | 5 | 6;
  repeat: ScheduleRepeat;
  customDays?: number[];
  notes?: string;
  anchorDate?: string; // YYYY-MM-DD
  pausedDates?: string[];
}

export interface ScheduleTemplate {
  id: string;
  name: string;
  items: Omit<ScheduleItem, "id" | "pausedDates">[];
}

export interface ScheduleStore {
  days: Record<string, ScheduleItem[]>;
  recurring: ScheduleItem[];
  templates: ScheduleTemplate[];
}

export interface MasterplanResource {
  label: string;
  url: string;
}

export interface MasterplanTask {
  id: string;
  title: string;
  scheduled: number;
  emoji?: string;
  resources?: MasterplanResource[];
  /** Per-item start date (YYYY-MM-DD). Falls back to settings.startDate. */
  startDate?: string;
  /** Number of active days for this item. Falls back to settings.goalDays. */
  days?: number;
  /** Default time-of-day for this item (HH:MM). Used in Daily Tracker. */
  startTime?: string;
}

export interface MasterplanSettings {
  goalDays: number;
  startDate: string;
  dailyTargetHours: number;
  pomodoro: boolean;
  focusMin: number;
  breakMin: number;
}

export interface MasterplanState {
  tasks: MasterplanTask[];
  settings: MasterplanSettings;
  history: Record<string, Record<string, number>>;
  notes: Record<string, string>;
  plan: Record<string, Record<string, number>>;
  /** Per-day time overrides: times[date][taskId] = "HH:MM". */
  times?: Record<string, Record<string, string>>;
}

export type BudgetKind = "expense" | "income" | "savings" | "borrowed" | "lent";
export interface BudgetEntry {
  id: string;
  date: string; // YYYY-MM-DD
  kind: BudgetKind;
  amount: number;
  category: string;
  note?: string;
  createdAt: number;
  // Loan-specific
  counterparty?: string; // person's name for borrowed/lent
  settled?: boolean;     // true when repaid
  settledDate?: string;  // YYYY-MM-DD when settled
}
export interface BudgetState {
  entries: BudgetEntry[];
  categories: string[];
  categoryEmojis?: Record<string, string>;
  monthlyBudget: number;
  savingsGoal: number;
  currency?: string;
  quickChips?: { label: string; amount: number; category: string; emoji: string }[];
}



export type VaultKind = "note" | "task" | "project" | "goal" | "money" | "other";
export interface VaultItem {
  id: string;
  kind: VaultKind;
  title: string;
  body?: string;
  done?: boolean;
  amount?: number;
  dueDate?: string; // YYYY-MM-DD
  tags?: string[];
  createdAt: number;
}
