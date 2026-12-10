import { authed, handle } from "@/lib/api";
import { query } from "@/lib/db";
import type { SourceImage } from "@/lib/types";

// Imágenes de referencia del usuario (una por archivo), de la más reciente a la más antigua.
// id = una generación que la usa (sirve para quitarla/restaurarla); deleted = está en la papelera.
export const GET = handle(async () => {
  const user = await authed();
  const sources = await query<SourceImage>(
    `SELECT source_file AS file, MIN(id) AS id, MAX(created_at) AS last, COUNT(*) AS uses,
       MAX(source_deleted_at IS NOT NULL) AS deleted
     FROM generations WHERE user_id=? AND source_file IS NOT NULL
     GROUP BY source_file ORDER BY last DESC LIMIT 500`,
    [user.id],
  );
  return Response.json({ sources });
});
