import { HttpError, authed, handle } from "@/lib/api";
import { one } from "@/lib/db";
import { readStored } from "@/lib/storage";
import { readThumb } from "@/lib/thumbs";

const TYPES: Record<string, string> = {
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  mp4: "video/mp4",
};

// Un archivo lo ve su dueño, o cualquier usuario con sesión si el dueño lo marcó como público.
export const GET = handle(async (req: Request, { params }: { params: Promise<{ name: string }> }) => {
  const user = await authed();
  const { name } = await params;
  // El administrador puede ver los archivos de cualquier usuario (panel de usuarios).
  if (!name.startsWith(`${user.id}_`) && user.role !== "admin") {
    const shared = await one(
      `SELECT 1 FROM generations
       WHERE (result_file=? AND is_public=1) OR (source_file=? AND source_public=1 AND source_deleted_at IS NULL)
         OR EXISTS (SELECT 1 FROM presets WHERE ref_file=? AND is_public=1)`,
      [name, name, name],
    );
    if (!shared) throw new HttpError(404, "No encontrado");
  }
  // ?thumb=1: miniatura WebP (se crea al vuelo si falta; si no se puede, se sirve el original).
  const thumb = new URL(req.url).searchParams.has("thumb") ? await readThumb(name) : null;
  let buf: Buffer;
  try {
    buf = thumb ?? (await readStored(name));
  } catch {
    throw new HttpError(404, "No encontrado");
  }
  const owned = name.startsWith(`${user.id}_`);
  return new Response(new Uint8Array(buf), {
    headers: {
      "Content-Type": thumb ? "image/webp" : (TYPES[name.split(".").pop() ?? ""] ?? "application/octet-stream"),
      "Cache-Control": `${owned ? "private" : "private, no-store"}, max-age=${owned ? 31536000 : 0}${owned ? ", immutable" : ""}`,
    },
  });
});
