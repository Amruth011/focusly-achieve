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
  status: TaskStatus;
  projectId?: string;
  createdAt: number;
  subtasks?: Subtask[];
  tags?: string[];
  completedAt?: number;
}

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
