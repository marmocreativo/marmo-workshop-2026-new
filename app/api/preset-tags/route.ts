import { authed, handle } from "@/lib/api";
import { listPresetTags } from "@/lib/preset-tags-db";

// Etiquetas de presets (las define el administrador por modo).
export const GET = handle(async () => {
  await authed();
  return Response.json({ tags: await listPresetTags() });
});
