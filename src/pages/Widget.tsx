import { useCallback, useEffect, useState } from "react";
import { Loader2, RefreshCw } from "lucide-react";

interface Line { text: string; sub?: string }
interface Section { title: string; lines: Line[] }
interface Feed { headline: string; date: string; sections: Section[]; updatedAt: string }

const FEED_BASE = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/widget-feed`;
const STORAGE_KEY = "focusly.widget.token";

/**
 * Standalone always-on widget surface.
 * Used by the desktop app (always-on-top window), the native mobile widget
 * WebView, and as a pinned browser tab. Auth-free: reads a private feed token.
 */
export default function Widget() {
  const params = new URLSearchParams(window.location.search);
  const urlToken = params.get("token");
  const compact = params.get("compact") === "1";

  const [token, setToken] = useState<string | null>(
    urlToken || localStorage.getItem(STORAGE_KEY),
  );
  const [input, setInput] = useState("");
  const [feed, setFeed] = useState<Feed | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (urlToken) localStorage.setItem(STORAGE_KEY, urlToken);
  }, [urlToken]);

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const tz = new Date().getTimezoneOffset();
      const res = await fetch(
        `${FEED_BASE}?token=${encodeURIComponent(token)}&format=json&tz=${tz}`,
        { cache: "no-store" },
      );
      if (!res.ok) throw new Error(await res.text());
      setFeed(await res.json());
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load feed");
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    load();
    const id = setInterval(load, 60_000);
    const onFocus = () => load();
    window.addEventListener("focus", onFocus);
    return () => {
      clearInterval(id);
      window.removeEventListener("focus", onFocus);
    };
  }, [load]);

  if (!token) {
    return (
      <main className="min-h-screen bg-background text-foreground flex items-center justify-center p-6">
        <div className="w-full max-w-sm space-y-3">
          <h1 className="text-lg font-semibold">Connect your widget</h1>
          <p className="text-sm text-muted-foreground">
            Paste the widget token from Focusly Achieve → Widgets.
          </p>
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="widget token"
            aria-label="Widget token"
            className="w-full rounded-md border border-border bg-card px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-ring"
          />
          <button
            onClick={() => {
              const t = input.trim();
              if (!t) return;
              localStorage.setItem(STORAGE_KEY, t);
              setToken(t);
            }}
            className="w-full rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground"
          >
            Connect
          </button>
        </div>
      </main>
    );
  }

  return (
    <main
      className="min-h-screen bg-background/95 text-foreground select-none"
      style={{ WebkitAppRegion: "drag" } as React.CSSProperties}
    >
      <div className={compact ? "p-3" : "p-5 max-w-md mx-auto"}>
        <header className="flex items-center justify-between gap-2 mb-3">
          <div className="min-w-0">
            <h1 className="truncate text-sm font-semibold tracking-tight">
              {feed?.headline ?? "Focusly Achieve"}
            </h1>
            <p className="text-[11px] text-muted-foreground">
              {feed?.updatedAt
                ? `Updated ${new Date(feed.updatedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`
                : "Loading…"}
            </p>
          </div>
          <button
            onClick={load}
            aria-label="Refresh"
            style={{ WebkitAppRegion: "no-drag" } as React.CSSProperties}
            className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            {loading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" />
            )}
          </button>
        </header>

        {error && (
          <p className="rounded-md border border-destructive/40 bg-destructive/10 p-2 text-xs text-destructive">
            {error}
          </p>
        )}

        <div className="space-y-3">
          {(feed?.sections ?? []).map((s) => (
            <section key={s.title}>
              <h2 className="mb-1 text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
                {s.title}
              </h2>
              <ul className="space-y-1">
                {s.lines.map((l, i) => (
                  <li key={`${l.text}-${i}`} className="flex items-baseline gap-2 text-[13px] leading-snug">
                    <span className="mt-[3px] h-1 w-1 shrink-0 rounded-full bg-primary" />
                    <span className="min-w-0 flex-1 truncate">{l.text}</span>
                    {l.sub && (
                      <span className="shrink-0 text-[10px] text-muted-foreground">{l.sub}</span>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          ))}
          {feed && feed.sections.length === 0 && (
            <p className="text-sm text-muted-foreground">Nothing scheduled. Enjoy the calm.</p>
          )}
        </div>
      </div>
    </main>
  );
}
