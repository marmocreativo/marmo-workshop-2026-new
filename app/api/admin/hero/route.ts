import { HttpError, adminAuthed, handle } from "@/lib/api";
import { one, query, run } from "@/lib/db";
import { saveFile } from "@/lib/storage";

type HeroDevice = "desktop" | "mobile";
const heroDevice = (v: unknown): HeroDevice => (v === "mobile" ? "mobile" : "desktop");

// ?device=desktop (por defecto) o mobile: cada slider tiene sus propias imágenes y su propio orden.
export const GET = handle(async (req: Request) => {
  await adminAuthed();
  const device = heroDevice(new URL(req.url).searchParams.get("device"));
  return Response.json({
    images: await query("SELECT id, sort, active, created_at FROM hero_images WHERE device=? ORDER BY sort, created_at", [device]),
  });
});

// multipart: una o varias "image" y "device". Se agregan al final de ese slider.
export const POST = handle(async (req: Request) => {
  const admin = await adminAuthed();
  const form = await req.formData();
  const device = heroDevice(form.get("device"));
  const files = form.getAll("image").filter((f): f is File => f instanceof File && f.size > 0);
  if (!files.length) throw new HttpError(400, "Elige al menos una imagen");
  const last = await one<{ m: number | null }>("SELECT MAX(sort) AS m FROM hero_images WHERE device=?", [device]);
  let sort = (last?.m ?? -1) + 1;
  for (const f of files) {
    if (!["image/jpeg", "image/png", "image/webp"].includes(f.type)) throw new HttpError(400, "Solo JPG, PNG o WebP");
    if (f.size > 8 * 1024 * 1024) throw new HttpError(413, `"${f.name}" pesa más de 8 MB`);
    const ext = f.type === "image/png" ? "png" : f.type === "image/webp" ? "webp" : "jpg";
    const file = await saveFile(admin.id, Buffer.from(await f.arrayBuffer()), ext);
    await run("INSERT INTO hero_images(id,file,sort,active,created_at,device) VALUES(?,?,?,1,?,?)", [crypto.randomUUID(), file, sort++, Date.now(), device]);
  }
  return Response.json({ ok: true });
});
