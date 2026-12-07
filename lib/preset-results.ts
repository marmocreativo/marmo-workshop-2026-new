// Qué resultados "son" de un preset: los ligados a él (preset_id) o, para los anteriores sin liga (preset_id NULL),
// los que usaron exactamente sus modificadores y su texto. preset_id "" = el usuario quitó la relación: ya no se adivina.

/** Subconsulta SQL con los modificadores de la generación `g`, ordenados y separados por coma. */
export const MOD_KEY_SQL =
  "(SELECT group_concat(modifier_id) FROM (SELECT modifier_id FROM generation_modifiers WHERE generation_id=g.id ORDER BY modifier_id))";

export type ResultCandidate = { preset_id?: string | null; free_text: string | null; mod_key?: string | null };
export type PresetKey = { id: string; modifier_ids: string[]; free_text: string | null };

export function belongsToPreset(g: ResultCandidate, p: PresetKey) {
  if (g.preset_id === p.id) return true;
  if (g.preset_id != null) return false;
  const key = [...p.modifier_ids].sort().join(",");
  return !!key && (g.mod_key ?? "") === key && (g.free_text ?? "") === (p.free_text ?? "");
}
