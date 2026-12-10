import { query } from "./db";
import type { PresetTag } from "./types";
import { presetMode } from "./modes";

export async function listPresetTags(): Promise<PresetTag[]> {
  const rows = await query<{ id: string; mode: string; name: string; sort: number }>("SELECT id,mode,name,sort FROM preset_tags ORDER BY mode, sort, name");
  return rows.map((r) => ({ ...r, mode: presetMode(r.mode) }));
}

/** Deja solo ids de etiquetas que existen (sin repetir). */
export async function validTagIds(ids: unknown): Promise<string[]> {
  if (!Array.isArray(ids) || !ids.length) return [];
  const want = [...new Set(ids.map(String))].slice(0, 20);
  const found = await query<{ id: string }>(`SELECT id FROM preset_tags WHERE id IN (${want.map(() => "?").join(",")})`, want);
  return want.filter((id) => found.some((f) => f.id === id));
}

/** Lee la columna tag_ids (JSON) de un preset. */
export function parseTagIds(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const v = JSON.parse(raw);
    return Array.isArray(v) ? v.map(String) : [];
  } catch {
    return [];
  }
}
