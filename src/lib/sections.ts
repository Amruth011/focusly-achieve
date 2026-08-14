import { Home, CheckSquare, StickyNote, FolderKanban, Target as GoalIcon, Pin, Timer, BookOpen, Target, CalendarClock, Wallet, Lock, LayoutGrid, LucideIcon } from "lucide-react";

export type SectionId = "home" | "tasks" | "focus" | "daily" | "trackers" | "schedule" | "tracker" | "notes" | "projects" | "wishlist" | "keynotes" | "budget" | "vault" | "widgets";


export const sections: { id: SectionId; label: string; icon: LucideIcon }[] = [
  { id: "home", label: "Home", icon: Home },
  { id: "tasks", label: "Tasks", icon: CheckSquare },
  { id: "tracker", label: "Tracker", icon: Target },
  { id: "notes", label: "Notes", icon: StickyNote },
  { id: "projects", label: "Projects", icon: FolderKanban },
  { id: "focus", label: "Focus", icon: Timer },
  { id: "wishlist", label: "Goals", icon: GoalIcon },
  { id: "keynotes", label: "Pinned", icon: Pin },
  { id: "budget", label: "Budget", icon: Wallet },
  { id: "widgets", label: "Widgets", icon: LayoutGrid },
  { id: "vault", label: "Vault", icon: Lock },
];

export const moreSections: { id: SectionId; label: string; icon: LucideIcon }[] = [
  { id: "daily", label: "Daily Log", icon: BookOpen },
];

export const sectionTitles: Record<SectionId, string> = {
  home: "Home",
  tasks: "Tasks",
  focus: "Focus",
  daily: "Daily Log",
  trackers: "Trackers",
  schedule: "Daily Tracker",
  tracker: "Tracker",
  notes: "Notes",
  projects: "Projects",
  wishlist: "Goals",
  keynotes: "Pinned",
  budget: "Budget",
  vault: "Vault",
  widgets: "Screen Widgets",
};

