import type { StudioMode } from "./modes";
import type { PresetTag } from "./types";

// Etiquetas con las que arranca cada modo. El Estudio Pro además muestra las de todos los demás modos.
export const DEFAULT_PRESET_TAGS: Record<StudioMode, string[]> = {
  ocio: ["Hombre", "Mujer", "Mascotas", "Parejas", "Bebés", "Obras de Arte"],
  filtro: ["Iluminación", "Efectos", "Fondos"],
  producto: ["Comida", "Joyería y Belleza", "Salud", "Moda y Ropa"],
  pro: ["Estudio profesional", "Fotos en exteriores", "Obras de arte", "Cinematográfico"],
};

const MODE_ORDER: StudioMode[] = ["pro", "ocio", "filtro", "producto"];

/** Un chip de etiqueta: varias etiquetas con el mismo nombre (p. ej. "Obras de arte" de Ocio y de Pro) cuentan como una. */
export type TagChip = { key: string; name: string; ids: string[] };

const norm = (s: string) => s.trim().toLocaleLowerCase("es");

/** Etiquetas que se ofrecen en un modo: las suyas; en Pro, las suyas y las de todos los demás modos. */
export function tagsForMode(tags: PresetTag[], mode: StudioMode): TagChip[] {
  const list = [...(mode === "pro" ? tags : tags.filter((t) => t.mode === mode))].sort(
    (a, b) => MODE_ORDER.indexOf(a.mode) - MODE_ORDER.indexOf(b.mode) || a.sort - b.sort,
  );
  const chips = new Map<string, TagChip>();
  for (const t of list) {
    const k = norm(t.name);
    const c = chips.get(k);
    if (c) c.ids.push(t.id);
    else chips.set(k, { key: k, name: t.name, ids: [t.id] });
  }
  return [...chips.values()];
}
