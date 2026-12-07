"use client";

import { useCallback, useMemo, useState } from "react";
import { CheckSquare, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

// Selección múltiple con casillas para acciones en lote (Galería y Biblioteca).

export function useSelection() {
  const [on, setOn] = useState(false);
  const [ids, setIds] = useState<Set<string>>(new Set());
  const toggle = useCallback(
    (id: string) =>
      setIds((s) => {
        const n = new Set(s);
        if (!n.delete(id)) n.add(id);
        return n;
      }),
    [],
  );
  const start = useCallback(() => setOn(true), []);
  const stop = useCallback(() => {
    setOn(false);
    setIds(new Set());
  }, []);
  const clear = useCallback(() => setIds(new Set()), []);
  return useMemo(() => ({ on, ids, toggle, setIds, start, stop, clear }), [on, ids, toggle, start, stop, clear]);
}
export type Selection = ReturnType<typeof useSelection>;

/** Botón para entrar al modo de selección. */
export function SelectToggle({ sel, disabled }: { sel: Selection; disabled?: boolean }) {
  if (sel.on) return null;
  return (
    <Button variant="outline" size="sm" onClick={sel.start} disabled={disabled}>
      <CheckSquare /> Seleccionar
    </Button>
  );
}

/** Casilla sobre una tarjeta o fila. */
export function SelectBox({ checked, onChange, label, className }: { checked: boolean; onChange: () => void; label: string; className?: string }) {
  return (
    <input
      type="checkbox"
      checked={checked}
      onChange={onChange}
      onClick={(e) => e.stopPropagation()}
      aria-label={label}
      className={cn("size-5 shrink-0 cursor-pointer accent-primary", className)}
    />
  );
}

/** Barra fija abajo con el conteo, seleccionar todo y las acciones del lote. */
export function SelectionBar({
  sel,
  allIds,
  busy,
  children,
}: {
  sel: Selection;
  /** Ids de todo lo que se ve con el filtro actual (para "Seleccionar todo"). */
  allIds: string[];
  busy?: boolean;
  children: React.ReactNode;
}) {
  if (!sel.on) return null;
  const all = allIds.length > 0 && allIds.every((id) => sel.ids.has(id));
  return (
    <div className="sticky bottom-[calc(env(safe-area-inset-bottom)+4.5rem)] z-30 flex flex-wrap items-center gap-2 rounded-2xl border bg-card/95 p-2 shadow-lg backdrop-blur lg:bottom-4">
      <span className="px-2 text-sm font-medium">
        {sel.ids.size} seleccionado{sel.ids.size === 1 ? "" : "s"}
      </span>
      <Button variant="ghost" size="sm" onClick={() => (all ? sel.clear() : sel.setIds(new Set(allIds)))} disabled={busy}>
        {all ? "Quitar selección" : `Seleccionar todo (${allIds.length})`}
      </Button>
      <div className="flex flex-1 flex-wrap justify-end gap-1.5">{children}</div>
      <Button variant="ghost" size="icon-sm" aria-label="Terminar selección" onClick={sel.stop} disabled={busy}>
        <X />
      </Button>
    </div>
  );
}
