import { Sparkles } from "lucide-react";
import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { lovable } from "@/integrations/lovable/index";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

const Auth = () => {
  const { user, loading } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    const prevTitle = document.title;
    document.title = "Sign in · Focusly Achieve";

    const setMeta = (selector: string, attr: string, name: string, content: string) => {
      let el = document.head.querySelector<HTMLMetaElement>(selector);
      if (!el) {
        el = document.createElement("meta");
        el.setAttribute(attr, name);
        document.head.appendChild(el);
      }
      const prev = el.getAttribute("content");
      el.setAttribute("content", content);
      return { el, prev };
    };

    const desc = setMeta('meta[name="description"]', "name", "description", "Sign in to Focusly Achieve with Google to access your private tasks, notes, projects, and wishlist across all your devices.");
    const ogTitle = setMeta('meta[property="og:title"]', "property", "og:title", "Sign in · Focusly Achieve");
    const ogDesc = setMeta('meta[property="og:description"]', "property", "og:description", "Sign in with Google to open your private Focusly Achieve workspace.");

    return () => {
      document.title = prevTitle;
      if (desc.prev !== null) desc.el.setAttribute("content", desc.prev);
      if (ogTitle.prev !== null) ogTitle.el.setAttribute("content", ogTitle.prev);
      if (ogDesc.prev !== null) ogDesc.el.setAttribute("content", ogDesc.prev);
    };
  }, []);

  useEffect(() => {
    if (!loading && user) navigate("/", { replace: true });
  }, [user, loading, navigate]);

  const handleGoogle = async () => {
    const result = await lovable.auth.signInWithOAuth("google", {
      redirect_uri: window.location.origin,
    });
    if (result.error) {
      toast.error("Couldn't sign in. Please try again.");
      return;
    }
    if (result.redirected) return;
    navigate("/", { replace: true });
  };

  return (
    <main className="min-h-screen flex items-center justify-center bg-background px-6 py-12">
      <div className="w-full max-w-sm text-center">
        <div className="mx-auto mb-6 flex h-14 w-14 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-soft"><Sparkles className="h-7 w-7" /></div>
        <h1 className="font-serif text-3xl mb-3">Focusly Achieve</h1>
        <p className="text-sm text-muted-foreground mb-8">
          Sign in to keep your tasks, notes, and ideas safe across all your devices.
        </p>
        <Button onClick={handleGoogle} className="w-full rounded-lg h-12 shadow-soft gap-2" variant="default">
          <svg className="w-5 h-5" viewBox="0 0 24 24">
            <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
            <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23z"/>
            <path fill="#FBBC05" d="M5.84 14.1A6.6 6.6 0 0 1 5.5 12c0-.73.13-1.44.34-2.1V7.07H2.18A11 11 0 0 0 1 12c0 1.78.43 3.46 1.18 4.93l3.66-2.83z"/>
            <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.83C6.71 7.31 9.14 5.38 12 5.38z"/>
          </svg>
          Continue with Google
        </Button>
        <p className="text-xs text-muted-foreground mt-6">
          Your data is stored privately and only you can see it.
        </p>
        <p className="text-[11px] text-muted-foreground/80 mt-4 pt-4 border-t border-border">
          Made by <span className="font-medium text-foreground/80">Amruth</span> — founder of Lumina &amp; Huntboard
        </p>
      </div>
    </main>
  );
};

export default Auth;
