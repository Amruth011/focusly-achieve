import { LogOut, Plus, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel,
  DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

interface Props {
  title: string;
  onNew: () => void;
  onSearch: () => void;
  extra?: React.ReactNode;
}

export function TopBar({ title, onNew, onSearch, extra }: Props) {
  const { user, signOut } = useAuth();
  const name = (user?.user_metadata as any)?.full_name || (user?.user_metadata as any)?.name || user?.email || "Account";
  const avatar = (user?.user_metadata as any)?.avatar_url as string | undefined;
  const initial = (name as string).charAt(0).toUpperCase();
  const firstName = (name as string).split(" ")[0];
  const hour = new Date().getHours();
  const greet = hour < 5 ? "Still up" : hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : hour < 21 ? "Good evening" : "Good night";
  const today = new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });
  return (
    <header className="flex items-end justify-between gap-3 mb-8 flex-wrap">
      <div className="min-w-0">
        <p className="text-xs uppercase tracking-[0.18em] text-muted-foreground/80 mb-1">{today}</p>
        <h2 className="font-serif text-3xl md:text-4xl text-foreground">{title}</h2>
        <p className="text-sm text-muted-foreground mt-1">{greet}, <span className="text-foreground/80">{firstName}</span> — let's make it count.</p>
      </div>
      <div className="flex items-center gap-2">
        <button
          onClick={onSearch}
          aria-label="Search tasks, notes and projects"
          className="hidden sm:flex items-center gap-2 px-3 py-2 rounded-xl bg-card border border-border text-sm text-muted-foreground hover:text-foreground transition-soft"
        >
          <Search className="w-4 h-4" />
          <span>Search…</span>
          <kbd className="ml-2 text-[10px] px-1.5 py-0.5 rounded bg-muted">⌘K</kbd>
        </button>
        <button onClick={onSearch} aria-label="Search" className="sm:hidden p-2 rounded-xl bg-card border border-border">
          <Search className="w-4 h-4" />
        </button>
        {extra}
        <Button onClick={onNew} className="rounded-xl gap-1.5">
          <Plus className="w-4 h-4" /> New
        </Button>
        {user && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button aria-label="Open account menu" className="rounded-full ring-1 ring-border hover:ring-primary/40 transition-soft">
                <Avatar className="h-9 w-9">
                  {avatar && <AvatarImage src={avatar} alt={name} />}
                  <AvatarFallback>{initial}</AvatarFallback>
                </Avatar>
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="rounded-xl">
              <DropdownMenuLabel className="font-normal">
                <div className="text-sm font-medium truncate max-w-[180px]">{name}</div>
                <div className="text-xs text-muted-foreground truncate max-w-[180px]">{user.email}</div>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={signOut} className="gap-2">
                <LogOut className="w-4 h-4" /> Sign out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
    </header>
  );
}
