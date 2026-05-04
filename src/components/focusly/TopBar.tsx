import { Plus, Search } from "lucide-react";
import { Button } from "@/components/ui/button";

interface Props {
  title: string;
  onNew: () => void;
  onSearch: () => void;
}

export function TopBar({ title, onNew, onSearch }: Props) {
  return (
    <header className="flex items-center justify-between gap-3 mb-8">
      <h2 className="font-serif text-3xl md:text-4xl text-foreground">{title}</h2>
      <div className="flex items-center gap-2">
        <button
          onClick={onSearch}
          className="hidden sm:flex items-center gap-2 px-3 py-2 rounded-xl bg-card border border-border text-sm text-muted-foreground hover:text-foreground transition-soft"
        >
          <Search className="w-4 h-4" />
          <span>Search…</span>
          <kbd className="ml-2 text-[10px] px-1.5 py-0.5 rounded bg-muted">⌘K</kbd>
        </button>
        <button onClick={onSearch} className="sm:hidden p-2 rounded-xl bg-card border border-border">
          <Search className="w-4 h-4" />
        </button>
        <Button onClick={onNew} className="rounded-xl gap-1.5">
          <Plus className="w-4 h-4" /> New
        </Button>
      </div>
    </header>
  );
}
