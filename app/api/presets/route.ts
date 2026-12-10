import { z } from "zod";
import { HttpError, authed, handle } from "@/lib/api";
import { one, query, run, uid } from "@/lib/db";
import { readStored, saveFile } from "@/lib/storage";
import { parseRoleList, parseRoleMap, roleMapOf } from "@/lib/material-roles";
import { isMode, presetMode } from "@/lib/modes";
import { MOD_KEY_SQL, belongsToPreset } from "@/lib/preset-results";
import { parseTagIds, validTagIds } from "@/lib/preset-tags-db";
import type { Preset } from "@/lib/types";

type Row = Omit<Preset, "modifier_ids" | "materials" | "mode" | "material_roles" | "tag_ids"> & {
  modifier_ids: string;
  tag_ids: string | null;
  materials: string | null;
  mode: string | null;
  material_roles: string | null;
};

const parse = (r: Row): Preset => ({
  ...r,
  modifier_ids: JSON.parse(r.modifier_ids) as string[],
  materials: r.materials ? (JSON.parse(r.materials) as string[]) : [],
  mode: presetMode(r.mode),
  material_roles: parseRoleMap(r.material_roles),
  tag_ids: parseTagIds(r.tag_ids),
});

export const GET = handle(async () => {
  const user = await authed();
  const rows = await query<Row>(
    "SELECT id,name,free_text,instructions,materials,ref_file,modifier_ids,mode,material_roles,favorite,is_public,created_at,tag_ids,source_id FROM presets WHERE user_id=? ORDER BY favorite DESC, created_at DESC LIMIT 200",
    [user.id],
  );
  const presets = rows.map(parse);
  // Resultados (imágenes) de cada preset: los más recientes como miniaturas y el total.
  const gens = presets.length
    ? await query<{ id: string; result_file: string; preset_id: string | null; free_text: string | null; mod_key: string | null }>(
        `SELECT g.id,g.result_file,g.preset_id,g.free_text,${MOD_KEY_SQL} AS mod_key FROM generations g
         WHERE g.user_id=? AND g.status='done' AND g.kind='image' AND g.result_file IS NOT NULL
         ORDER BY g.created_at DESC`,
        [user.id],
      )
    : [];
  return Response.json({
    presets: presets.map((p) => {
      const mine = gens.filter((g) => belongsToPreset(g, p));
      return { ...p, result_count: mine.length, results: mine.slice(0, RESULTS_PER_PRESET).map((g) => ({ id: g.id, file: g.result_file })) };
    }),
  });
});

const RESULTS_PER_PRESET = 8;

const fields = z.object({
  name: z.string().trim().min(1).max(60),
  freeText: z.string().trim().max(1000).optional(),
  instructions: z.string().trim().max(1000).optional(),
  modifierIds: z.array(z.string()).max(60),
});

// multipart: name, freeText, modifierIds (JSON) e "image" opcional (portada).
export const POST = handle(async (req: Request) => {
  const user = await authed();
  const form = await req.formData();

  // "Guardar como preset" desde un resultado: toma sus modificadores, su texto extra y usa la imagen del resultado como portada.
  const generationId = form.get("generationId");
  if (typeof generationId === "string" && generationId) {
    const name = z.string().trim().min(1).max(60).parse(form.get("name"));
    const gm = form.get("mode");
    const mode = isMode(gm) ? gm : "pro";
    const g = await one<{ free_text: string | null; result_file: string | null; kind: string }>(
      "SELECT free_text,result_file,kind FROM generations WHERE id=? AND user_id=?",
      [generationId, user.id],
    );
    if (!g) throw new HttpError(404, "Resultado no encontrado");
    const mods = await query<{ modifier_id: string }>(
      "SELECT gm.modifier_id FROM generation_modifiers gm JOIN modifiers m ON m.id=gm.modifier_id WHERE gm.generation_id=? AND m.user_id=?",
      [generationId, user.id],
    );
    if (!mods.length && !g.free_text) throw new HttpError(400, "Este resultado no tiene modificadores ni texto");
    // Copia la imagen: el preset sigue vivo aunque se borre el resultado.
    let cover: string | null = null;
    if (g.result_file && g.kind === "image") {
      try {
        cover = await saveFile(user.id, await readStored(g.result_file), g.result_file.endsWith(".png") ? "png" : "jpg");
      } catch {
        cover = null;
      }
    }
    const preset: Preset = {
      id: uid(),
      name,
      free_text: g.free_text || null,
      instructions: null,
      materials: [],
      material_roles: {},
      favorite: 0,
      mode,
      ref_file: cover,
      modifier_ids: mods.map((m) => m.modifier_id),
      is_public: 0,
      created_at: Date.now(),
      tag_ids: [],
    };
    await run("INSERT INTO presets(id,user_id,name,free_text,ref_file,modifier_ids,mode,created_at) VALUES(?,?,?,?,?,?,?,?)", [
      preset.id,
      user.id,
      preset.name,
      preset.free_text,
      preset.ref_file,
      JSON.stringify(preset.modifier_ids),
      preset.mode,
      preset.created_at,
    ]);
    return Response.json({ preset });
  }

  let ids: unknown = [];
  try {
    ids = JSON.parse(String(form.get("modifierIds") ?? "[]"));
  } catch {
    throw new HttpError(400, "Modificadores inválidos");
  }
  const data = fields.parse({
    name: form.get("name"),
    freeText: form.get("freeText") ?? undefined,
    instructions: form.get("instructions") ?? undefined,
    modifierIds: ids,
  });
  if (!data.modifierIds.length && !data.freeText) throw new HttpError(400, "Elige al menos un modificador o escribe un texto");

  // Solo modificadores propios.
  const own = await query<{ id: string }>(
    `SELECT id FROM modifiers WHERE user_id=? AND id IN (${data.modifierIds.map(() => "?").join(",") || "''"})`,
    [user.id, ...data.modifierIds],
  );
  const valid = data.modifierIds.filter((id) => own.some((o) => o.id === id));

  let refFile: string | null = null;
  const image = form.get("image");
  if (image instanceof File && image.size > 0) {
    if (!image.type.startsWith("image/")) throw new HttpError(400, "La portada debe ser una imagen");
    if (image.size > 6 * 1024 * 1024) throw new HttpError(413, "La imagen es muy pesada");
    refFile = await saveFile(user.id, Buffer.from(await image.arrayBuffer()), image.type === "image/png" ? "png" : "jpg");
  }
  const matFiles: string[] = [];
  const matRoles: string[][] = [];
  const sentRoles = parseRoleList(form.get("materialRoles"));
  for (const [i, f] of form.getAll("materials").slice(0, 3).entries()) {
    if (!(f instanceof File) || f.size === 0) continue;
    matRoles.push(sentRoles[i] ?? []);
    if (!f.type.startsWith("image/")) throw new HttpError(400, "Los materiales deben ser imágenes");
    if (f.size > 8 * 1024 * 1024) throw new HttpError(413, "Un material es muy pesado");
    matFiles.push(await saveFile(user.id, Buffer.from(await f.arrayBuffer()), f.type === "image/png" ? "png" : "jpg"));
  }
  let tagIds: unknown = [];
  try {
    tagIds = JSON.parse(String(form.get("tagIds") ?? "[]"));
  } catch {}
  const tags = await validTagIds(tagIds);
  const preset: Preset = {
    id: uid(),
    name: data.name,
    free_text: data.freeText || null,
    instructions: data.instructions || null,
    materials: matFiles,
    material_roles: {},
    favorite: 0,
    mode: presetMode(String(form.get("mode") ?? "")),
    ref_file: refFile,
    modifier_ids: valid,
    is_public: 0,
    created_at: Date.now(),
    tag_ids: tags,
  };
  await run("INSERT INTO presets(id,user_id,name,free_text,instructions,materials,material_roles,ref_file,modifier_ids,mode,created_at,tag_ids) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)", [
    preset.id,
    user.id,
    preset.name,
    preset.free_text,
    preset.instructions,
    matFiles.length ? JSON.stringify(matFiles) : null,
    roleMapOf(matFiles, matRoles),
    preset.ref_file,
    JSON.stringify(valid),
    preset.mode,
    preset.created_at,
    tags.length ? JSON.stringify(tags) : null,
  ]);
  return Response.json({ preset });
});
