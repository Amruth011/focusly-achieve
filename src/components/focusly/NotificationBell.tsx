import { useEffect, useRef, useState } from "react";
import { Bell, BellOff } from "lucide-react";
import { useStore } from "@/lib/store";
import { useAuth } from "@/lib/auth";
import { toast } from "@/hooks/use-toast";
import { playChime, playDing, playAlert, unlockAudio } from "@/lib/sounds";
import { cn } from "@/lib/utils";

const todayKey = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`; };
const nowHM = () => {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};

function firedKey(uid: string) {
  return `focusly.reminders.${uid}.${todayKey()}`;
}
function loadFired(uid: string): Set<string> {
  try {
    const raw = localStorage.getItem(firedKey(uid));
    return new Set(raw ? (JSON.parse(raw) as string[]) : []);
  } catch { return new Set(); }
}
function saveFired(uid: string, set: Set<string>) {
  try { localStorage.setItem(firedKey(uid), JSON.stringify([...set])); } catch {}
}

function notify(title: string, body: string, urgent = false) {
  // In-app toast (works everywhere, including iOS Safari)
  toast({ title, description: body });
  // Native notification when permitted (desktop + Android Chrome)
  try {
    if ("Notification" in window && Notification.permission === "granted") {
      new Notification(title, { body, icon: "/favicon.ico", tag: title + body });
    }
  } catch {}
  if (urgent) playAlert(); else playDing();
}

export function NotificationBell() {
  const { user } = useAuth();
  const uid = user?.id || "anon";
  const { tasks, schedule } = useStore();
  const [enabled, setEnabled] = useState<boolean>(() => {
    try { return localStorage.getItem(`focusly.reminders.enabled.${uid}`) === "1"; } catch { return false; }
  });
  const firedRef = useRef<Set<string>>(loadFired(uid));

  useEffect(() => {
    firedRef.current = loadFired(uid);
  }, [uid]);

  const toggle = async () => {
    unlockAudio();
    if (!enabled) {
      let perm: NotificationPermission = "default";
      try {
        if ("Notification" in window) {
          perm = Notification.permission;
          if (perm === "default") perm = await Notification.requestPermission();
        }
      } catch {}
      setEnabled(true);
      try { localStorage.setItem(`focusly.reminders.enabled.${uid}`, "1"); } catch {}
      playChime();
      toast({
        title: "Reminders on",
        description: perm === "granted"
          ? "You'll get sound + system notifications for due tasks."
          : "You'll get in-app reminders with sound. Allow notifications for system alerts.",
      });
    } else {
      setEnabled(false);
      try { localStorage.setItem(`focusly.reminders.enabled.${uid}`, "0"); } catch {}
      toast({ title: "Reminders off" });
    }
  };

  useEffect(() => {
    if (!enabled) return;
    const check = () => {
      const today = todayKey();
      const hm = nowHM();
      const fired = firedRef.current;
      let changed = false;

      // 1) Tasks due today or overdue and not done
      tasks.forEach((t) => {
        if (t.status === "done" || !t.dueDate) return;
        if (t.dueDate < today) {
          const key = `task-overdue:${t.id}`;
          if (!fired.has(key)) {
            fired.add(key); changed = true;
            notify("Task overdue", t.title, true);
          }
        } else if (t.dueDate === today) {
          const key = `task-today:${t.id}`;
          if (!fired.has(key)) {
            fired.add(key); changed = true;
            notify("Task due today", t.title);
          }
        }
      });

      // 1b) Exact due-time alerts (catch up if the tab was asleep)
      tasks.forEach((t) => {
        if (t.status === "done" || !t.dueDate || !t.dueTime) return;
        if (t.dueDate !== today || hm < t.dueTime) return;
        const key = `task-time:${t.id}:${t.dueTime}`;
        if (!fired.has(key)) {
          fired.add(key); changed = true;
          notify(`Due now: ${t.title}`, `Due at ${t.dueTime}`, true);
        }
      });

      // 2) Schedule items starting now (today's items + recurring matching weekday)
      const dow = new Date().getDay();
      const todays = schedule.days?.[today] ?? [];
      const recurring = (schedule.recurring ?? []).filter((s) => {
        if (s.repeat === "daily") return true;
        if (s.repeat === "weekly") {
          // weekly anchored to anchorDate weekday
          if (!s.anchorDate) return true;
          const ad = new Date(s.anchorDate);
          return ad.getDay() === dow;
        }
        if (s.repeat === "custom") return (s.customDays ?? []).includes(dow);
        return false;
      }).filter((s) => !(s.pausedDates ?? []).includes(today));

      [...todays, ...recurring].forEach((s) => {
        if (!s.startTime) return;
        if (s.startTime === hm) {
          const key = `sched:${s.id}:${hm}`;
          if (!fired.has(key)) {
            fired.add(key); changed = true;
            notify(`Now: ${s.title}`, `${s.startTime}${s.endTime ? "–" + s.endTime : ""}`);
          }
        }
      });

      if (changed) saveFired(uid, fired);
    };
    check();
    const id = window.setInterval(check, 30_000);
    return () => window.clearInterval(id);
  }, [enabled, tasks, schedule, uid]);

  return (
    <button
      onClick={toggle}
      aria-label={enabled ? "Disable reminders" : "Enable reminders"}
      title={enabled ? "Reminders on" : "Enable reminders"}
      className={cn(
        "p-2 rounded-xl border transition-soft",
        enabled
          ? "bg-primary/10 border-primary/30 text-primary"
          : "bg-card border-border text-muted-foreground hover:text-foreground"
      )}
    >
      {enabled ? <Bell className="w-4 h-4" /> : <BellOff className="w-4 h-4" />}
    </button>
  );
}
