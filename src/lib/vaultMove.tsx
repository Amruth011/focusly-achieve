import { useCallback } from "react";
import { Lock } from "lucide-react";
import { toast } from "sonner";
import { useStore } from "./store";
import { uid } from "./storage";
import { VaultItem, VaultKind } from "./types";
import { cn } from "./utils";

export interface VaultDraft {
  kind: VaultKind;
  title: string;
  body?: string;
  amount?: number;
  done?: boolean;
}

type Pending = { draft: VaultDraft; remove: () => void } | null;

let pending: Pending = null;
export const setVaultDrag = (p: Pending) => { pending = p; };
export const takeVaultDrag = () => { const p = pending; pending = null; return p; };

export const VAULT_DRAG_TYPE = "application/x-focusly-vault";

export function useVaultMove() {
  const { setVault } = useStore();

  const move = useCallback((draft: VaultDraft, remove: () => void) => {
    const item: VaultItem = {
      id: uid(),
      kind: draft.kind,
      title: draft.title.slice(0, 200) || "Untitled",
      body: draft.body?.slice(0, 5000) || undefined,
      amount: draft.amount,
      done: draft.done,
      createdAt: Date.now(),
    };
    setVault(prev => [item, ...prev]);
    remove();
    toast.success("Moved to Vault", { description: item.title });
  }, [setVault]);

  const dropPending = useCallback(() => {
    const p = takeVaultDrag();
    if (!p) return false;
    move(p.draft, p.remove);
    return true;
  }, [move]);

  return { move, dropPending };
}

/** Spread onto any card to make it draggable into the Vault (drop on the sidebar Vault item). */
export function vaultDragProps(draft: VaultDraft, remove: () => void) {
  return {
    draggable: true,
    onDragStart: (e: React.DragEvent) => {
      try {
        e.dataTransfer.setData(VAULT_DRAG_TYPE, "1");
        e.dataTransfer.effectAllowed = "move";
      } catch { /* ignore */ }
      setVaultDrag({ draft, remove });
    },
    onDragEnd: () => setVaultDrag(null),
  };
}

/** One-click "move this into the Vault" button. */
export function MoveToVaultButton({
  draft, remove, className, size = 3.5,
}: { draft: VaultDraft; remove: () => void; className?: string; size?: number }) {
  const { move } = useVaultMove();
  return (
    <button
      type="button"
      aria-label={`Move "${draft.title}" to Vault`}
      title="Move to Vault (private)"
      onClick={(e) => { e.stopPropagation(); move(draft, remove); }}
      className={cn("opacity-0 group-hover:opacity-100 focus:opacity-100 transition-soft text-muted-foreground hover:text-foreground", className)}
    >
      <Lock style={{ width: `${size * 0.25}rem`, height: `${size * 0.25}rem` }} />
    </button>
  );
}
