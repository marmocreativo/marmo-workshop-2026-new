import { HttpError, authed, handle } from "@/lib/api";
import { one, query } from "@/lib/db";
import type { Generation } from "@/lib/types";

type Row = Omit<Generation, "modifiers"> & { mod_key?: string | null };

const COLS =
  "g.id,g.model,g.kind,g.free_text,g.prompt,g.source_file,g.source_deleted_at,g.is_public,g.source_public,g.aspect_ratio,g.cost_usd,g.tokens_spent,g.result_file,g.status,g.error,g.preset_id,g.mode,g.created_at";

// Resultados del usuario. ?modifierId= los que usaron ese modificador; ?presetId= los de ese preset.
export const GET = handle(async (req: Request) => {
  const user = await authed();
  const sp = new URL(req.url).searchParams;
  const modifierId = sp.get("modifierId");
  const presetId = sp.get("presetId");

  let gens: Row[];
  if (presetId) {
    const p = await one<{ modifier_ids: string; free_text: string | null }>(
      "SELECT modifier_ids,free_text FROM presets WHERE id=? AND user_id=?",
      [presetId, user.id],
    );
    if (!p) throw new HttpError(404, "Preset no encontrado");
    // Ligados al preset o, para los anteriores sin liga (preset_id NULL), con exactamente sus modificadores y texto.
    // preset_id "" significa que el usuario quitó la relación: ya no se adivina.
    const key = (JSON.parse(p.modifier_ids) as string[]).sort().join(",");
    const rows = await query<Row>(
      `SELECT ${COLS},
              (SELECT group_concat(modifier_id) FROM (SELECT modifier_id FROM generation_modifiers WHERE generation_id=g.id ORDER BY modifier_id)) AS mod_key
       FROM generations g
       WHERE g.user_id=? AND (g.preset_id=? OR g.preset_id IS NULL)
       ORDER BY g.created_at DESC`,
      [user.id, presetId],
    );
    gens = rows
      .filter(
        (g) =>
          g.preset_id === presetId ||
          (!!key &&
            (g.mod_key ?? "") === key &&
            (g.free_text ?? "") === (p.free_text ?? "")),
      )
      .slice(0, 200);
  } else {
    gens = await query<Row>(
      `SELECT ${COLS} FROM generations g
       WHERE g.user_id=? ${modifierId ? "AND g.id IN (SELECT generation_id FROM generation_modifiers WHERE modifier_id=?)" : ""}
       ORDER BY g.created_at DESC LIMIT 200`,
      modifierId ? [user.id, modifierId] : [user.id],
    );
  }

  const mods = gens.length
    ? await query<{
        generation_id: string;
        modifier_id: string;
        text: string;
        category_slug: string | null;
      }>(
        `SELECT gm.generation_id,gm.modifier_id,gm.text,c.slug AS category_slug
         FROM generation_modifiers gm
         LEFT JOIN modifiers m ON m.id=gm.modifier_id
         LEFT JOIN categories c ON c.id=m.category_id
         WHERE gm.generation_id IN (${gens.map(() => "?").join(",")})`,
        gens.map((g) => g.id),
      )
    : [];
  const generations: Generation[] = gens.map((row) => {
    const g = { ...row };
    delete g.mod_key;
    return {
      ...g,
      modifiers: mods
        .filter((m) => m.generation_id === g.id)
        .map(({ modifier_id, text, category_slug }) => ({
          modifier_id,
          text,
          category_slug,
        })),
    };
  });
  return Response.json({ generations });
});
