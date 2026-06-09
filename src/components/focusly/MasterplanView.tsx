import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Card } from "@/components/ui/card";
import { Sparkles, CalendarRange, BarChart3 } from "lucide-react";

export function MasterplanView() {
  return (
    <div className="space-y-4">
      <Tabs defaultValue="today" className="w-full">
        <TabsList className="rounded-2xl mb-4">
          <TabsTrigger value="today" className="rounded-xl gap-1.5">
            <Sparkles className="w-3.5 h-3.5" /> Today
          </TabsTrigger>
          <TabsTrigger value="schedule" className="rounded-xl gap-1.5">
            <CalendarRange className="w-3.5 h-3.5" /> Schedule
          </TabsTrigger>
          <TabsTrigger value="stats" className="rounded-xl gap-1.5">
            <BarChart3 className="w-3.5 h-3.5" /> Stats
          </TabsTrigger>
        </TabsList>

        <TabsContent value="today">
          <Card className="p-10 rounded-3xl border-border/60 bg-card/60 backdrop-blur text-center">
            <h2 className="font-serif text-2xl mb-2">Today's sprint</h2>
            <p className="text-sm text-muted-foreground">
              Your skill cards, timers, and quick-log buttons will live here.
            </p>
          </Card>
        </TabsContent>

        <TabsContent value="schedule">
          <Card className="p-10 rounded-3xl border-border/60 bg-card/60 backdrop-blur text-center">
            <h2 className="font-serif text-2xl mb-2">Plan your sprint</h2>
            <p className="text-sm text-muted-foreground">
              Add skills, set daily hours per skill, and shape your 30-day plan.
            </p>
          </Card>
        </TabsContent>

        <TabsContent value="stats">
          <Card className="p-10 rounded-3xl border-border/60 bg-card/60 backdrop-blur text-center">
            <h2 className="font-serif text-2xl mb-2">Your progress</h2>
            <p className="text-sm text-muted-foreground">
              Heatmap, streak, per-skill totals, and sprint completion will show up here.
            </p>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
