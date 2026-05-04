interface Props { message?: string; }
export function EmptyState({ message = "Nothing here yet — add your first one." }: Props) {
  return (
    <div className="flex flex-col items-center justify-center py-20 text-center animate-fade-in">
      <svg viewBox="0 0 200 160" className="w-48 h-36 mb-4 opacity-90">
        <ellipse cx="100" cy="140" rx="70" ry="8" fill="hsl(var(--muted))" />
        <path d="M50 110 Q50 60 100 60 Q150 60 150 110 Z" fill="hsl(var(--accent))" />
        <circle cx="100" cy="55" r="22" fill="hsl(var(--secondary))" opacity="0.4" />
        <circle cx="85" cy="95" r="3" fill="hsl(var(--foreground))" />
        <circle cx="115" cy="95" r="3" fill="hsl(var(--foreground))" />
        <path d="M88 105 Q100 112 112 105" stroke="hsl(var(--foreground))" strokeWidth="2" fill="none" strokeLinecap="round" />
      </svg>
      <p className="text-muted-foreground text-sm">{message}</p>
    </div>
  );
}
