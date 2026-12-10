import { adminAuthed, handle } from "@/lib/api";
import { query } from "@/lib/db";
import { parseRoleMap } from "@/lib/material-roles";
import { presetMode } from "@/lib/modes";
import { parseTagIds } from "@/lib/preset-tags-db";
import type { AdminPreset } from "@/lib/types";

// Todos los presets públicos (de cualquier usuario), con el correo del autor.
export const GET = handle(async () => {
  await adminAuthed();
  const rows = await query<{
    id: string;
    name: string;
    free_text: string | null;
    instructions: string | null;
    materials: string | null;
    ref_file: string | null;
    modifier_ids: string;
    mode: string | null;
    material_roles: string | null;
    favorite: number;
    is_public: number;
    created_at: number;
    tag_ids: string | null;
    source_id: string | null;
    user_id: string;
    author: string | null;
    copies: number;
  }>(
    `SELECT p.id,p.name,p.free_text,p.instructions,p.materials,p.ref_file,p.modifier_ids,p.mode,p.material_roles,p.favorite,
       p.is_public,p.created_at,p.tag_ids,p.source_id,p.user_id,u.email AS author,
       (SELECT COUNT(*) FROM presets c WHERE c.source_id=p.id) AS copies
     FROM presets p LEFT JOIN users u ON u.id=p.user_id
     WHERE p.is_public=1 ORDER BY p.created_at DESC LIMIT 500`,
  );
  const presets: AdminPreset[] = rows.map((r) => ({
    ...r,
    author: r.author ?? "—",
    modifier_ids: JSON.parse(r.modifier_ids) as string[],
    materials: r.materials ? (JSON.parse(r.materials) as string[]) : [],
    mode: presetMode(r.mode),
    material_roles: parseRoleMap(r.material_roles),
    tag_ids: parseTagIds(r.tag_ids),
  }));
  return Response.json({ presets });
});
