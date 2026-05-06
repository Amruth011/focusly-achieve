import { Home, CheckSquare, StickyNote, FolderKanban, Heart, Pin, LucideIcon } from "lucide-react";

export type SectionId = "home" | "tasks" | "notes" | "projects" | "wishlist" | "keynotes";

export const sections: { id: SectionId; label: string; icon: LucideIcon }[] = [
  { id: "home", label: "Home", icon: Home },
  { id: "tasks", label: "Tasks", icon: CheckSquare },
  { id: "notes", label: "Notes", icon: StickyNote },
  { id: "projects", label: "Projects", icon: FolderKanban },
  { id: "wishlist", label: "Wishlist", icon: Heart },
  { id: "keynotes", label: "Key Notes", icon: Pin },
];

export const sectionTitles: Record<SectionId, string> = {
  home: "Home",
  tasks: "Tasks",
  notes: "Notes",
  projects: "Projects",
  wishlist: "Wishlist",
  keynotes: "Key Notes",
};
