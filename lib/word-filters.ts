import { z } from "zod";

// Palabras prohibidas y sustituciones para los análisis de imagen: descripciones que sabemos que hacen fallar
// a los modelos (filtros de contenido, marcas, términos ambiguos). Archivo puro: se usa en servidor y en el panel.

export const wordFiltersSchema = z.object({
  banned: z.array(z.string().trim().min(1).max(80)).max(500),
  substitutions: z.array(z.object({ from: z.string().trim().min(1).max(80), to: z.string().trim().max(120) })).max(500),
});
export type WordFilters = z.infer<typeof wordFiltersSchema>;

export const EMPTY_FILTERS: WordFilters = { banned: [], substitutions: [] };

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// Coincide la palabra o frase completa (no dentro de otra palabra), sin importar mayúsculas.
const wordRe = (term: string) => new RegExp(`(?<![\\p{L}\\p{N}])${escape(term)}(?![\\p{L}\\p{N}])`, "giu");

/** Aplica sustituciones (las frases más largas primero) y quita las palabras prohibidas; limpia espacios y comas sueltas. */
export function applyWordFilters(text: string, f: WordFilters) {
  let out = text;
  const subs = [...f.substitutions].sort((a, b) => b.from.length - a.from.length);
  for (const { from, to } of subs) out = out.replace(wordRe(from), to);
  for (const term of [...f.banned].sort((a, b) => b.length - a.length)) out = out.replace(wordRe(term), "");
  return out
    .replace(/\s{2,}/g, " ")
    .replace(/\s+([,.;:])/g, "$1")
    .replace(/([,;:])(?:\s*[,;:])+/g, "$1")
    .replace(/^[\s,;:.]+|[\s,;:]+$/g, "")
    .trim();
}

/** Instrucciones para el modelo de análisis, para que evite esos términos desde el origen. */
export function wordFiltersPrompt(f: WordFilters) {
  const lines: string[] = [];
  if (f.banned.length) lines.push(`- NUNCA uses estas palabras o frases: ${f.banned.map((w) => `"${w}"`).join(", ")}.`);
  if (f.substitutions.length)
    lines.push(
      `- En lugar de estos términos usa su alternativa: ${f.substitutions
        .map((s) => (s.to ? `"${s.from}" → "${s.to}"` : `"${s.from}" → (omitir)`))
        .join("; ")}.`,
    );
  return lines.join("\n");
}
