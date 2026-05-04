import { useState } from "react";
import { StoreProvider } from "@/lib/store";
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

const Index = () => {
  const [section, setSection] = useState<SectionId>("tasks");
  const [searchOpen, setSearchOpen] = useState(false);
  const [ticks, setTicks] = useState<Record<SectionId, number>>({
    tasks: 0, notes: 0, projects: 0, wishlist: 0, keynotes: 0,
  });

  const handleNew = () => setTicks(t => ({ ...t, [section]: t[section] + 1 }));

  return (
    <StoreProvider>
      <div className="min-h-screen bg-background text-foreground">
        <Sidebar active={section} onChange={setSection} />
        <main className="md:pl-[220px] pb-24 md:pb-8">
          <div className="max-w-7xl mx-auto px-5 md:px-10 pt-8">
            <TopBar title={sectionTitles[section]} onNew={handleNew} onSearch={() => setSearchOpen(true)} />
            <QuoteBanner />
            <div key={section} className="animate-fade-in">
              {section === "tasks" && <TasksView newTick={ticks.tasks} />}
              {section === "notes" && <NotesView newTick={ticks.notes} />}
              {section === "projects" && <ProjectsView newTick={ticks.projects} />}
              {section === "wishlist" && <WishlistView newTick={ticks.wishlist} />}
              {section === "keynotes" && <KeyNotesView newTick={ticks.keynotes} />}
            </div>
          </div>
        </main>
        <GlobalSearch open={searchOpen} onOpenChange={setSearchOpen} onJump={setSection} />
      </div>
    </StoreProvider>
  );
};

export default Index;
