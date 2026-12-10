import { z } from "zod";
import { HttpError, adminAuthed, handle } from "@/lib/api";
import { one, query, run } from "@/lib/db";

const patch = z.object({ name: z.string().trim().min(1).max(40).optional(), move: z.enum(["up", "down"]).optional() });

// Renombrar o mover dentro de su modo.
export const PATCH = handle(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  await adminAuthed();
  const { id } = await params;
  const p = patch.safeParse(await req.json().catch(() => null));
  if (!p.success) throw new HttpError(400, "Datos inválidos");
  const tag = await one<{ mode: string }>("SELECT mode FROM preset_tags WHERE id=?", [id]);
  if (!tag) throw new HttpError(404, "Etiqueta no encontrada");
  if (p.data.name) {
    const dup = await one("SELECT 1 FROM preset_tags WHERE mode=? AND lower(name)=lower(?) AND id<>?", [tag.mode, p.data.name, id]);
    if (dup) throw new HttpError(409, "Esa etiqueta ya existe en este modo");
    await run("UPDATE preset_tags SET name=? WHERE id=?", [p.data.name, id]);
  }
  if (p.data.move) {
    const all = await query<{ id: string }>("SELECT id FROM preset_tags WHERE mode=? ORDER BY sort, name", [tag.mode]);
    const i = all.findIndex((x) => x.id === id);
    const j = p.data.move === "up" ? i - 1 : i + 1;
    if (j >= 0 && j < all.length) [all[i], all[j]] = [all[j], all[i]];
    for (let k = 0; k < all.length; k++) await run("UPDATE preset_tags SET sort=? WHERE id=?", [k, all[k].id]);
  }
  return Response.json({ ok: true });
});

// Al borrarla, los presets que la tenían simplemente dejan de mostrarla (los ids sueltos se ignoran al leer).
export const DELETE = handle(async (_req: Request, { params }: { params: Promise<{ id: string }> }) => {
  await adminAuthed();
  const { id } = await params;
  const res = await run("DELETE FROM preset_tags WHERE id=?", [id]);
  if (!res.rowsAffected) throw new HttpError(404, "Etiqueta no encontrada");
  return Response.json({ ok: true });
});
