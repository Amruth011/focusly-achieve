import { sections, SectionId } from "@/lib/sections";
import { cn } from "@/lib/utils";
import { Sparkles } from "lucide-react";

interface Props {
  active: SectionId;
  onChange: (s: SectionId) => void;
}

export function Sidebar({ active, onChange }: Props) {
  return (
    <>
      {/* Desktop sidebar */}
      <aside className="hidden md:flex fixed inset-y-0 left-0 w-[220px] flex-col bg-sidebar border-r border-sidebar-border p-5 z-30">
        <div className="flex items-center gap-2 mb-10 px-2">
          <div className="w-9 h-9 rounded-2xl bg-gradient-to-br from-primary to-secondary flex items-center justify-center shadow-soft">
            <Sparkles className="w-5 h-5 text-primary-foreground" />
          </div>
          <div>
            <h1 className="font-serif text-xl leading-none">Focusly</h1>
            <p className="text-[11px] text-muted-foreground mt-0.5">your calm space</p>
          </div>
        </div>
        <nav className="flex flex-col gap-1">
          {sections.map((s) => {
            const Icon = s.icon;
            const isActive = active === s.id;
            return (
              <button
                key={s.id}
                onClick={() => onChange(s.id)}
                className={cn(
                  "flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-soft",
                  isActive
                    ? "bg-sidebar-accent text-sidebar-accent-foreground"
                    : "text-sidebar-foreground/70 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground"
                )}
              >
                <Icon className="w-4 h-4" />
                {s.label}
              </button>
            );
          })}
        </nav>
        <div className="mt-auto text-[11px] text-muted-foreground px-2">
          Tip: ⌘K to search anything
        </div>
      </aside>

      {/* Mobile bottom nav */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 bg-sidebar border-t border-sidebar-border z-30 flex justify-around py-2 px-1">
        {sections.map((s) => {
          const Icon = s.icon;
          const isActive = active === s.id;
          return (
            <button
              key={s.id}
              onClick={() => onChange(s.id)}
              className={cn(
                "flex flex-col items-center gap-0.5 flex-1 py-1.5 rounded-xl transition-soft",
                isActive ? "text-primary" : "text-muted-foreground"
              )}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[10px] font-medium">{s.label}</span>
            </button>
          );
        })}
      </nav>
    </>
  );
}
