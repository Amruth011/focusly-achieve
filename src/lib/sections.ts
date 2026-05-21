import { Home, CheckSquare, StickyNote, FolderKanban, Target as GoalIcon, Pin, Timer, BookOpen, Target, CalendarClock, LucideIcon } from "lucide-react";

export type SectionId = "home" | "tasks" | "focus" | "daily" | "trackers" | "schedule" | "notes" | "projects" | "wishlist" | "keynotes";

export const sections: { id: SectionId; label: string; icon: LucideIcon }[] = [
  { id: "home", label: "Home", icon: Home },
  { id: "tasks", label: "Tasks", icon: CheckSquare },
  { id: "focus", label: "Focus", icon: Timer },
  { id: "daily", label: "Daily Log", icon: BookOpen },
  { id: "trackers", label: "Trackers", icon: Target },
  { id: "schedule", label: "Daily Tracker", icon: CalendarClock },
  { id: "notes", label: "Notes", icon: StickyNote },
  { id: "projects", label: "Projects", icon: FolderKanban },
  { id: "wishlist", label: "Goals", icon: GoalIcon },
  { id: "keynotes", label: "Key Notes", icon: Pin },
];

export const sectionTitles: Record<SectionId, string> = {
  home: "Home",
  tasks: "Tasks",
  focus: "Focus",
  daily: "Daily Log",
  trackers: "Trackers",
  schedule: "Daily Tracker",
  notes: "Notes",
  projects: "Projects",
  wishlist: "Goals",
  keynotes: "Key Notes",
};
