import { Home, CheckSquare, StickyNote, FolderKanban, Target as GoalIcon, Pin, Timer, BookOpen, Target, CalendarClock, LucideIcon } from "lucide-react";

export type SectionId = "home" | "tasks" | "focus" | "daily" | "trackers" | "schedule" | "tracker" | "notes" | "projects" | "wishlist" | "keynotes";

export const sections: { id: SectionId; label: string; icon: LucideIcon }[] = [
  { id: "home", label: "Home", icon: Home },
  { id: "tasks", label: "Tasks", icon: CheckSquare },
  { id: "focus", label: "Focus", icon: Timer },
  { id: "tracker", label: "Tracker", icon: Target },
  { id: "notes", label: "Notes", icon: StickyNote },
  { id: "projects", label: "Projects", icon: FolderKanban },
  { id: "keynotes", label: "Pinned", icon: Pin },
];

export const moreSections: { id: SectionId; label: string; icon: LucideIcon }[] = [
  { id: "daily", label: "Daily Log", icon: BookOpen },
  { id: "wishlist", label: "Wishlist", icon: GoalIcon },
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
  wishlist: "Wishlist",
  keynotes: "Pinned",
};
