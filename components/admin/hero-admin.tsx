"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Eye, EyeOff, Loader2, Monitor, Smartphone, Trash2, Upload } from "lucide-react";
import { confirmAction, toast } from "@/lib/alerts";
import { Button } from "@/components/ui/button";
import { api, jsonBody } from "@/lib/client";
import { cn } from "@/lib/utils";

type Img = { id: string; sort: number; active: number };
type Device = "desktop" | "mobile";

const DEVICES: { id: Device; label: string; icon: typeof Monitor; title: string; hint: string; aspect: string }[] = [
  {
    id: "desktop",
    label: "Escritorio",
    icon: Monitor,
    title: "Slider del Home · escritorio",
    hint: "Cubre todo el ancho de la pantalla: mejor horizontales (16:9 o más anchas) de al menos 2400 px de ancho. Si no hay ninguna activa, el Home usa la imagen fija.",
    aspect: "aspect-video",
  },
  {
    id: "mobile",
    label: "Móvil",
    icon: Smartphone,
    title: "Slider secundario · solo móvil",
    hint: "Se ve solo en pantallas de menos de 1024 px, en lugar del de escritorio. Mejor verticales (9:16 o 4:5) de al menos 1600 px de alto. Si no hay ninguna activa, el móvil usa el slider de escritorio.",
    aspect: "aspect-[9/16]",
  },
];

// Imágenes de los sliders del Home (escritorio y el secundario de móvil): se suben, se ordenan y se pueden ocultar.
export function HeroAdmin() {
  const [device, setDevice] = useState<Device>("desktop");
  return (
    <div className="space-y-4">
      <div role="tablist" aria-label="Slider" className="grid max-w-xs grid-cols-2 gap-1 rounded-xl bg-muted p-1 text-sm font-medium">
        {DEVICES.map((d) => (
          <button
            key={d.id}
            type="button"
            role="tab"
            aria-selected={device === d.id}
            onClick={() => setDevice(d.id)}
            className={cn("flex h-8 items-center justify-center gap-1.5 rounded-lg", device === d.id ? "bg-background shadow-sm" : "text-muted-foreground")}
          >
            <d.icon className="size-4" /> {d.label}
          </button>
        ))}
      </div>
      <HeroList key={device} device={device} />
    </div>
  );
}

function HeroList({ device }: { device: Device }) {
  const def = DEVICES.find((d) => d.id === device)!;
  const [images, setImages] = useState<Img[] | null>(null);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const url = `/api/admin/hero?device=${device}`;

  const load = useCallback(async () => setImages((await api<{ images: Img[] }>(url)).images), [url]);
  useEffect(() => {
    api<{ images: Img[] }>(url)
      .then((r) => setImages(r.images))
      .catch((e) => toast.error((e as Error).message));
  }, [url]);

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    setBusy(true);
    try {
      const form = new FormData();
      [...files].forEach((f) => form.append("image", f));
      form.set("device", device);
      await api("/api/admin/hero", { method: "POST", body: form });
      await load();
      toast.success(files.length > 1 ? "Imágenes agregadas" : "Imagen agregada");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function patch(id: string, body: { active?: boolean; move?: "up" | "down" }) {
    try {
      await api(`/api/admin/hero/${id}`, { method: "PATCH", body: jsonBody(body) });
      await load();
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  async function remove(id: string) {
    if (!(await confirmAction("Se borra del slider y del disco.", { title: "¿Eliminar esta imagen?", confirmText: "Eliminar", danger: true }))) return;
    try {
      await api(`/api/admin/hero/${id}`, { method: "DELETE" });
      await load();
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">{def.title}</h2>
          <p className="max-w-2xl text-sm text-muted-foreground">
            Se muestran en orden, solo las activas. {def.hint} JPG, PNG o WebP, máx. 8 MB.
          </p>
        </div>
        <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={(e) => { upload(e.target.files); e.target.value = ""; }} />
        <Button disabled={busy} onClick={() => fileRef.current?.click()}>
          {busy ? <Loader2 className="animate-spin" /> : <Upload />} Subir imágenes
        </Button>
      </div>

      {images === null ? (
        <p className="py-10 text-center text-sm text-muted-foreground">Cargando…</p>
      ) : images.length === 0 ? (
        <p className="rounded-2xl border border-dashed py-14 text-center text-sm text-muted-foreground">Aún no hay imágenes en este slider.</p>
      ) : (
        <ul className={cn("grid gap-3", device === "mobile" ? "grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6" : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3")}>
          {images.map((im, i) => (
            <li key={im.id} className="overflow-hidden rounded-2xl border bg-card">
              <div className={cn("relative bg-muted", def.aspect)}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/api/public/hero/${im.id}`} alt="" loading="lazy" className={cn("size-full object-cover", !im.active && "opacity-40 grayscale")} />
                <span className="absolute top-2 left-2 rounded-full bg-black/70 px-2 py-0.5 text-xs text-white">{i + 1}</span>
              </div>
              <div className="flex items-center justify-between p-2">
                <div className="flex gap-1">
                  <Button size="icon-sm" variant="outline" aria-label="Mover antes" disabled={i === 0} onClick={() => patch(im.id, { move: "up" })}>
                    <ArrowLeft />
                  </Button>
                  <Button size="icon-sm" variant="outline" aria-label="Mover después" disabled={i === images.length - 1} onClick={() => patch(im.id, { move: "down" })}>
                    <ArrowRight />
                  </Button>
                </div>
                <div className="flex gap-1">
                  <Button size="icon-sm" variant="outline" aria-label={im.active ? "Ocultar" : "Mostrar"} title={im.active ? "Ocultar del slider" : "Mostrar en el slider"} onClick={() => patch(im.id, { active: !im.active })}>
                    {im.active ? <Eye /> : <EyeOff />}
                  </Button>
                  <Button size="icon-sm" variant="outline" aria-label="Eliminar" onClick={() => remove(im.id)}>
                    <Trash2 />
                  </Button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
