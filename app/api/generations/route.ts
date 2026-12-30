import { HttpError, authed, handle } from "@/lib/api";
import { one, query } from "@/lib/db";
import { MOD_KEY_SQL, belongsToPreset } from "@/lib/preset-results";
import type { Generation } from "@/lib/types";

type Row = Omit<Generation, "modifiers"> & { mod_key?: string | null };

const COLS =
  "g.id,g.model,g.kind,g.free_text,g.prompt,g.source_file,g.source_deleted_at,g.is_public,g.source_public,g.aspect_ratio,g.cost_usd,g.tokens_spent,g.result_file,g.status,g.error,g.preset_id,g.mode,g.favorite,g.created_at";

// Resultados del usuario (los 200 más recientes que cumplan todos los filtros, combinables):
// ?presetId= los de ese preset · ?modifierId= los que usaron ese modificador · ?source= los hechos con esa referencia
// ?favorite=1 solo favoritos · ?favorite=0 los que no son favoritos (sin los que siguen en proceso)
// ?status=error solo los fallidos · ?q= texto en el prompt, el prompt manual o los modificadores.
export const GET = handle(async (req: Request) => {
  const user = await authed();
  const sp = new URL(req.url).searchParams;
  const modifierId = sp.get("modifierId");
  const presetId = sp.get("presetId");
  const source = sp.get("source");
  const favorite = sp.get("favorite");
  const failed = sp.get("status") === "error";
  const q = (sp.get("q") ?? "").trim().slice(0, 100);

  const where = ["g.user_id=?"];
  const args: string[] = [user.id];
  if (modifierId) {
    where.push("g.id IN (SELECT generation_id FROM generation_modifiers WHERE modifier_id=?)");
    args.push(modifierId);
  }
  if (source) {
    where.push("g.source_file=?");
    args.push(source);
  }
  if (favorite === "1") where.push("g.favorite=1");
  if (favorite === "0") where.push("g.favorite=0 AND g.status<>'processing'");
  if (failed) where.push("g.status='error'");
  if (q) {
    const like = `%${q.replace(/[\\%_]/g, (c) => "\\" + c)}%`;
    where.push(
      "(g.prompt LIKE ? ESCAPE '\\' OR IFNULL(g.free_text,'') LIKE ? ESCAPE '\\' OR g.id IN (SELECT generation_id FROM generation_modifiers WHERE text LIKE ? ESCAPE '\\'))",
    );
    args.push(like, like, like);
  }

  let gens: Row[];
  if (presetId) {
    const p = await one<{ modifier_ids: string; free_text: string | null }>(
      "SELECT modifier_ids,free_text FROM presets WHERE id=? AND user_id=?",
      [presetId, user.id],
    );
    if (!p) throw new HttpError(404, "Preset no encontrado");
    const key = { id: presetId, modifier_ids: JSON.parse(p.modifier_ids) as string[], free_text: p.free_text };
    const rows = await query<Row>(
      `SELECT ${COLS}, ${MOD_KEY_SQL} AS mod_key
       FROM generations g
       WHERE ${where.join(" AND ")} AND (g.preset_id=? OR g.preset_id IS NULL)
       ORDER BY g.created_at DESC`,
      [...args, presetId],
    );
    gens = rows.filter((g) => belongsToPreset(g, key)).slice(0, 200);
  } else {
    gens = await query<Row>(`SELECT ${COLS} FROM generations g WHERE ${where.join(" AND ")} ORDER BY g.created_at DESC LIMIT 200`, args);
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
