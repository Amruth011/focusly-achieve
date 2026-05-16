import { useRef } from "react";
import { sections, SectionId } from "@/lib/sections";
import { cn } from "@/lib/utils";
import { Sparkles, Moon, Sun, Download, Upload, Keyboard } from "lucide-react";
import { useTheme } from "@/lib/theme";
import { useStore } from "@/lib/store";
import { exportBackupJson, parseBackupJson } from "@/lib/exportData";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { toast } from "@/hooks/use-toast";

interface Props {
  active: SectionId;
  onChange: (s: SectionId) => void;
}

export function Sidebar({ active, onChange }: Props) {
  const { theme, toggle } = useTheme();
  const { tasks, setTasks, notes, setNotes, projects, setProjects, wishes, setWishes, keyNotes, setKeyNotes, dailyLogs, setDailyLogs, trackers, setTrackers } = useStore();
  const fileRef = useRef<HTMLInputElement>(null);

  const exportAll = () => exportBackupJson({ tasks, notes, projects, wishes, keyNotes, dailyLogs, trackers });

  const onImportClick = () => fileRef.current?.click();
  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]; if (!f) return;
    const text = await f.text();
    const data = parseBackupJson(text);
    e.target.value = "";
    if (!data) { toast({ title: "Import failed", description: "That doesn't look like a Focusly backup." }); return; }
    if (!confirm("Replace your current data with this backup? This cannot be undone.")) return;
    setTasks(data.tasks || []); setNotes(data.notes || []); setProjects(data.projects || []);
    setWishes(data.wishes || []); setKeyNotes(data.keyNotes || []); setDailyLogs(data.dailyLogs || []);
    setTrackers(data.trackers || []);
    toast({ title: "Backup restored", description: `${data.tasks?.length || 0} tasks, ${data.notes?.length || 0} notes, ${data.dailyLogs?.length || 0} logs, ${data.trackers?.length || 0} trackers loaded.` });
  };

  return (
    <>
      {/* Desktop sidebar */}
      <aside className="hidden md:flex fixed inset-y-0 left-0 w-[220px] flex-col bg-sidebar border-r border-sidebar-border p-5 z-30">
        <div className="flex items-center gap-2 mb-10 px-2">
          <div className="w-9 h-9 rounded-2xl bg-gradient-to-br from-primary to-secondary flex items-center justify-center shadow-soft">
            <Sparkles className="w-5 h-5 text-primary-foreground" />
          </div>
          <div>
            <h1 className="font-serif text-xl leading-none">Focusly — Your calm space</h1>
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
                  "flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium duration-150 ease-in-out transition-all",
                  isActive
                    ? "bg-[hsl(var(--nav-active-bg))] text-[hsl(var(--nav-active-fg))]"
                    : "text-sidebar-foreground/70 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground"
                )}
              >
                <Icon className="w-4 h-4" />
                {s.label}
              </button>
            );
          })}
        </nav>
        <div className="mt-auto space-y-2">
          <div className="flex items-center gap-1 px-1">
            <Tooltip>
              <TooltipTrigger asChild>
                <button onClick={toggle} className="p-2 rounded-xl hover:bg-sidebar-accent/60 transition-all duration-150 text-sidebar-foreground/80" aria-label="Toggle theme">
                  {theme === "dark" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                </button>
              </TooltipTrigger>
              <TooltipContent side="top">{theme === "dark" ? "Light mode" : "Dark mode"}</TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <button onClick={exportAll} className="p-2 rounded-xl hover:bg-sidebar-accent/60 transition-all duration-150 text-sidebar-foreground/80" aria-label="Export backup">
                  <Download className="w-4 h-4" />
                </button>
              </TooltipTrigger>
              <TooltipContent side="top">Export full backup (.json)</TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <button onClick={onImportClick} className="p-2 rounded-xl hover:bg-sidebar-accent/60 transition-all duration-150 text-sidebar-foreground/80" aria-label="Import backup">
                  <Upload className="w-4 h-4" />
                </button>
              </TooltipTrigger>
              <TooltipContent side="top">Restore from backup</TooltipContent>
            </Tooltip>
            <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={onFile} />
            <Tooltip>
              <TooltipTrigger asChild>
                <button className="p-2 rounded-xl hover:bg-sidebar-accent/60 transition-all duration-150 text-sidebar-foreground/80" aria-label="Shortcuts">
                  <Keyboard className="w-4 h-4" />
                </button>
              </TooltipTrigger>
              <TooltipContent side="top" className="text-xs">
                <div className="space-y-1">
                  <div><kbd className="font-mono">⌘K</kbd> Search</div>
                  <div><kbd className="font-mono">N</kbd> New task</div>
                  <div><kbd className="font-mono">Esc</kbd> Close modal</div>
                </div>
              </TooltipContent>
            </Tooltip>
          </div>
          <div className="text-[11px] text-muted-foreground px-2">
            ⌘K search · N new · Esc close
          </div>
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
                "flex flex-col items-center gap-0.5 flex-1 py-1.5 rounded-xl transition-all duration-150",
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
