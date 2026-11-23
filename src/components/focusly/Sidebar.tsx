import { Button } from "@/components/ui/button";
import { useRef, useState } from "react";
import { useVaultMove } from "@/lib/vaultMove";
import { sections, moreSections, SectionId } from "@/lib/sections";
import { cn } from "@/lib/utils";
import { Sparkles, Moon, Sun, Download, Upload, Keyboard, ChevronDown } from "lucide-react";
import { useTheme } from "@/lib/theme";
import { useStore } from "@/lib/store";
import { exportBackupJson, parseBackupJson } from "@/lib/exportData";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { toast } from "@/hooks/use-toast";
import { playPop, playTick, unlockAudio } from "@/lib/sounds";

const navClick = (s: SectionId, onChange: (s: SectionId) => void) => {
  unlockAudio(); playPop(); onChange(s);
};

interface Props {
  active: SectionId;
  onChange: (s: SectionId) => void;
}

export function Sidebar({ active, onChange }: Props) {
  const { theme, toggle } = useTheme();
  const { tasks, setTasks, notes, setNotes, projects, setProjects, wishes, setWishes, keyNotes, setKeyNotes, dailyLogs, setDailyLogs, trackers, setTrackers, masterplan, setMasterplan, budget, setBudget } = useStore();
  const fileRef = useRef<HTMLInputElement>(null);
  const { dropPending } = useVaultMove();
  const [dragOverVault, setDragOverVault] = useState(false);

  const exportAll = () => exportBackupJson({ tasks, notes, projects, wishes, keyNotes, dailyLogs, trackers, masterplan, budget });

  const onImportClick = () => fileRef.current?.click();
  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]; if (!f) return;
    const text = await f.text();
    const data = parseBackupJson(text);
    e.target.value = "";
    if (!data) { toast({ title: "Import failed", description: "That doesn't look like a Focusly Achieve backup." }); return; }
    if (!confirm("Replace your current data with this backup? This cannot be undone.")) return;
    setTasks(data.tasks || []); setNotes(data.notes || []); setProjects(data.projects || []);
    setWishes(data.wishes || []); setKeyNotes(data.keyNotes || []); setDailyLogs(data.dailyLogs || []);
    setTrackers(data.trackers || []);
    if (data.masterplan) setMasterplan(data.masterplan);
    if (data.budget && Array.isArray(data.budget.entries)) setBudget(data.budget);
    toast({ title: "Backup restored", description: `${data.tasks?.length || 0} tasks, ${data.notes?.length || 0} notes, ${data.dailyLogs?.length || 0} logs, ${data.trackers?.length || 0} trackers loaded.` });
  };

  return (
    <>
      {/* Desktop sidebar */}
      <aside className="hidden md:flex fixed inset-y-0 left-0 w-[240px] flex-col bg-sidebar border-r border-sidebar-border p-4 z-30">
        <div className="flex items-center gap-3 mb-6 px-2 shrink-0">
          <div className="w-9 h-9 shrink-0 rounded-lg bg-primary flex items-center justify-center shadow-soft">
            <Sparkles className="w-5 h-5 text-primary-foreground" />
          </div>
          <div>
            <h1 className="font-serif text-lg leading-tight">Focusly Achieve</h1>
            <p className="text-[11px] text-muted-foreground mt-0.5">your calm space</p>
          </div>
        </div>
        <nav aria-label="Main navigation" className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto scrollbar-thin pr-1 pb-4">
          {sections.map((s) => {
            const Icon = s.icon;
            const isActive = active === s.id;
            const isVault = s.id === "vault";
            return (
              <Button variant="ghost"
                key={s.id}
                aria-current={isActive ? "page" : undefined}
                onClick={() => navClick(s.id, onChange)}
                onDragOver={isVault ? (e) => { e.preventDefault(); setDragOverVault(true); } : undefined}
                onDragLeave={isVault ? () => setDragOverVault(false) : undefined}
                onDrop={isVault ? (e) => { e.preventDefault(); setDragOverVault(false); dropPending(); } : undefined}
                className={cn(
                  "h-auto justify-start whitespace-normal flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium duration-150 ease-in-out transition-all",
                  isActive
                    ? "bg-sidebar-accent text-sidebar-accent-foreground"
                    : "text-sidebar-foreground/70 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground",
                  isVault && dragOverVault && "ring-2 ring-primary bg-sidebar-accent/60 text-sidebar-foreground",
                )}
              >
                <Icon className="w-4 h-4" />
                {s.label}
              </Button>
            );
          })}


          <Collapsible defaultOpen={moreSections.some(m => m.id === active)} className="mt-2">
            <CollapsibleTrigger className="w-full flex items-center justify-between gap-3 px-3 py-2 rounded-xl text-xs uppercase tracking-wider text-sidebar-foreground/50 hover:text-sidebar-foreground transition-all group">
              <span>More</span>
              <ChevronDown className="w-3.5 h-3.5 transition-transform group-data-[state=open]:rotate-180" />
            </CollapsibleTrigger>
            <CollapsibleContent className="flex flex-col gap-1 mt-1">
              {moreSections.map((s) => {
                const Icon = s.icon;
                const isActive = active === s.id;
                return (
                  <Button variant="ghost"
                    key={s.id}
                    onClick={() => navClick(s.id, onChange)}
                    className={cn(
                      "h-auto justify-start whitespace-normal flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium duration-150 ease-in-out transition-all",
                      isActive
                        ? "bg-sidebar-accent text-sidebar-accent-foreground"
                        : "text-sidebar-foreground/70 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground"
                    )}
                  >
                    <Icon className="w-4 h-4" />
                    {s.label}
                  </Button>
                );
              })}
            </CollapsibleContent>
          </Collapsible>
        </nav>
        <div className="shrink-0 space-y-2 pt-3 border-t border-sidebar-border">
          <div className="flex items-center gap-1 px-1">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" onClick={() => { unlockAudio(); playTick(); toggle(); }} size="icon" className="h-9 w-9 p-2 rounded-lg hover:bg-sidebar-accent/60 transition-all duration-150 text-sidebar-foreground/80" aria-label="Toggle theme">
                  {theme === "dark" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                </Button>
              </TooltipTrigger>
              <TooltipContent side="top">{theme === "dark" ? "Light mode" : "Dark mode"}</TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" onClick={() => { unlockAudio(); playTick(); exportAll(); }} size="icon" className="h-9 w-9 p-2 rounded-lg hover:bg-sidebar-accent/60 transition-all duration-150 text-sidebar-foreground/80" aria-label="Export backup">
                  <Download className="w-4 h-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="top">Export full backup (.json)</TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" onClick={() => { unlockAudio(); playTick(); onImportClick(); }} size="icon" className="h-9 w-9 p-2 rounded-lg hover:bg-sidebar-accent/60 transition-all duration-150 text-sidebar-foreground/80" aria-label="Import backup">
                  <Upload className="w-4 h-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="top">Restore from backup</TooltipContent>
            </Tooltip>
            <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={onFile} />
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" size="icon" className="h-9 w-9 p-2 rounded-lg hover:bg-sidebar-accent/60 transition-all duration-150 text-sidebar-foreground/80" aria-label="Shortcuts">
                  <Keyboard className="w-4 h-4" />
                </Button>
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
          <div className="text-[10px] text-muted-foreground/80 px-2 pt-1 border-t border-sidebar-border/60 mt-2">
            Made by <span className="font-medium text-foreground/80">Amruth</span> — founder of Lumina &amp; Huntboard
          </div>
        </div>
      </aside>

      {/* Mobile bottom nav */}
      <nav aria-label="Main navigation" className="md:hidden fixed bottom-0 inset-x-0 bg-sidebar border-t border-sidebar-border z-30 flex gap-1 overflow-x-auto scrollbar-thin pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] px-2">
        {[...sections, ...moreSections].map((s) => {
          const Icon = s.icon;
          const isActive = active === s.id;
          return (
            <Button variant="ghost"
              key={s.id}
              aria-current={isActive ? "page" : undefined}
              onClick={() => navClick(s.id, onChange)}
              className={cn(
                "h-auto min-w-[64px] shrink-0 px-2 flex flex-col items-center gap-1 py-2 rounded-lg transition-all duration-150",
                isActive ? "text-primary" : "text-muted-foreground"
              )}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[10px] font-medium">{s.label}</span>
            </Button>
          );
        })}
      </nav>
    </>
  );
}
