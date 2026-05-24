import { CheckSquare, StickyNote, FolderKanban, Heart, Pin, BookOpen, Target, CalendarClock, LucideIcon, Sparkles } from "lucide-react";

type Variant = "tasks" | "notes" | "projects" | "wishlist" | "keynotes" | "daily" | "trackers" | "schedule" | "generic";

interface Props {
  message?: string;
  variant?: Variant;
  hint?: string;
}

const PRESETS: Record<Variant, { icon: LucideIcon; title: string; hint: string; tint: string }> = {
  tasks:     { icon: CheckSquare,  title: "A clear mind starts here.",     hint: "Press N or tap + to add your first task.",     tint: "hsl(var(--note-3))" },
  notes:     { icon: StickyNote,   title: "Capture a thought.",            hint: "Tiny ideas grow into big ones — start writing.", tint: "hsl(var(--note-2))" },
  projects:  { icon: FolderKanban, title: "Build something meaningful.",   hint: "Group related tasks under a project.",          tint: "hsl(var(--note-4))" },
  wishlist:  { icon: Target,       title: "Set a goal worth chasing.",     hint: "Define a target and a deadline — make it real.", tint: "hsl(var(--note-5))" },
  keynotes:  { icon: StickyNote,   title: "Pin your most important thought for today.", hint: "Tap + to capture what matters most.", tint: "hsl(var(--note-2))" },
  daily:     { icon: BookOpen,     title: "How was today?",                hint: "Add a quick log to track your days.",           tint: "hsl(var(--note-1))" },
  trackers:  { icon: Target,       title: "Show up for yourself.",         hint: "Set a small daily target — and stack streaks.", tint: "hsl(var(--note-3))" },
  schedule:  { icon: CalendarClock,title: "Design your day.",              hint: "Tap a time slot to add your first item.",       tint: "hsl(var(--note-4))" },
  generic:   { icon: Sparkles,     title: "Nothing here yet.",             hint: "Add your first one.",                            tint: "hsl(var(--note-2))" },
};

export function EmptyState({ message, variant = "generic", hint }: Props) {
  const preset = PRESETS[variant];
  const Icon = preset.icon;
  const title = message ?? preset.title;
  const sub = hint ?? preset.hint;

  return (
    <div className="flex flex-col items-center justify-center py-16 text-center animate-fade-in">
      <div
        className="relative w-24 h-24 mb-5 rounded-3xl flex items-center justify-center shadow-soft"
        style={{ background: `linear-gradient(135deg, ${preset.tint}, hsl(var(--accent) / 0.6))` }}
      >
        <Icon className="w-10 h-10 text-foreground/70" strokeWidth={1.5} />
        <Sparkles className="absolute -top-1.5 -right-1.5 w-4 h-4 text-foreground/40 animate-pulse" />
      </div>
      <p className="font-serif text-lg text-foreground/90">{title}</p>
      <p className="text-sm text-muted-foreground mt-1 max-w-xs">{sub}</p>
    </div>
  );
}
