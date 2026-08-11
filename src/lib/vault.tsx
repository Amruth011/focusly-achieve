import { createContext, useCallback, useContext, useEffect, useRef, useState, ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "./auth";

const IDLE_MS = 5 * 60 * 1000;

interface VaultCtx {
  unlocked: boolean;
  unlock: (password: string) => Promise<string | null>;
  lock: () => void;
}

const Ctx = createContext<VaultCtx | null>(null);

export function VaultProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [unlocked, setUnlocked] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const lock = useCallback(() => {
    setUnlocked(false);
    if (timer.current) clearTimeout(timer.current);
  }, []);

  // Lock on sign-out / account switch
  useEffect(() => { lock(); }, [user?.id, lock]);

  // Auto-lock after 5 minutes of inactivity
  useEffect(() => {
    if (!unlocked) return;
    const reset = () => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setUnlocked(false), IDLE_MS);
    };
    reset();
    const events = ["mousemove", "keydown", "click", "touchstart", "scroll"] as const;
    events.forEach((e) => window.addEventListener(e, reset, { passive: true }));
    return () => {
      events.forEach((e) => window.removeEventListener(e, reset));
      if (timer.current) clearTimeout(timer.current);
    };
  }, [unlocked]);

  const unlock = useCallback(async (password: string) => {
    const email = user?.email;
    if (!email) return "You need to be signed in.";
    if (!password) return "Enter your account password.";
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) return "Incorrect password.";
    setUnlocked(true);
    return null;
  }, [user?.email]);

  return <Ctx.Provider value={{ unlocked, unlock, lock }}>{children}</Ctx.Provider>;
}

export function useVault() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useVault outside provider");
  return c;
}
