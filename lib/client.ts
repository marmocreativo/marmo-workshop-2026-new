export async function api<T = unknown>(url: string, init?: RequestInit): Promise<T> {
  const isForm = init?.body instanceof FormData;
  const res = await fetch(url, {
    ...init,
    headers: init?.body && !isForm ? { "Content-Type": "application/json", ...init.headers } : init?.headers,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error ?? `Error ${res.status}`);
  return data as T;
}

export const jsonBody = (v: unknown) => JSON.stringify(v);

/** Acción en lote: aplica `fn` a cada id (de 4 en 4) y devuelve cuáles salieron bien y cuántos fallaron. */
export async function runBatch(ids: string[], fn: (id: string) => Promise<unknown>, concurrency = 4) {
  const done: string[] = [];
  let failed = 0;
  for (let i = 0; i < ids.length; i += concurrency) {
    await Promise.all(
      ids.slice(i, i + concurrency).map((id) =>
        fn(id).then(
          () => void done.push(id),
          () => void failed++,
        ),
      ),
    );
  }
  return { done, failed };
}
export const fileUrl = (name: string) => `/api/files/${encodeURIComponent(name)}`;
/** Miniatura (WebP, máx. 512 px) para grillas y tarjetas; los videos usan el archivo original. */
export const thumbUrl = (name: string) => (/\.(jpe?g|png|webp)$/i.test(name) ? `${fileUrl(name)}?thumb=1` : fileUrl(name));

// Reduce fotos de celular (varios MB) a un JPEG de máx. 2048px antes de subirlas.
export async function resizeImage(file: File, max = 2048): Promise<File> {
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
    if (scale === 1 && file.size < 3 * 1024 * 1024) return file;
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.9));
    return blob ? new File([blob], "foto.jpg", { type: "image/jpeg" }) : file;
  } catch {
    return file;
  }
}
