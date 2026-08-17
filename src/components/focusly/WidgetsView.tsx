import { useCallback, useEffect, useMemo, useState } from "react";
import { Copy, Check, RefreshCw, Link2, ExternalLink, Smartphone, Laptop, ShieldCheck, Loader2, Download } from "lucide-react";
import desktopZip from "@/assets/desktop-widget-win.zip.asset.json";

import { useStore } from "@/lib/store";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";

const todayKey = () => new Date().toISOString().slice(0, 10);

interface Line { text: string; sub?: string; dim?: boolean }
type SectionFlags = { tasks: boolean; schedule: boolean; habits: boolean; goals: boolean };

const FEED_BASE = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/widget-feed`;

const makeToken = () => {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};

export function WidgetsView() {
  const { tasks, trackers, wishes, masterplan, schedule } = useStore();
  const { user } = useAuth();
  const [token, setToken] = useState<string | null>(null);
  const [headline, setHeadline] = useState("");
  const [flags, setFlags] = useState<SectionFlags>({ tasks: true, schedule: true, habits: true, goals: true });
  const [busy, setBusy] = useState(true);
  const [copied, setCopied] = useState<string | null>(null);
  const [livePreview, setLivePreview] = useState<string>("");

  const today = todayKey();
  const tz = new Date().getTimezoneOffset();

  // Load / create feed
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    (async () => {
      setBusy(true);
      const { data } = await (supabase as any)
        .from("widget_feeds")
        .select("token, sections, headline")
        .eq("user_id", user.id)
        .maybeSingle();
      if (cancelled) return;
      if (data?.token) {
        setToken(data.token);
        setHeadline(data.headline ?? "");
        setFlags({ tasks: true, schedule: true, habits: true, goals: true, ...(data.sections ?? {}) });
      } else {
        const t = makeToken();
        const { error } = await (supabase as any)
          .from("widget_feeds")
          .insert({ user_id: user.id, token: t, sections: flags, headline: "" });
        if (!cancelled && !error) setToken(t);
      }
      if (!cancelled) setBusy(false);
    })();
    return () => { cancelled = true; };
  }, [user?.id]);

  const persist = useCallback(async (patch: Record<string, unknown>) => {
    if (!user) return;
    await (supabase as any).from("widget_feeds").update(patch).eq("user_id", user.id);
  }, [user?.id]);

  // debounce headline saves
  useEffect(() => {
    if (busy || !token) return;
    const id = setTimeout(() => persist({ headline, updated_at: new Date().toISOString() }), 600);
    return () => clearTimeout(id);
  }, [headline, busy, token, persist]);

  const toggle = (key: keyof SectionFlags) => {
    const next = { ...flags, [key]: !flags[key] };
    setFlags(next);
    persist({ sections: next, updated_at: new Date().toISOString() });
  };

  const feedUrl = token ? `${FEED_BASE}?token=${token}&tz=${tz}` : "";
  const jsonUrl = token ? `${feedUrl}&format=json` : "";

  const sections = useMemo(() => {
    const out: { title: string; lines: Line[] }[] = [];

    if (flags.tasks) {
      const open = tasks.filter(t => t.status !== "done");
      const overdue = open.filter(t => t.dueDate && t.dueDate < today);
      const dueToday = open.filter(t => t.dueDate === today);
      const rest = open.filter(t => !t.dueDate || t.dueDate > today);
      const lines: Line[] = [
        ...overdue.slice(0, 4).map(t => ({ text: t.title, sub: "overdue" })),
        ...dueToday.slice(0, 5).map(t => ({ text: t.title, sub: "today" })),
        ...rest.slice(0, Math.max(0, 6 - overdue.length - dueToday.length)).map(t => ({ text: t.title, dim: true })),
      ];
      if (lines.length) out.push({ title: "Tasks", lines: lines.slice(0, 8) });
    }

    if (flags.schedule) {
      const dow = new Date().getDay();
      const items = [
        ...(schedule.days?.[today] ?? []),
        ...(schedule.recurring ?? []).filter(s =>
          s.repeat === "daily" ||
          (s.repeat === "weekly" && (!s.anchorDate || new Date(s.anchorDate).getDay() === dow)) ||
          (s.repeat === "custom" && (s.customDays ?? []).includes(dow))
        ).filter(s => !(s.pausedDates ?? []).includes(today)),
      ].sort((a, b) => (a.startTime || "").localeCompare(b.startTime || ""));
      const mp = (masterplan?.tasks ?? []).slice(0, 3).map(t => ({ text: t.title, sub: `${t.scheduled || 0}m` }));
      const lines: Line[] = [
        ...items.slice(0, 5).map(s => ({ text: s.title, sub: s.startTime })),
        ...mp,
      ];
      if (lines.length) out.push({ title: "Today's plan", lines: lines.slice(0, 6) });
    }

    if (flags.habits) {
      const lines = trackers.slice(0, 6).map(tr => {
        const e = tr.entries?.[today];
        const done = tr.kind === "count" ? `${e?.value ?? 0}/${tr.target ?? 1}` : (e?.status === "done" ? "done" : e?.status === "partial" ? "partial" : "—");
        return { text: `${tr.emoji ? tr.emoji + " " : ""}${tr.name}`, sub: done };
      });
      if (lines.length) out.push({ title: "Habits", lines });
    }

    if (flags.goals) {
      const lines = wishes.filter(w => !w.acquired).slice(0, 4).map(w => ({ text: w.name, sub: w.deadline }));
      if (lines.length) out.push({ title: "Goals", lines });
    }

    return out;
  }, [tasks, trackers, wishes, masterplan, schedule, flags, today]);

  const copy = async (value: string, key: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(key);
      setTimeout(() => setCopied(null), 1600);
      toast.success("Copied");
    } catch {
      toast.error("Copy failed — long-press to select instead");
    }
  };

  const fetchLive = async () => {
    if (!feedUrl) return;
    try {
      const res = await fetch(feedUrl);
      setLivePreview(await res.text());
    } catch {
      toast.error("Could not reach the feed");
    }
  };

  const regenerate = async () => {
    const t = makeToken();
    await persist({ token: t, updated_at: new Date().toISOString() });
    setToken(t);
    setLivePreview("");
    toast.success("New link generated — old link stopped working");
  };

  const dateLabel = new Date().toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" });

  /**
   * ~3 KB launcher. mode="wallpaper" glues the widget onto the desktop wallpaper
   * (re-parented to the Windows WorkerW layer: no titlebar, no taskbar entry, it
   * sits behind your windows like a wallpaper element). mode="float" keeps it as a
   * frameless always-on-top panel you can drag around.
   */
  const downloadLauncher = (mode: "wallpaper" | "float" = "wallpaper") => {
    if (!token) return;
    const url = `${window.location.origin}/widget?compact=1&token=${encodeURIComponent(token)}`;
    const ps = [
      "$ErrorActionPreference='SilentlyContinue'",
      `$url='${url}'`,
      `$mode='${mode}'`,
      "$edge=\"$env:ProgramFiles\\Microsoft\\Edge\\Application\\msedge.exe\"",
      "if(!(Test-Path $edge)){$edge=\"${env:ProgramFiles(x86)}\\Microsoft\\Edge\\Application\\msedge.exe\"}",
      "$chrome=\"$env:ProgramFiles\\Google\\Chrome\\Application\\chrome.exe\"",
      "if(!(Test-Path $chrome)){$chrome=\"${env:ProgramFiles(x86)}\\Google\\Chrome\\Application\\chrome.exe\"}",
      "$browser=$edge; if(!(Test-Path $browser)){$browser=$chrome}",
      "if(!(Test-Path $browser)){Start-Process $url; exit}",
      "$w=[int]340; $h=[int]520",
      "$sw=[int](Get-CimInstance Win32_VideoController | Select-Object -First 1 -ExpandProperty CurrentHorizontalResolution)",
      "if(-not $sw){$sw=1920}",
      "$x=$sw-$w-40",
      "$bargs=@('--app='+$url,'--window-size='+$w+','+$h,'--window-position='+$x+',80','--user-data-dir='+$env:LOCALAPPDATA+'\\FocuslyWidget','--disable-features=Translate','--no-first-run','--no-default-browser-check')",
      "$p=Start-Process $browser -ArgumentList $bargs -PassThru",
      "Add-Type -Namespace FW -Name Api -MemberDefinition @'",
      "[DllImport(\"user32.dll\")] public static extern IntPtr FindWindow(string c,string n);",
      "[DllImport(\"user32.dll\")] public static extern IntPtr FindWindowEx(IntPtr p,IntPtr c,string cl,string w);",
      "[DllImport(\"user32.dll\")] public static extern IntPtr SendMessageTimeout(IntPtr h,uint m,IntPtr w,IntPtr l,uint f,uint t,out IntPtr r);",
      "[DllImport(\"user32.dll\")] public static extern IntPtr SetParent(IntPtr c,IntPtr p);",
      "[DllImport(\"user32.dll\")] public static extern int GetWindowLong(IntPtr h,int i);",
      "[DllImport(\"user32.dll\")] public static extern int SetWindowLong(IntPtr h,int i,int v);",
      "[DllImport(\"user32.dll\")] public static extern bool SetWindowPos(IntPtr h,IntPtr a,int x,int y,int cx,int cy,uint f);",
      "[DllImport(\"user32.dll\")] public static extern bool ShowWindow(IntPtr h,int c);",
      "'@",
      "$hwnd=[IntPtr]::Zero",
      "for($i=0;$i -lt 60 -and $hwnd -eq [IntPtr]::Zero;$i++){Start-Sleep -Milliseconds 400; $p.Refresh(); if($p.MainWindowHandle -ne 0){$hwnd=$p.MainWindowHandle} else { $c=Get-Process msedge,chrome | Where-Object { $_.MainWindowTitle -like '*Focusly*' } | Select-Object -First 1; if($c){$hwnd=$c.MainWindowHandle} }}",
      "if($hwnd -eq [IntPtr]::Zero){exit}",
      "# strip titlebar + borders",
      "$style=[FW.Api]::GetWindowLong($hwnd,-16)",
      "[void][FW.Api]::SetWindowLong($hwnd,-16,($style -band (-bnot 0x00C00000) -band (-bnot 0x00040000) -band (-bnot 0x00080000)))",
      "if($mode -eq 'wallpaper'){",
      "  $progman=[FW.Api]::FindWindow('Progman',$null)",
      "  $r=[IntPtr]::Zero",
      "  [void][FW.Api]::SendMessageTimeout($progman,0x052C,[IntPtr]::Zero,[IntPtr]::Zero,0,1000,[ref]$r)",
      "  $worker=[IntPtr]::Zero",
      "  $shell=[IntPtr]::Zero",
      "  do{",
      "    $shell=[FW.Api]::FindWindowEx($progman,$shell,'SHELLDLL_DefView',$null)",
      "  } while($false)",
      "  $top=[IntPtr]::Zero",
      "  do{",
      "    $top=[FW.Api]::FindWindowEx([IntPtr]::Zero,$top,'WorkerW',$null)",
      "    if([FW.Api]::FindWindowEx($top,[IntPtr]::Zero,'SHELLDLL_DefView',$null) -ne [IntPtr]::Zero){ $worker=[FW.Api]::FindWindowEx([IntPtr]::Zero,$top,'WorkerW',$null) }",
      "  } while($top -ne [IntPtr]::Zero -and $worker -eq [IntPtr]::Zero)",
      "  if($worker -eq [IntPtr]::Zero){$worker=[FW.Api]::FindWindowEx($progman,[IntPtr]::Zero,'WorkerW',$null)}",
      "  if($worker -ne [IntPtr]::Zero){[void][FW.Api]::SetParent($hwnd,$worker)} else {[void][FW.Api]::SetWindowPos($hwnd,[IntPtr]1,$x,80,$w,$h,0x0040)}",
      "  [void][FW.Api]::SetWindowPos($hwnd,[IntPtr]::Zero,$x,80,$w,$h,0x0004 -bor 0x0040)",
      "} else {",
      "  [void][FW.Api]::SetWindowPos($hwnd,[IntPtr]-1,$x,80,$w,$h,0x0040)",
      "}",
      "",
    ].join("\r\n");

    const bat = [
      "@echo off",
      "setlocal",
      'set "PS1=%LOCALAPPDATA%\\FocuslyWidget\\focusly-widget.ps1"',
      'if not exist "%LOCALAPPDATA%\\FocuslyWidget" mkdir "%LOCALAPPDATA%\\FocuslyWidget"',
      'powershell -NoProfile -ExecutionPolicy Bypass -Command "$b=[Convert]::FromBase64String(\'__PS_B64__\'); [IO.File]::WriteAllBytes(\'%LOCALAPPDATA%\\FocuslyWidget\\focusly-widget.ps1\',$b)"',
      'start "" /min powershell -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "%PS1%"',
      "exit /b",
      "",
    ].join("\r\n").replace("__PS_B64__", btoa(unescape(encodeURIComponent(ps))));

    const blob = new Blob([bat], { type: "application/octet-stream" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = mode === "wallpaper" ? "Focusly-Widget-Wallpaper.bat" : "Focusly-Widget-Float.bat";
    a.click();
    URL.revokeObjectURL(a.href);
    toast.success(
      mode === "wallpaper"
        ? "Downloaded — run it to pin the widget onto your wallpaper"
        : "Downloaded — run it to float the widget over your desktop",
    );
  };


  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
      {/* Live widget preview */}
      <div className="space-y-4">
        <div className="rounded-3xl border bg-card p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <div className="font-serif text-lg">Live widget</div>
              <p className="text-xs text-muted-foreground">Exactly what your phone widget shows — updates itself as your data changes.</p>
            </div>
            <Button variant="outline" size="sm" className="rounded-xl" onClick={fetchLive} disabled={!token}>
              <RefreshCw className="w-4 h-4 mr-1.5" /> Refresh
            </Button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            {/* Keep-style card */}
            <div className="rounded-2xl bg-[hsl(var(--primary)/0.12)] border border-primary/20 p-4">
              <div className="text-[11px] uppercase tracking-widest text-primary font-semibold">
                {(headline.trim() || "Focusly Achieve").slice(0, 32)}
              </div>
              <div className="text-sm text-muted-foreground mb-3">{dateLabel}</div>
              <div className="space-y-3 max-h-[420px] overflow-auto pr-1">
                {sections.length === 0 && (
                  <p className="text-sm text-muted-foreground">Nothing to show yet — add tasks, habits or goals.</p>
                )}
                {sections.map(s => (
                  <div key={s.title}>
                    <div className="text-[11px] uppercase tracking-wider text-primary/80 font-semibold mb-1">{s.title}</div>
                    <ul className="space-y-1">
                      {s.lines.map((l, i) => (
                        <li key={i} className={cn("text-sm flex items-start gap-2", l.dim && "text-muted-foreground")}>
                          <span className="mt-[7px] w-1.5 h-1.5 rounded-full bg-primary/60 shrink-0" />
                          <span className="flex-1 leading-snug">{l.text}</span>
                          {l.sub && <span className="text-[11px] text-muted-foreground shrink-0 mt-0.5">{l.sub}</span>}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </div>

            {/* Raw feed text (what the widget pulls) */}
            <div className="rounded-2xl border bg-muted/40 p-4">
              <div className="flex items-center justify-between mb-2">
                <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Feed output</div>
                <Button variant="ghost" size="sm" className="rounded-lg h-7" onClick={() => copy(livePreview || "", "live")} disabled={!livePreview}>
                  {copied === "live" ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                </Button>
              </div>
              <pre className="text-xs whitespace-pre-wrap leading-relaxed max-h-[420px] overflow-auto text-muted-foreground">
                {livePreview || (busy ? "Loading…" : "Press Refresh to pull the live feed.")}
              </pre>
            </div>
          </div>
        </div>

        {/* Setup */}
        <div className="rounded-3xl border bg-card p-5 space-y-4">
          <div className="font-serif text-lg">Put it on your screen — no other apps needed</div>
          <p className="text-sm text-muted-foreground">
            Focusly Achieve ships its own widgets: a real home-screen widget on phone and an
            always-on-top widget window on laptop. Both stay live from this account.
          </p>

          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" className="rounded-xl" disabled={!token}
              onClick={() => copy(token ?? "", "token")}>
              {copied === "token" ? <Check className="w-4 h-4 mr-1.5" /> : <Copy className="w-4 h-4 mr-1.5" />} Copy widget token
            </Button>
            <Button size="sm" variant="outline" className="rounded-xl" asChild disabled={!token}>
              <a href={`/widget?token=${token ?? ""}`} target="_blank" rel="noreferrer">
                <ExternalLink className="w-4 h-4 mr-1.5" /> Open widget screen
              </a>
            </Button>
          </div>

          <div className="rounded-2xl border p-4">
            <div className="flex items-center gap-2 font-medium text-sm mb-2"><Smartphone className="w-4 h-4 text-primary" /> Phone home-screen widget</div>
            <ol className="text-sm text-muted-foreground space-y-1 list-decimal pl-5">
              <li>Export the project to GitHub, pull it, then run <span className="font-mono text-foreground">npm install</span>.</li>
              <li><span className="font-mono text-foreground">npx cap add android</span> and/or <span className="font-mono text-foreground">npx cap add ios</span>, then <span className="font-mono text-foreground">npm run build &amp;&amp; npx cap sync</span>.</li>
              <li>Copy the widget sources from the project's <span className="font-mono text-foreground">native/</span> folder as described in <span className="font-mono text-foreground">native/README.md</span>.</li>
              <li>Run on your device, then long-press the home screen → Widgets → <span className="text-foreground">Focusly Achieve</span>.</li>
              <li>Paste the widget token once — it then refreshes itself in the background.</li>
            </ol>
          </div>

          <div className="rounded-2xl border p-4">
            <div className="flex items-center gap-2 font-medium text-sm mb-2"><Laptop className="w-4 h-4 text-primary" /> Desktop widget — lives on your wallpaper</div>
            <p className="text-sm text-muted-foreground mb-3">
              The launcher below is a ~3&nbsp;KB file. “On wallpaper” glues the widget into your
              desktop background itself — no titlebar, no taskbar entry, no app to open: you see it
              every time you minimise your windows. “Floating” keeps it always-on-top and draggable.
            </p>
            <div className="flex flex-wrap gap-2 mb-3">
              <Button size="sm" className="rounded-xl" disabled={!token} onClick={() => downloadLauncher("wallpaper")}>
                <Download className="w-4 h-4 mr-1.5" /> On wallpaper (3 KB)
              </Button>
              <Button size="sm" variant="outline" className="rounded-xl" disabled={!token} onClick={() => downloadLauncher("float")}>
                <Download className="w-4 h-4 mr-1.5" /> Floating always-on-top
              </Button>
              <Button size="sm" variant="ghost" className="rounded-xl" disabled={!token}
                onClick={() => copy(token ?? "", "token2")}>
                {copied === "token2" ? <Check className="w-4 h-4 mr-1.5" /> : <Copy className="w-4 h-4 mr-1.5" />} Copy token
              </Button>
            </div>
            <ol className="text-sm text-muted-foreground space-y-1 list-decimal pl-5">
              <li>Run the downloaded <span className="font-mono text-foreground">.bat</span> (Windows may warn once — choose “More info → Run anyway”).</li>
              <li>The widget appears top-right of your desktop, already connected to your token, refreshing itself.</li>
              <li>Wallpaper mode sits behind your windows — press <span className="font-mono text-foreground">Win + D</span> to see it. Floating mode can be dragged anywhere.</li>
              <li>Want it every boot? Drop the .bat into <span className="font-mono text-foreground">shell:startup</span>.</li>
            </ol>
            <details className="mt-3">
              <summary className="text-xs text-muted-foreground cursor-pointer">Prefer the full desktop app? (large download, ~140 MB)</summary>
              <div className="mt-2 space-y-2">
                <Button size="sm" variant="outline" className="rounded-xl" asChild>
                  <a href={desktopZip.url} download="FocuslyAchieve-desktop-windows.zip">
                    <Download className="w-4 h-4 mr-1.5" /> Download for Windows
                  </a>
                </Button>
                <p className="text-xs text-muted-foreground">
                  Adds a tray menu with transparency levels and saved position. On macOS or Linux:
                  pull the project and run <span className="font-mono text-foreground">npm install &amp;&amp; npm run desktop</span>.
                </p>
              </div>
            </details>
          </div>



          <div className="rounded-2xl border p-4">
            <div className="flex items-center gap-2 font-medium text-sm mb-2">No install at all?</div>
            <p className="text-sm text-muted-foreground">
              Open the widget screen above and keep it in a small pinned window — it refreshes
              every minute on its own. Your feed link below also works with any widget tool that
              can read a URL, if you ever want one.
            </p>
          </div>
        </div>
      </div>

      {/* Controls */}
      <div className="space-y-4">
        <div className="rounded-3xl border bg-card p-5 space-y-3">
          <div className="flex items-center gap-2 font-serif text-lg"><Link2 className="w-4 h-4 text-primary" /> Your feed link</div>
          {busy ? (
            <div className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="w-4 h-4 animate-spin" /> Preparing…</div>
          ) : (
            <>
              <div className="rounded-xl bg-muted/50 border p-2.5 text-[11px] break-all font-mono">{feedUrl}</div>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" className="rounded-xl" onClick={() => copy(feedUrl, "url")}>
                  {copied === "url" ? <Check className="w-4 h-4 mr-1.5" /> : <Copy className="w-4 h-4 mr-1.5" />} Copy link
                </Button>
                <Button size="sm" variant="outline" className="rounded-xl" asChild>
                  <a href={feedUrl} target="_blank" rel="noreferrer"><ExternalLink className="w-4 h-4 mr-1.5" /> Open</a>
                </Button>
                <Button size="sm" variant="outline" className="rounded-xl" onClick={() => copy(jsonUrl, "json")}>
                  {copied === "json" ? <Check className="w-4 h-4 mr-1.5" /> : <Copy className="w-4 h-4 mr-1.5" />} JSON
                </Button>
              </div>
              <div className="flex items-start gap-2 text-xs text-muted-foreground pt-1">
                <ShieldCheck className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                <span>Anyone with this link can read the selected sections. Vault items are never included. Regenerate to revoke.</span>
              </div>
              <Button size="sm" variant="ghost" className="rounded-xl text-destructive" onClick={regenerate}>
                <RefreshCw className="w-4 h-4 mr-1.5" /> Regenerate link
              </Button>
            </>
          )}
        </div>

        <div className="rounded-3xl border bg-card p-5 space-y-4">
          <div className="font-serif text-lg">What it shows</div>
          <Input value={headline} onChange={e => setHeadline(e.target.value)} placeholder="Widget title (optional)" className="rounded-xl" maxLength={40} />
          {([
            ["tasks", "Tasks & overdue"],
            ["schedule", "Today's plan"],
            ["habits", "Habits"],
            ["goals", "Goals"],
          ] as [keyof SectionFlags, string][]).map(([key, label]) => (
            <div key={key} className="flex items-center justify-between">
              <span className="text-sm">{label}</span>
              <Switch checked={flags[key]} onCheckedChange={() => toggle(key)} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
