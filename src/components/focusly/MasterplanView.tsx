import { useEffect, useMemo, useState } from "react";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Progress } from "@/components/ui/progress";
import { Slider } from "@/components/ui/slider";
import { toast } from "@/hooks/use-toast";
import { useStore } from "@/lib/store";
import { uid } from "@/lib/storage";
import { cn } from "@/lib/utils";
import type { MasterplanTask, MasterplanState } from "@/lib/types";
import {
  Sparkles, CalendarRange, BarChart3, Plus, Trash2, Pencil, BookOpen,
  Clock3, Flame, Upload, Download, CheckCircle2, Settings2,
} from "lucide-react";

const quarter = (value: number) => Math.round(value * 4) / 4;
const clampHours = (value: number) => Math.max(0, Math.min(24, quarter(value)));
const pad = (n: number) => String(n).padStart(2, "0");
const dateKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const addDays = (d: Date, days: number) => {
  const next = new Date(d);
  next.setDate(next.getDate() + days);
  return next;
};
const parseDate = (value: string) => new Date(`${value}T00:00:00`);
const formatHours = (value: number) => `${Number.isInteger(value) ? value : value.toFixed(2).replace(/0$/, "")}`.replace(/\.0$/, "");
const shortDay = (date: string) => parseDate(date).toLocaleDateString(undefined, { weekday: "short" });
const shortMonthDay = (date: string) => parseDate(date).toLocaleDateString(undefined, { month: "short", day: "numeric" });

const EMOJI_OPTIONS = ["📚", "✨", "🎯", "🧠", "🚀", "🎨", "🗄️", "⚙️", "🤖", "📊", "💼", "🧩", "🎤", "🧪", "📝"];

const emptyDraft = { title: "", emoji: "📚", scheduled: 1, resourcesText: "", startDate: "", days: 0, startTime: "" };

function taskWindow(state: MasterplanState, task: MasterplanTask): string[] {
  const start = parseDate(task.startDate || state.settings.startDate);
  const days = Math.max(1, task.days ?? state.settings.goalDays);
  return Array.from({ length: days }, (_, i) => dateKey(addDays(start, i)));
}

function taskActiveOn(state: MasterplanState, task: MasterplanTask, date: string): boolean {
  const start = task.startDate || state.settings.startDate;
  const days = Math.max(1, task.days ?? state.settings.goalDays);
  const end = dateKey(addDays(parseDate(start), days - 1));
  return date >= start && date <= end;
}

function getSprintDates(state: MasterplanState) {
  const starts: string[] = [state.settings.startDate];
  const ends: string[] = [dateKey(addDays(parseDate(state.settings.startDate), state.settings.goalDays - 1))];
  for (const t of state.tasks) {
    const s = t.startDate || state.settings.startDate;
    const d = Math.max(1, t.days ?? state.settings.goalDays);
    starts.push(s);
    ends.push(dateKey(addDays(parseDate(s), d - 1)));
  }
  const minStart = starts.sort()[0];
  const maxEnd = ends.sort()[ends.length - 1];
  const startD = parseDate(minStart);
  const endD = parseDate(maxEnd);
  const len = Math.round((endD.getTime() - startD.getTime()) / 86400000) + 1;
  return Array.from({ length: Math.max(1, len) }, (_, i) => dateKey(addDays(startD, i)));
}

function getTaskTime(state: MasterplanState, date: string, task: MasterplanTask): string | undefined {
  return state.times?.[date]?.[task.id] ?? task.startTime;
}
function getPlannedHours(state: MasterplanState, date: string, task: MasterplanTask) {
  if (!taskActiveOn(state, task, date)) return 0;
  return state.plan[date]?.[task.id] ?? task.scheduled;
}


function parseResources(resourcesText: string) {
  return resourcesText
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [label, url] = line.split("|").map((part) => part.trim());
      return label && url ? { label, url } : null;
    })
    .filter((item): item is NonNullable<typeof item> => Boolean(item));
}

function exportJson(filename: string, payload: unknown) {
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const href = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = href;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
}

type Props = { newTick?: number };

export function MasterplanView({ newTick = 0 }: Props) {
  const { masterplan, setMasterplan } = useStore();
  const [taskDialogOpen, setTaskDialogOpen] = useState(false);
  const [importDialogOpen, setImportDialogOpen] = useState(false);
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [draft, setDraft] = useState(emptyDraft);
  const [importValue, setImportValue] = useState("");

  useEffect(() => {
    if (newTick <= 0) return;
    setEditingTaskId(null);
    setDraft(emptyDraft);
    setTaskDialogOpen(true);
  }, [newTick]);

  const sprintDates = useMemo(() => getSprintDates(masterplan), [masterplan]);
  const today = dateKey(new Date());
  const todayIsInSprint = sprintDates.includes(today);
  const activeToday = todayIsInSprint ? today : sprintDates[0] ?? today;

  const todayPlan = useMemo(() => {
    return masterplan.tasks
      .map((task) => {
        const planned = getPlannedHours(masterplan, activeToday, task);
        const logged = masterplan.history[activeToday]?.[task.id] ?? 0;
        return { ...task, planned, logged };
      })
      .filter((task) => task.planned > 0)
      .sort((a, b) => b.planned - a.planned || a.title.localeCompare(b.title));
  }, [masterplan, activeToday]);

  const todayLogged = todayPlan.reduce((sum, task) => sum + task.logged, 0);
  const todayPlanned = todayPlan.reduce((sum, task) => sum + task.planned, 0);
  const scheduleHours = masterplan.tasks.reduce((sum, task) => sum + task.scheduled, 0);

  const stats = useMemo(() => {
    const totalsByDate = sprintDates.map((date) => {
      const logged = Object.values(masterplan.history[date] ?? {}).reduce((sum, hours) => sum + hours, 0);
      return { date, logged };
    });
    const sprintLogged = totalsByDate.reduce((sum, day) => sum + day.logged, 0);
    const plannedSprint = sprintDates.reduce((sum, date) => {
      return sum + masterplan.tasks.reduce((taskSum, task) => taskSum + getPlannedHours(masterplan, date, task), 0);
    }, 0);
    const streak = [...totalsByDate].reverse().reduce((count, day) => {
      if (day.logged >= masterplan.settings.dailyTargetHours) return count + 1;
      return count === 0 && day.date === activeToday ? 0 : count;
    }, 0);
    const byTask = masterplan.tasks.map((task) => {
      const logged = sprintDates.reduce((sum, date) => sum + (masterplan.history[date]?.[task.id] ?? 0), 0);
      const planned = sprintDates.reduce((sum, date) => sum + getPlannedHours(masterplan, date, task), 0);
      return { ...task, logged, planned };
    });
    return { totalsByDate, sprintLogged, plannedSprint, streak, byTask };
  }, [masterplan, sprintDates, activeToday]);

  const updateMasterplan = (updater: (state: MasterplanState) => MasterplanState) => setMasterplan((current) => updater(current));

  const openEditTask = (task: MasterplanTask) => {
    setEditingTaskId(task.id);
    setDraft({
      title: task.title,
      emoji: task.emoji || "📚",
      scheduled: task.scheduled,
      resourcesText: (task.resources ?? []).map((resource) => `${resource.label} | ${resource.url}`).join("\n"),
      startDate: task.startDate ?? "",
      days: task.days ?? 0,
      startTime: task.startTime ?? "",
    });
    setTaskDialogOpen(true);
  };

  const saveTask = () => {
    const title = draft.title.trim();
    if (!title) {
      toast({ title: "Title required", description: "Add a skill or track title first." });
      return;
    }

    const nextTask: MasterplanTask = {
      id: editingTaskId ?? uid(),
      title,
      emoji: draft.emoji.trim() || "📚",
      scheduled: clampHours(draft.scheduled),
      resources: parseResources(draft.resourcesText),
      startDate: draft.startDate || undefined,
      days: draft.days && draft.days > 0 ? Math.floor(draft.days) : undefined,
      startTime: /^\d{2}:\d{2}$/.test(draft.startTime) ? draft.startTime : undefined,
    };

    updateMasterplan((state) => ({
      ...state,
      tasks: editingTaskId
        ? state.tasks.map((task) => (task.id === editingTaskId ? nextTask : task))
        : [...state.tasks, nextTask],
    }));

    setTaskDialogOpen(false);
    setEditingTaskId(null);
    setDraft(emptyDraft);
  };

  const removeTask = (taskId: string) => {
    updateMasterplan((state) => ({
      ...state,
      tasks: state.tasks.filter((task) => task.id !== taskId),
      history: Object.fromEntries(
        Object.entries(state.history).map(([date, values]) => [date, Object.fromEntries(Object.entries(values).filter(([id]) => id !== taskId))]),
      ),
      plan: Object.fromEntries(
        Object.entries(state.plan).map(([date, values]) => [date, Object.fromEntries(Object.entries(values).filter(([id]) => id !== taskId))]),
      ),
    }));
  };

  const setLoggedHours = (date: string, taskId: string, hours: number) => {
    updateMasterplan((state) => ({
      ...state,
      history: {
        ...state.history,
        [date]: {
          ...(state.history[date] ?? {}),
          [taskId]: clampHours(hours),
        },
      },
    }));
  };

  const setPlanHours = (date: string, taskId: string, raw: string) => {
    updateMasterplan((state) => {
      const nextDay = { ...(state.plan[date] ?? {}) };
      const trimmed = raw.trim();
      if (trimmed === "") {
        delete nextDay[taskId];
      } else {
        const parsed = Number(trimmed);
        if (Number.isNaN(parsed)) return state;
        nextDay[taskId] = clampHours(parsed);
      }
      const nextPlan = { ...state.plan };
      if (Object.keys(nextDay).length === 0) delete nextPlan[date];
      else nextPlan[date] = nextDay;
      return { ...state, plan: nextPlan };
    });
  };

  const setPlanTime = (date: string, taskId: string, raw: string) => {
    updateMasterplan((state) => {
      const times = { ...(state.times ?? {}) };
      const day = { ...(times[date] ?? {}) };
      if (!/^\d{2}:\d{2}$/.test(raw)) {
        delete day[taskId];
      } else {
        day[taskId] = raw;
      }
      if (Object.keys(day).length === 0) delete times[date];
      else times[date] = day;
      return { ...state, times };
    });
  };

  const applyImportedJson = () => {
    try {
      const parsed = JSON.parse(importValue);
      if (!Array.isArray(parsed.tasks) || !parsed.settings) {
        throw new Error("Missing tasks/settings");
      }
      const nextState: MasterplanState = {
        tasks: parsed.tasks.map((task: any) => ({
          id: String(task.id ?? uid()),
          title: String(task.title ?? "Untitled"),
          scheduled: clampHours(Number(task.scheduled ?? 0)),
          emoji: typeof task.emoji === "string" ? task.emoji : "📚",
          resources: Array.isArray(task.resources)
            ? task.resources
                .filter((resource: any) => resource?.label && resource?.url)
                .map((resource: any) => ({ label: String(resource.label), url: String(resource.url) }))
            : [],
        })),
        settings: {
          goalDays: Math.max(1, Number(parsed.settings.goalDays ?? 30)),
          startDate: String(parsed.settings.startDate ?? masterplan.settings.startDate),
          dailyTargetHours: clampHours(Number(parsed.settings.dailyTargetHours ?? 12)),
          pomodoro: Boolean(parsed.settings.pomodoro),
          focusMin: Math.max(5, Number(parsed.settings.focusMin ?? 25)),
          breakMin: Math.max(1, Number(parsed.settings.breakMin ?? 5)),
        },
        history: parsed.history ?? {},
        notes: parsed.notes ?? {},
        plan: parsed.plan ?? {},
      };
      setMasterplan(nextState);
      setImportDialogOpen(false);
      setImportValue("");
      toast({ title: "Masterplan imported", description: `${nextState.tasks.length} items loaded.` });
    } catch {
      toast({ title: "Import failed", description: "Paste a valid Masterplan JSON object." });
    }
  };

  const todayNote = masterplan.notes[activeToday] ?? "";

  return (
    <div className="space-y-4">
      <div className="grid gap-4 xl:grid-cols-[1.3fr_0.7fr]">
        <Card className="rounded-3xl border-border/60 bg-card/65 p-6 backdrop-blur">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-2 rounded-full border border-border/60 bg-background/40 px-3 py-1 text-xs text-muted-foreground">
                <span className="h-2 w-2 rounded-full bg-primary" />
                Day {Math.min(masterplan.settings.goalDays, Math.max(1, sprintDates.indexOf(activeToday) + 1 || 1))} of {masterplan.settings.goalDays}
              </div>
              <div>
                <h2 className="font-serif text-3xl sm:text-4xl">Month Masterplan</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  A 30-day sprint board for skill, career, business, or life goals.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <Button variant="outline" className="rounded-2xl" onClick={() => exportJson(`focusly-masterplan-${activeToday}.json`, masterplan)}>
                <Download className="h-4 w-4" /> Export
              </Button>
              <Button variant="outline" className="rounded-2xl" onClick={() => setImportDialogOpen(true)}>
                <Upload className="h-4 w-4" /> Import JSON
              </Button>
              <Button className="rounded-2xl" onClick={() => { setEditingTaskId(null); setDraft(emptyDraft); setTaskDialogOpen(true); }}>
                <Plus className="h-4 w-4" /> Add item
              </Button>
            </div>
          </div>
        </Card>

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-1">
          <Card className="rounded-3xl border-border/60 bg-card/65 p-5 backdrop-blur">
            <div className="flex items-center gap-2 text-sm text-muted-foreground"><Clock3 className="h-4 w-4" /> Today</div>
            <div className="mt-3 flex items-end justify-between gap-3">
              <div>
                <div className="text-3xl font-semibold">{formatHours(todayLogged)}h</div>
                <p className="text-sm text-muted-foreground">of {formatHours(masterplan.settings.dailyTargetHours)}h target</p>
              </div>
              <div className="text-right text-sm text-muted-foreground">{todayPlan.length} items</div>
            </div>
            <Progress className="mt-4 h-2" value={Math.min(100, (todayLogged / Math.max(masterplan.settings.dailyTargetHours, 0.25)) * 100)} />
          </Card>

          <Card className="rounded-3xl border-border/60 bg-card/65 p-5 backdrop-blur">
            <div className="flex items-center gap-2 text-sm text-muted-foreground"><Flame className="h-4 w-4" /> Sprint</div>
            <div className="mt-3 flex items-end justify-between gap-3">
              <div>
                <div className="text-3xl font-semibold">{Math.round((stats.sprintLogged / Math.max(stats.plannedSprint || 1, 1)) * 100)}%</div>
                <p className="text-sm text-muted-foreground">{formatHours(stats.sprintLogged)}h logged / {formatHours(stats.plannedSprint)}h planned</p>
              </div>
              <div className="text-right text-sm text-muted-foreground">{stats.streak} day streak</div>
            </div>
            <Progress className="mt-4 h-2" value={Math.min(100, (stats.sprintLogged / Math.max(stats.plannedSprint || 1, 1)) * 100)} />
          </Card>
        </div>
      </div>

      <Tabs defaultValue="today" className="w-full">
        <TabsList className="mb-4 rounded-2xl bg-muted/60">
          <TabsTrigger value="today" className="gap-1.5 rounded-xl">
            <Sparkles className="h-3.5 w-3.5" /> Today
          </TabsTrigger>
          <TabsTrigger value="schedule" className="gap-1.5 rounded-xl">
            <CalendarRange className="h-3.5 w-3.5" /> Schedule
          </TabsTrigger>
          <TabsTrigger value="stats" className="gap-1.5 rounded-xl">
            <BarChart3 className="h-3.5 w-3.5" /> Stats
          </TabsTrigger>
        </TabsList>

        <TabsContent value="today" className="space-y-4">
          <Card className="rounded-3xl border-border/60 bg-card/65 p-6 backdrop-blur">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="font-serif text-2xl">Today&apos;s plan</h3>
                <p className="text-sm text-muted-foreground">{shortMonthDay(activeToday)} · {formatHours(todayPlanned)}h planned</p>
              </div>
              <div className="rounded-2xl border border-border/60 bg-background/40 px-4 py-2 text-right">
                <div className="text-xs text-muted-foreground">Logged</div>
                <div className="text-xl font-semibold">{formatHours(todayLogged)}h</div>
              </div>
            </div>

            <div className="mt-5 space-y-3">
              {todayPlan.length === 0 && (
                <div className="rounded-2xl border border-dashed border-border/70 px-4 py-8 text-center text-sm text-muted-foreground">
                  Add your first Masterplan item to start mapping the month.
                </div>
              )}

              {todayPlan.map((task) => {
                const progress = Math.min(100, (task.logged / Math.max(task.planned, 0.25)) * 100);
                return (
                  <div key={task.id} className="rounded-2xl border border-border/60 bg-background/40 p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex items-center gap-3">
                          <span className="text-2xl leading-none">{task.emoji || "📚"}</span>
                          <div>
                            <div className="font-medium">{task.title}</div>
                            <div className="text-xs text-muted-foreground">{formatHours(task.logged)}h / {formatHours(task.planned)}h</div>
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {(task.resources ?? []).slice(0, 2).map((resource) => (
                          <a
                            key={resource.url}
                            href={resource.url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 rounded-full border border-border/60 bg-background/40 px-3 py-1 text-xs text-muted-foreground transition-colors hover:text-foreground"
                          >
                            <BookOpen className="h-3.5 w-3.5" /> {resource.label}
                          </a>
                        ))}
                        <Button variant="outline" size="sm" className="rounded-xl" onClick={() => setLoggedHours(activeToday, task.id, Math.max(0, task.logged - 0.25))}>-15m</Button>
                        <Button variant="outline" size="sm" className="rounded-xl" onClick={() => setLoggedHours(activeToday, task.id, task.logged + 0.25)}>+15m</Button>
                        <Button size="sm" className="rounded-xl" onClick={() => setLoggedHours(activeToday, task.id, task.planned)}>
                          <CheckCircle2 className="h-4 w-4" /> Done
                        </Button>
                      </div>
                    </div>
                    <Progress className="mt-4 h-2" value={progress} />
                  </div>
                );
              })}
            </div>
          </Card>

          <Card className="rounded-3xl border-border/60 bg-card/65 p-6 backdrop-blur">
            <div className="mb-3 flex items-center gap-2 text-sm text-muted-foreground">
              <Settings2 className="h-4 w-4" /> Daily reflection
            </div>
            <Textarea
              value={todayNote}
              onChange={(event) => updateMasterplan((state) => ({ ...state, notes: { ...state.notes, [activeToday]: event.target.value } }))}
              placeholder="What mattered today?"
              className="min-h-[120px] rounded-2xl bg-background/40"
            />
          </Card>
        </TabsContent>

        <TabsContent value="schedule" className="space-y-4">
          <div className="grid gap-4 xl:grid-cols-[0.95fr_1.05fr]">
            <Card className="rounded-3xl border-border/60 bg-card/65 p-6 backdrop-blur">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="font-serif text-2xl">Masterplan settings</h3>
                  <p className="text-sm text-muted-foreground">Shape the sprint length, start date, and daily capacity.</p>
                </div>
              </div>

              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label>Start date</Label>
                  <Input
                    type="date"
                    value={masterplan.settings.startDate}
                    onChange={(event) => updateMasterplan((state) => ({ ...state, settings: { ...state.settings, startDate: event.target.value } }))}
                    className="rounded-2xl"
                  />
                </div>
                <div className="space-y-2">
                  <Label>Goal days</Label>
                  <Input
                    type="number"
                    min={1}
                    max={365}
                    value={masterplan.settings.goalDays}
                    onChange={(event) => updateMasterplan((state) => ({ ...state, settings: { ...state.settings, goalDays: Math.max(1, Number(event.target.value || 30)) } }))}
                    className="rounded-2xl"
                  />
                </div>
                <div className="space-y-2">
                  <Label>Daily target hours</Label>
                  <Input
                    type="number"
                    min={0}
                    step={0.25}
                    value={masterplan.settings.dailyTargetHours}
                    onChange={(event) => updateMasterplan((state) => ({ ...state, settings: { ...state.settings, dailyTargetHours: clampHours(Number(event.target.value || 0)) } }))}
                    className="rounded-2xl"
                  />
                </div>
                <div className="space-y-2">
                  <Label>Focus / break</Label>
                  <div className="grid grid-cols-2 gap-2">
                    <Input
                      type="number"
                      min={5}
                      value={masterplan.settings.focusMin}
                      onChange={(event) => updateMasterplan((state) => ({ ...state, settings: { ...state.settings, focusMin: Math.max(5, Number(event.target.value || 25)) } }))}
                      className="rounded-2xl"
                    />
                    <Input
                      type="number"
                      min={1}
                      value={masterplan.settings.breakMin}
                      onChange={(event) => updateMasterplan((state) => ({ ...state, settings: { ...state.settings, breakMin: Math.max(1, Number(event.target.value || 5)) } }))}
                      className="rounded-2xl"
                    />
                  </div>
                </div>
              </div>
            </Card>

            <Card className="rounded-3xl border-border/60 bg-card/65 p-6 backdrop-blur">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-serif text-2xl">Items</h3>
                  <p className="text-sm text-muted-foreground">Adjust the default daily hours for each thing you are tracking.</p>
                </div>
                <div className="rounded-2xl border border-border/60 bg-background/40 px-4 py-2 text-right">
                  <div className="text-xs text-muted-foreground">Default daily load</div>
                  <div className="text-xl font-semibold">{formatHours(scheduleHours)}h</div>
                </div>
              </div>

              <div className="mt-5 space-y-3">
                {masterplan.tasks.length === 0 && (
                  <div className="rounded-2xl border border-dashed border-border/70 px-4 py-8 text-center text-sm text-muted-foreground">
                    No items yet — add the tracks you want to push for this month.
                  </div>
                )}

                {masterplan.tasks.map((task) => (
                  <div key={task.id} className="rounded-2xl border border-border/60 bg-background/40 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="text-2xl leading-none">{task.emoji || "📚"}</span>
                        <div className="min-w-0">
                          <div className="truncate font-medium">{task.title}</div>
                          <div className="text-xs text-muted-foreground">{task.resources?.length ?? 0} resources</div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <Button variant="outline" size="icon" className="rounded-xl" onClick={() => openEditTask(task)} aria-label={`Edit ${task.title}`}>
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button variant="outline" size="icon" className="rounded-xl" onClick={() => removeTask(task.id)} aria-label={`Delete ${task.title}`}>
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>

                    <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_auto] sm:items-center">
                      <Slider
                        min={0}
                        max={12}
                        step={0.25}
                        value={[task.scheduled]}
                        onValueChange={([value]) => updateMasterplan((state) => ({
                          ...state,
                          tasks: state.tasks.map((item) => (item.id === task.id ? { ...item, scheduled: clampHours(value) } : item)),
                        }))}
                      />
                      <div className="rounded-full border border-border/60 bg-background/40 px-3 py-1 text-sm">{formatHours(task.scheduled)}h/day</div>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          </div>

          <Card className="rounded-3xl border-border/60 bg-card/65 p-6 backdrop-blur">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="font-serif text-2xl">Month grid</h3>
                <p className="text-sm text-muted-foreground">Each cell overrides that day only. Leaving it empty falls back to the item&apos;s daily default.</p>
              </div>
            </div>

            <div className="mt-5 overflow-x-auto">
              <div style={{ minWidth: Math.max(980, 220 + sprintDates.length * 62) }}>
                <div
                  className="grid gap-2 text-xs text-muted-foreground"
                  style={{ gridTemplateColumns: `220px repeat(${sprintDates.length}, minmax(60px, 1fr))` }}
                >
                  <div className="sticky left-0 z-10 rounded-2xl bg-card/95 px-3 py-2 backdrop-blur">Item</div>
                  {sprintDates.map((date) => (
                    <div key={date} className="rounded-2xl bg-background/40 px-2 py-2 text-center">
                      <div className="font-medium text-foreground">{parseDate(date).getDate()}</div>
                      <div>{shortDay(date)}</div>
                    </div>
                  ))}
                </div>

                <div className="mt-2 space-y-2">
                  {masterplan.tasks.map((task) => (
                    <div
                      key={task.id}
                      className="grid gap-2"
                      style={{ gridTemplateColumns: `220px repeat(${sprintDates.length}, minmax(60px, 1fr))` }}
                    >
                      <div className="sticky left-0 z-10 flex items-center gap-2 rounded-2xl border border-border/60 bg-card/95 px-3 py-2 backdrop-blur">
                        <span>{task.emoji || "📚"}</span>
                        <div className="min-w-0">
                          <div className="truncate text-sm font-medium">{task.title}</div>
                          <div className="text-[11px] text-muted-foreground">
                            {formatHours(task.scheduled)}h · {task.days ?? masterplan.settings.goalDays}d
                            {task.startTime ? ` · ${task.startTime}` : ""}
                          </div>
                        </div>
                      </div>

                      {sprintDates.map((date) => {
                        const active = taskActiveOn(masterplan, task, date);
                        const override = masterplan.plan[date]?.[task.id];
                        const timeOverride = masterplan.times?.[date]?.[task.id];
                        if (!active) {
                          return (
                            <div
                              key={`${task.id}-${date}`}
                              className="h-[70px] rounded-2xl border border-dashed border-border/40 bg-background/10"
                              aria-label={`${task.title} not active on ${date}`}
                            />
                          );
                        }
                        return (
                          <div key={`${task.id}-${date}`} className="flex flex-col gap-1">
                            <Input
                              type="number"
                              step={0.25}
                              min={0}
                              value={override ?? ""}
                              placeholder={task.scheduled ? String(task.scheduled) : "0"}
                              onChange={(event) => setPlanHours(date, task.id, event.target.value)}
                              className={cn(
                                "h-9 rounded-xl border-border/60 bg-background/35 px-2 text-center text-sm",
                                override !== undefined && "bg-primary/10 text-foreground",
                              )}
                              aria-label={`${task.title} hours on ${date}`}
                            />
                            <Input
                              type="time"
                              value={timeOverride ?? ""}
                              onChange={(event) => setPlanTime(date, task.id, event.target.value)}
                              className={cn(
                                "h-7 rounded-xl border-border/60 bg-background/35 px-1 text-center text-[10px]",
                                timeOverride && "bg-primary/10 text-foreground",
                              )}
                              aria-label={`${task.title} time on ${date}`}
                            />
                          </div>
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </Card>

        </TabsContent>

        <TabsContent value="stats" className="space-y-4">
          <Card className="rounded-3xl border-border/60 bg-card/65 p-6 backdrop-blur">
            <h3 className="font-serif text-2xl">Consistency map</h3>
            <div className="mt-5 grid grid-cols-5 gap-2 sm:grid-cols-10 xl:grid-cols-[repeat(15,minmax(0,1fr))]">
              {stats.totalsByDate.map((day) => {
                const intensity = Math.min(1, day.logged / Math.max(masterplan.settings.dailyTargetHours, 0.25));
                return (
                  <div key={day.date} className="space-y-1 text-center">
                    <div
                      className="aspect-square rounded-2xl border border-border/60 bg-primary transition-opacity"
                      style={{ opacity: 0.14 + intensity * 0.86 }}
                      title={`${day.date}: ${formatHours(day.logged)}h logged`}
                    />
                    <div className="text-[11px] text-muted-foreground">{parseDate(day.date).getDate()}</div>
                  </div>
                );
              })}
            </div>
          </Card>

          <Card className="rounded-3xl border-border/60 bg-card/65 p-6 backdrop-blur">
            <h3 className="font-serif text-2xl">Hours per item</h3>
            <div className="mt-5 space-y-3">
              {stats.byTask.map((task) => {
                const progress = Math.min(100, (task.logged / Math.max(task.planned || 1, 1)) * 100);
                return (
                  <div key={task.id} className="rounded-2xl border border-border/60 bg-background/40 p-4">
                    <div className="mb-2 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 text-sm font-medium">
                        <span className="text-lg leading-none">{task.emoji || "📚"}</span>
                        {task.title}
                      </div>
                      <div className="text-sm text-muted-foreground">{formatHours(task.logged)}h / {formatHours(task.planned)}h</div>
                    </div>
                    <Progress className="h-2" value={progress} />
                  </div>
                );
              })}
            </div>
          </Card>
        </TabsContent>
      </Tabs>

      <Dialog open={taskDialogOpen} onOpenChange={setTaskDialogOpen}>
        <DialogContent className="max-w-xl rounded-3xl">
          <DialogHeader>
            <DialogTitle className="font-serif text-2xl">{editingTaskId ? "Edit item" : "New item"}</DialogTitle>
            <DialogDescription>Track a skill, project, role, routine, or any daily sprint target.</DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-[1fr_110px]">
              <div className="space-y-2">
                <Label>Title</Label>
                <Input value={draft.title} onChange={(event) => setDraft((state) => ({ ...state, title: event.target.value }))} className="rounded-2xl" />
              </div>
              <div className="space-y-2">
                <Label>Emoji</Label>
                <Input value={draft.emoji} onChange={(event) => setDraft((state) => ({ ...state, emoji: event.target.value }))} className="rounded-2xl text-center text-xl" />
              </div>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <Label>Default daily hours</Label>
                <span className="text-sm text-muted-foreground">{formatHours(draft.scheduled)}h</span>
              </div>
              <Slider min={0} max={12} step={0.25} value={[draft.scheduled]} onValueChange={([value]) => setDraft((state) => ({ ...state, scheduled: clampHours(value) }))} />
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-2">
                <Label>Start date</Label>
                <Input
                  type="date"
                  value={draft.startDate}
                  placeholder={masterplan.settings.startDate}
                  onChange={(event) => setDraft((state) => ({ ...state, startDate: event.target.value }))}
                  className="rounded-2xl"
                />
                <p className="text-[11px] text-muted-foreground">Defaults to sprint start</p>
              </div>
              <div className="space-y-2">
                <Label>How many days</Label>
                <Input
                  type="number"
                  min={0}
                  value={draft.days || ""}
                  placeholder={String(masterplan.settings.goalDays)}
                  onChange={(event) => setDraft((state) => ({ ...state, days: Number(event.target.value || 0) }))}
                  className="rounded-2xl"
                />
                <p className="text-[11px] text-muted-foreground">0 = use sprint length</p>
              </div>
              <div className="space-y-2">
                <Label>Time of day</Label>
                <Input
                  type="time"
                  value={draft.startTime}
                  onChange={(event) => setDraft((state) => ({ ...state, startTime: event.target.value }))}
                  className="rounded-2xl"
                />
                <p className="text-[11px] text-muted-foreground">Shows on Daily Tracker</p>
              </div>
            </div>

            <div className="space-y-2">
              <Label>Quick emoji picks</Label>
              <div className="flex flex-wrap gap-2">
                {EMOJI_OPTIONS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => setDraft((state) => ({ ...state, emoji }))}
                    className={cn(
                      "rounded-2xl border border-border/60 px-3 py-2 text-xl transition-colors",
                      draft.emoji === emoji ? "bg-primary/10" : "bg-background/40",
                    )}
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <Label>Resources</Label>
              <Textarea
                value={draft.resourcesText}
                onChange={(event) => setDraft((state) => ({ ...state, resourcesText: event.target.value }))}
                placeholder="Python docs | https://docs.python.org/3/tutorial/"
                className="min-h-[120px] rounded-2xl"
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" className="rounded-2xl" onClick={() => setTaskDialogOpen(false)}>Cancel</Button>
            <Button className="rounded-2xl" onClick={saveTask}>{editingTaskId ? "Save changes" : "Add item"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={importDialogOpen} onOpenChange={setImportDialogOpen}>
        <DialogContent className="max-w-2xl rounded-3xl">
          <DialogHeader>
            <DialogTitle className="font-serif text-2xl">Import Masterplan JSON</DialogTitle>
            <DialogDescription>Paste your current Masterplan object here to restore tasks, settings, history, and notes.</DialogDescription>
          </DialogHeader>
          <Textarea value={importValue} onChange={(event) => setImportValue(event.target.value)} className="min-h-[280px] rounded-2xl font-mono text-xs" />
          <DialogFooter>
            <Button variant="outline" className="rounded-2xl" onClick={() => setImportDialogOpen(false)}>Cancel</Button>
            <Button className="rounded-2xl" onClick={applyImportedJson}>Import</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}