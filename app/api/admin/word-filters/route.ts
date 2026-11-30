import { HttpError, adminAuthed, handle } from "@/lib/api";
import { wordFiltersSchema } from "@/lib/word-filters";
import { getWordFilters, saveWordFilters } from "@/lib/word-filters-db";

// Palabras prohibidas y sustituciones que se aplican a los análisis de imagen.
export const GET = handle(async () => {
  await adminAuthed();
  return Response.json(await getWordFilters());
});

export const PUT = handle(async (req: Request) => {
  await adminAuthed();
  const p = wordFiltersSchema.safeParse(await req.json().catch(() => null));
  if (!p.success) throw new HttpError(400, "Revisa la lista: cada palabra debe tener texto (máx. 80 caracteres)");
  // Sin duplicados (sin importar mayúsculas); la última sustitución de un término gana.
  const banned = [...new Map(p.data.banned.map((w) => [w.toLowerCase(), w])).values()];
  const substitutions = [...new Map(p.data.substitutions.map((s) => [s.from.toLowerCase(), s])).values()];
  await saveWordFilters({ banned, substitutions });
  return Response.json({ banned, substitutions });
});
