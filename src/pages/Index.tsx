import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { StoreProvider } from "@/lib/store";
import { VaultProvider } from "@/lib/vault";
import { useAuth } from "@/lib/auth";
import { SectionId, sectionTitles } from "@/lib/sections";
import { Sidebar } from "@/components/focusly/Sidebar";
import { TopBar } from "@/components/focusly/TopBar";
import { TasksView } from "@/components/focusly/TasksView";
import { NotesView } from "@/components/focusly/NotesView";
import { ProjectsView } from "@/components/focusly/ProjectsView";
import { WishlistView } from "@/components/focusly/WishlistView";
import { KeyNotesView } from "@/components/focusly/KeyNotesView";
import { GlobalSearch } from "@/components/focusly/GlobalSearch";
import { QuoteBanner } from "@/components/focusly/QuoteBanner";
import { StatsBar } from "@/components/focusly/StatsBar";
import { HomeView } from "@/components/focusly/HomeView";
import { FocusView } from "@/components/focusly/FocusView";
import { DailyLogView } from "@/components/focusly/DailyLogView";
import { TrackersView } from "@/components/focusly/TrackersView";
import { DailyTrackerView } from "@/components/focusly/DailyTrackerView";
import { MasterplanView } from "@/components/focusly/MasterplanView";
import { FloatingAgent } from "@/components/focusly/FloatingAgent";
import { NotificationBell } from "@/components/focusly/NotificationBell";
import { QuickCapture } from "@/components/focusly/QuickCapture";
import { BudgetView } from "@/components/focusly/BudgetView";
import { VaultView } from "@/components/focusly/VaultView";
import { WidgetsView } from "@/components/focusly/WidgetsView";

import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Plus } from "lucide-react";
import { playPop, unlockAudio } from "@/lib/sounds";

const Index = () => {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const [section, setSection] = useState<SectionId>("home");
  const [searchOpen, setSearchOpen] = useState(false);
  const [quickOpen, setQuickOpen] = useState(false);
  const [ticks, setTicks] = useState<Record<SectionId, number>>({
    home: 0, tasks: 0, focus: 0, daily: 0, trackers: 0, schedule: 0, tracker: 0, notes: 0, projects: 0, wishlist: 0, keynotes: 0, budget: 0, vault: 0, widgets: 0,
  });


  useEffect(() => {
    if (!loading && !user) navigate("/auth", { replace: true });
  }, [user, loading, navigate]);

  // Global "N" shortcut + Cmd/Ctrl+Shift+K quick capture
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Quick capture: Cmd/Ctrl + Shift + K
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && (e.key === "k" || e.key === "K")) {
        e.preventDefault();
        setQuickOpen(true);
        return;
      }
      if (e.key !== "n" && e.key !== "N") return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      const target: SectionId = section === "home" ? "tasks" : section;
      if (section === "home") setSection("tasks");
      e.preventDefault();
      setTicks(x => ({ ...x, [target]: x[target] + 1 }));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [section]);

  const handleNew = () => {
    const target: SectionId = section === "home" ? "tasks" : section;
    if (section === "home") setSection("tasks");
    setTicks(t => ({ ...t, [target]: t[target] + 1 }));
  };

  if (loading || !user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background text-foreground">
        <div className="flex flex-col items-center gap-4 animate-fade-in">
          <div className="relative w-16 h-16 rounded-3xl flex items-center justify-center shadow-soft" style={{ background: "linear-gradient(135deg, hsl(var(--primary) / 0.85), hsl(var(--primary)))" }}>
            <span className="absolute inset-[-6px] rounded-[28px] border border-primary/30 animate-ping" />
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-8 h-8 text-primary-foreground"><path d="M12 3l1.9 5.2L19 10l-5.1 1.8L12 17l-1.9-5.2L5 10l5.1-1.8z"/><path d="M19 4v3M20.5 5.5h-3"/></svg>
          </div>
          <div className="text-center">
            <div className="font-serif text-2xl">Focusly Achieve</div>
            <div className="text-xs text-muted-foreground tracking-wider mt-1">your calm space</div>
          </div>
          <div className="flex gap-1.5 mt-1">
            <span className="w-1.5 h-1.5 rounded-full bg-primary/70 animate-bounce" style={{ animationDelay: "0ms" }} />
            <span className="w-1.5 h-1.5 rounded-full bg-primary/70 animate-bounce" style={{ animationDelay: "150ms" }} />
            <span className="w-1.5 h-1.5 rounded-full bg-primary/70 animate-bounce" style={{ animationDelay: "300ms" }} />
          </div>
        </div>
      </div>
    );
  }

  return (
    <StoreProvider>
      <VaultProvider>
      <div className="min-h-screen bg-background text-foreground">
        <Sidebar active={section} onChange={setSection} />
        <main className="md:pl-[240px] pb-32 md:pb-12">
          <div className="workspace-content max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 pt-6 lg:pt-9">
            <TopBar title={sectionTitles[section]} onNew={handleNew} onSearch={() => setSearchOpen(true)} extra={<NotificationBell />} />
            {section !== "home" && <StatsBar />}
            {section !== "home" && <QuoteBanner />}
            <div key={section} className="animate-fade-in">
              {section === "home" && <HomeView onJump={setSection} />}
              {section === "tasks" && <TasksView newTick={ticks.tasks} />}
              {section === "focus" && <FocusView />}
              {section === "daily" && <DailyLogView newTick={ticks.daily} />}
              {section === "trackers" && <TrackersView newTick={ticks.trackers} />}
              {section === "schedule" && <DailyTrackerView newTick={ticks.schedule} />}
              {section === "tracker" && (
                <Tabs defaultValue="masterplan" className="w-full">
                  <TabsList className="rounded-2xl mb-4">
                    <TabsTrigger value="masterplan" className="rounded-xl">Masterplan</TabsTrigger>
                    <TabsTrigger value="habits" className="rounded-xl">Habits</TabsTrigger>
                    <TabsTrigger value="daily" className="rounded-xl">Daily Tracker</TabsTrigger>
                  </TabsList>
                  <TabsContent value="masterplan"><MasterplanView newTick={ticks.tracker} /></TabsContent>
                  <TabsContent value="habits"><TrackersView newTick={ticks.tracker} /></TabsContent>
                  <TabsContent value="daily"><DailyTrackerView newTick={ticks.tracker} /></TabsContent>
                </Tabs>
              )}
              {section === "notes" && <NotesView newTick={ticks.notes} />}
              {section === "projects" && <ProjectsView newTick={ticks.projects} />}
              {section === "wishlist" && <WishlistView newTick={ticks.wishlist} />}
              {section === "keynotes" && <KeyNotesView newTick={ticks.keynotes} />}
              {section === "budget" && <BudgetView newTick={ticks.budget} />}
              {section === "vault" && <VaultView newTick={ticks.vault} />}
              {section === "widgets" && <WidgetsView />}

            </div>
          </div>
        </main>
        {section !== "home" && section !== "focus" && section !== "widgets" && (
          <Button
            size="icon"
            onClick={() => { unlockAudio(); playPop(); handleNew(); }}
            aria-label={`New in ${sectionTitles[section]}`}
            title={`New in ${sectionTitles[section]} (N)`}
            className="fixed bottom-44 md:bottom-24 right-5 z-40 w-14 h-14 rounded-full bg-foreground text-background shadow-soft hover:shadow-lg hover:-translate-y-0.5 transition-all flex items-center justify-center"
          >
            <Plus className="w-6 h-6" />
          </Button>
        )}
        <GlobalSearch open={searchOpen} onOpenChange={setSearchOpen} onJump={setSection} />
        <QuickCapture open={quickOpen} onOpenChange={setQuickOpen} />
        <FloatingAgent currentSection={section} onJump={setSection} />
      </div>
      </VaultProvider>
    </StoreProvider>
  );
};

export default Index;
