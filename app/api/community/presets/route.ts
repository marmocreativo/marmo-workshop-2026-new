import { authed, handle } from "@/lib/api";
import { query } from "@/lib/db";
import { presetMode } from "@/lib/modes";
import { parseTagIds } from "@/lib/preset-tags-db";
import type { CommunityPreset } from "@/lib/types";

// Presets que otros usuarios marcaron como públicos (sin datos del autor).
// saved = el usuario ya tiene una copia (ligada por source_id o, en copias anteriores, con el mismo nombre y texto).
export const GET = handle(async () => {
  const user = await authed();
  const rows = await query<{ id: string; name: string; free_text: string | null; ref_file: string | null; modifier_ids: string; mode: string | null; tag_ids: string | null; saved: number }>(
    `SELECT p.id,p.name,p.free_text,p.ref_file,p.modifier_ids,p.mode,p.tag_ids,
       EXISTS(SELECT 1 FROM presets c WHERE c.user_id=? AND (c.source_id=p.id
         OR (c.source_id IS NULL AND c.name=p.name AND IFNULL(c.free_text,'')=IFNULL(p.free_text,'')))) AS saved
     FROM presets p WHERE p.is_public=1 AND p.user_id<>? ORDER BY p.created_at DESC LIMIT 200`,
    [user.id, user.id],
  );
  const allIds = [...new Set(rows.flatMap((r) => JSON.parse(r.modifier_ids) as string[]))];
  const mods = allIds.length
    ? await query<{ id: string; text: string; category: string }>(
        `SELECT m.id, m.text, c.name AS category FROM modifiers m JOIN categories c ON c.id=m.category_id
         WHERE m.id IN (${allIds.map(() => "?").join(",")})`,
        allIds,
      )
    : [];
  const presets: CommunityPreset[] = rows.map((r) => ({
    id: r.id,
    name: r.name,
    mode: presetMode(r.mode),
    free_text: r.free_text,
    ref_file: r.ref_file,
    tag_ids: parseTagIds(r.tag_ids),
    saved: !!r.saved,
    modifiers: (JSON.parse(r.modifier_ids) as string[])
      .map((id) => mods.find((m) => m.id === id))
      .filter((m): m is NonNullable<typeof m> => !!m)
      .map(({ text, category }) => ({ text, category })),
  }));
  return Response.json({ presets });
});
