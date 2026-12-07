import { mkdir, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";

// Miniaturas WebP (máx. 512 px) de cada imagen guardada, en storage/thumbs/<archivo>.webp.
// Las grillas cargan la miniatura y solo el visor abre el original.

const DIR = path.join(process.cwd(), "storage");
const THUMBS = path.join(DIR, "thumbs");
const SIZE = 512;

export const isImageFile = (name: string) => /\.(jpe?g|png|webp)$/i.test(name);
const thumbPath = (name: string) => path.join(THUMBS, `${name}.webp`);

/** Crea la miniatura de un archivo guardado (con sus bytes si ya se tienen). Devuelve los bytes o null si falla. */
export async function makeThumb(name: string, buf?: Buffer): Promise<Buffer | null> {
  if (name !== path.basename(name) || !isImageFile(name)) return null;
  try {
    const { default: sharp } = await import("sharp");
    const src = buf ?? (await readFile(path.join(DIR, name)));
    const out = await sharp(src).rotate().resize(SIZE, SIZE, { fit: "inside", withoutEnlargement: true }).webp({ quality: 72 }).toBuffer();
    await mkdir(THUMBS, { recursive: true });
    await writeFile(thumbPath(name), out);
    return out;
  } catch (e) {
    console.warn(`[thumbs] no pude crear la miniatura de ${name}:`, (e as Error).message);
    return null;
  }
}

/** Bytes de la miniatura; si no existe la crea en ese momento. null = no se pudo (usar el original). */
export async function readThumb(name: string): Promise<Buffer | null> {
  if (name !== path.basename(name) || !isImageFile(name)) return null;
  try {
    return await readFile(thumbPath(name));
  } catch {
    return makeThumb(name);
  }
}

export async function deleteThumb(name: string) {
  if (name !== path.basename(name)) return;
  await rm(thumbPath(name), { force: true });
}

const g = globalThis as unknown as { __thumbBackfill?: boolean };

/**
 * Proceso en segundo plano: recorre storage y crea las miniaturas que falten (una por una, sin acaparar el CPU).
 * Se lanza una vez por proceso del servidor (instrumentation.ts).
 */
export function startThumbBackfill(delayMs = 10_000) {
  if (g.__thumbBackfill) return;
  g.__thumbBackfill = true;
  setTimeout(async () => {
    try {
      const files = (await readdir(DIR, { withFileTypes: true })).filter((f) => f.isFile() && isImageFile(f.name)).map((f) => f.name);
      const have = new Set(await readdir(THUMBS).catch(() => [] as string[]));
      const missing = files.filter((f) => !have.has(`${f}.webp`));
      if (!missing.length) return;
      console.log(`[thumbs] creando ${missing.length} miniaturas faltantes en segundo plano…`);
      let done = 0;
      for (const name of missing) {
        // Pudo crearse mientras tanto (al pedirla una grilla) o borrarse el original.
        if (await stat(thumbPath(name)).then(() => true, () => false)) continue;
        if (await makeThumb(name)) done++;
        await new Promise((r) => setTimeout(r, 25));
      }
      console.log(`[thumbs] listo: ${done} de ${missing.length} miniaturas creadas`);
    } catch (e) {
      console.warn("[thumbs] el relleno de miniaturas falló:", (e as Error).message);
    }
  }, delayMs).unref?.();
}
