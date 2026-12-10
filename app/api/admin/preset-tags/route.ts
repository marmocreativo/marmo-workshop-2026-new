import { z } from "zod";
import { HttpError, adminAuthed, handle } from "@/lib/api";
import { one, run, uid } from "@/lib/db";
import { listPresetTags } from "@/lib/preset-tags-db";

export const GET = handle(async () => {
  await adminAuthed();
  return Response.json({ tags: await listPresetTags() });
});

const body = z.object({ mode: z.enum(["filtro", "ocio", "producto", "pro"]), name: z.string().trim().min(1).max(40) });

// Nueva etiqueta al final de su modo.
export const POST = handle(async (req: Request) => {
  await adminAuthed();
  const p = body.safeParse(await req.json().catch(() => null));
  if (!p.success) throw new HttpError(400, "Escribe un nombre (máx. 40 caracteres)");
  const dup = await one("SELECT 1 FROM preset_tags WHERE mode=? AND lower(name)=lower(?)", [p.data.mode, p.data.name]);
  if (dup) throw new HttpError(409, "Esa etiqueta ya existe en este modo");
  const last = await one<{ m: number | null }>("SELECT MAX(sort) AS m FROM preset_tags WHERE mode=?", [p.data.mode]);
  const id = uid();
  await run("INSERT INTO preset_tags(id,mode,name,sort) VALUES(?,?,?,?)", [id, p.data.mode, p.data.name, (last?.m ?? -1) + 1]);
  return Response.json({ id });
});
