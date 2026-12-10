"use client";

import { Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import type { TagChip } from "@/lib/preset-tags";
import { cn } from "@/lib/utils";
import { Chip } from "./chip";

const norm = (s: string) =>
  s
    .toLocaleLowerCase("es")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");

/** Filtra presets por texto (nombre o prompt) y por una etiqueta (cualquiera de sus ids). */
export function filterPresets<T extends { name: string; free_text: string | null; tag_ids: string[] }>(list: T[], search: string, chip: TagChip | null) {
  const q = norm(search.trim());
  return list.filter(
    (p) =>
      (!q || norm(p.name).includes(q) || norm(p.free_text ?? "").includes(q)) &&
      (!chip || p.tag_ids.some((id) => chip.ids.includes(id))),
  );
}

// Buscador de presets y, abajo, un carrete horizontal con las etiquetas del modo (una a la vez; tocarla otra vez la quita).
export function PresetFilterBar({
  search,
  onSearch,
  chips,
  tag,
  onTag,
  className,
}: {
  search: string;
  onSearch: (v: string) => void;
  chips: TagChip[];
  tag: string | null;
  onTag: (key: string | null) => void;
  className?: string;
}) {
  return (
    <div className={cn("space-y-2", className)}>
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={search}
          onChange={(e) => onSearch(e.target.value)}
          placeholder="Buscar presets"
          aria-label="Buscar presets"
          className="h-9 pr-9 pl-9 text-sm"
        />
        {search && (
          <button
            type="button"
            aria-label="Borrar búsqueda"
            onClick={() => onSearch("")}
            className="absolute top-1/2 right-2 flex size-6 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground hover:bg-muted"
          >
            <X className="size-3.5" />
          </button>
        )}
      </div>
      {chips.length > 0 && (
        <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5" role="group" aria-label="Etiquetas">
          <Chip active={!tag} onClick={() => onTag(null)} className="h-8 px-3 text-xs">
            Todas
          </Chip>
          {chips.map((c) => (
            <Chip key={c.key} active={tag === c.key} aria-pressed={tag === c.key} onClick={() => onTag(tag === c.key ? null : c.key)} className="h-8 px-3 text-xs">
              {c.name}
            </Chip>
          ))}
        </div>
      )}
    </div>
  );
}

// Elige varias etiquetas para un preset. Una etiqueta repetida por nombre (Pro) se guarda con su primer id.
export function TagPicker({ chips, value, onChange }: { chips: TagChip[]; value: string[]; onChange: (ids: string[]) => void }) {
  if (!chips.length) return <p className="text-xs text-muted-foreground">Este modo aún no tiene etiquetas.</p>;
  return (
    <div className="flex flex-wrap gap-1.5" role="group" aria-label="Etiquetas del preset">
      {chips.map((c) => {
        const on = c.ids.some((id) => value.includes(id));
        return (
          <Chip
            key={c.key}
            active={on}
            aria-pressed={on}
            onClick={() => onChange(on ? value.filter((id) => !c.ids.includes(id)) : [...value, c.ids[0]])}
            className="h-8 px-3 text-xs"
          >
            {c.name}
          </Chip>
        );
      })}
    </div>
  );
}
