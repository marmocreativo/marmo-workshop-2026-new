import { HttpError, adminAuthed, handle } from "@/lib/api";
import { one, query } from "@/lib/db";
import type { Category, Modifier } from "@/lib/types";

// Categorías y modificadores del autor de un preset público, para editarlo desde el panel.
export const GET = handle(async (_req: Request, { params }: { params: Promise<{ id: string }> }) => {
  await adminAuthed();
  const { id } = await params;
  const p = await one<{ user_id: string; modifier_ids: string }>("SELECT user_id,modifier_ids FROM presets WHERE id=? AND is_public=1", [id]);
  if (!p) throw new HttpError(404, "No encontrado");
  const inPreset = JSON.parse(p.modifier_ids) as string[];
  const categories = await query<Category>("SELECT id,slug,name,sort FROM categories WHERE user_id=? ORDER BY sort,name", [p.user_id]);
  // Los archivados solo si el preset los usa.
  const modifiers = await query<Modifier>(
    `SELECT id,category_id,text,favorite,usage_count,parent_id,archived,is_public,origin_file,created_at FROM modifiers
     WHERE user_id=? AND (archived=0 OR id IN (${inPreset.map(() => "?").join(",") || "''"}))
     ORDER BY favorite DESC, usage_count DESC, created_at DESC`,
    [p.user_id, ...inPreset],
  );
  return Response.json({ categories, modifiers });
});
