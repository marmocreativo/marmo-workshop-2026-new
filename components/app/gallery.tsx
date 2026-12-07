"use client";

import { AD_SLOTS, AdSlot } from "./ad-slot";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AlertCircle, Bookmark, Play, Unlink, X } from "lucide-react";
import { confirmAction, toast } from "@/lib/alerts";
import { Button, buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { api, thumbUrl, jsonBody } from "@/lib/client";
import type { Generation, Modifier, Preset } from "@/lib/types";
import { Chip, ChipRow } from "./chip";
import { GenerationLightbox } from "./generation-lightbox";

export function Gallery({ initialModifierId, initialPresetId }: { initialModifierId?: string; initialPresetId?: string }) {
  const [modifierId, setModifierId] = useState<string | null>(initialPresetId ? null : (initialModifierId ?? null));
  // Resultados de un preset (desde la Biblioteca): se pueden desligar de él uno por uno.
  const [presetId, setPresetId] = useState<string | null>(initialPresetId ?? null);
  const [preset, setPreset] = useState<Preset | null>(null);
  const [gens, setGens] = useState<Generation[]>([]);
  const [used, setUsed] = useState<Modifier[]>([]);
  const [loading, setLoading] = useState(true);
  const [openId, setOpenId] = useState<string | null>(null);

  useEffect(() => {
    api<{ modifiers: Modifier[] }>("/api/modifiers")
      .then((r) => setUsed(r.modifiers.filter((m) => m.usage_count > 0).sort((a, b) => b.usage_count - a.usage_count)))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!presetId) return;
    api<{ presets: Preset[] }>("/api/presets")
      .then((r) => setPreset(r.presets.find((p) => p.id === presetId) ?? null))
      .catch(() => {});
  }, [presetId]);

  useEffect(() => {
    setLoading(true);
    const qs = presetId ? `?presetId=${presetId}` : modifierId ? `?modifierId=${modifierId}` : "";
    api<{ generations: Generation[] }>(`/api/generations${qs}`)
      .then((r) => setGens(r.generations))
      .catch((e: Error) => toast.error(e.message))
      .finally(() => setLoading(false));
  }, [modifierId, presetId]);

  function filterModifier(id: string | null) {
    setPresetId(null);
    setPreset(null);
    setModifierId(id);
  }

  async function unlink(g: Generation) {
    if (
      !(await confirmAction("El resultado se conserva en tu galería; solo deja de aparecer en este preset.", {
        title: "¿Quitar este resultado del preset?",
        confirmText: "Quitar del preset",
      }))
    )
      return;
    try {
      await api(`/api/generations/${g.id}`, { method: "PATCH", body: jsonBody({ unlinkPreset: true }) });
      const rest = gens.filter((x) => x.id !== g.id);
      setGens(rest);
      if (openId === g.id) setOpenId(rest[gens.findIndex((x) => x.id === g.id)]?.id ?? rest.at(-1)?.id ?? null);
      toast.success("Resultado quitado del preset");
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  const active = useMemo(() => used.find((m) => m.id === modifierId), [used, modifierId]);

  async function remove(id: string) {
    try {
      await api(`/api/generations/${id}`, { method: "DELETE" });
      setGens((all) => all.filter((g) => g.id !== id));
      toast.success("Resultado eliminado");
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  return (
    <div className="mx-auto flex w-full flex-1 flex-col gap-4 lg:max-w-6xl">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Galería</h1>
        <p className="text-sm text-muted-foreground">
          {presetId
            ? `Resultados del preset “${preset?.name ?? "…"}”`
            : active
              ? `Resultados con “${active.text}”`
              : "Filtra por modificador para ver qué resultados genera."}
        </p>
      </header>

      {presetId && (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border bg-card p-3 text-sm">
          <Bookmark className="size-4 text-primary" />
          <span className="min-w-0 flex-1 truncate font-medium">{preset?.name ?? "Preset"}</span>
          <span className="text-xs text-muted-foreground">Abre un resultado para quitarlo del preset.</span>
          <Link href="/biblioteca" className={buttonVariants({ variant: "ghost", size: "sm" })}>
            Volver a Biblioteca
          </Link>
          <Button variant="outline" size="sm" onClick={() => filterModifier(null)}>
            <X /> Ver todos
          </Button>
        </div>
      )}

      <AdSlot slot={AD_SLOTS.gallery} className="min-h-[90px]" />


      {used.length > 0 && (
        <ChipRow>
          <Chip active={!modifierId && !presetId} onClick={() => filterModifier(null)}>Todas</Chip>
          {used.map((m) => (
            <Chip key={m.id} active={modifierId === m.id} onClick={() => filterModifier(m.id)} className="max-w-56">
              <span className="truncate">{m.text}</span>
              <span className="text-xs opacity-70">{m.usage_count}</span>
            </Chip>
          ))}
        </ChipRow>
      )}

      <div className="grid grid-cols-2 gap-2 pb-4 sm:grid-cols-3 lg:grid-cols-5">
        {loading && [0, 1, 2, 3].map((i) => <Skeleton key={i} className="aspect-[4/5] rounded-2xl" />)}
        {!loading && gens.length === 0 && (
          <p className="col-span-full py-16 text-center text-sm text-muted-foreground">
            {presetId ? "Este preset aún no tiene resultados." : "Aún no hay resultados. Genera tu primera imagen en el Studio."}
          </p>
        )}
        {gens.map((g) => (
          <button
            key={g.id}
            type="button"
            onClick={() => setOpenId(g.id)}
            className="relative aspect-[4/5] overflow-hidden rounded-2xl border bg-muted"
          >
            {g.result_file ? (
              g.kind === "video" ? (
                <>
                  <video src={thumbUrl(g.result_file)} muted playsInline preload="metadata" className="size-full object-cover" />
                  <Play className="absolute top-2 right-2 size-5 fill-white text-white drop-shadow" />
                </>
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={thumbUrl(g.result_file)} alt="" loading="lazy" className="size-full object-cover" />
              )
            ) : (
              <span className="flex size-full flex-col items-center justify-center gap-1 p-2 text-center text-xs text-muted-foreground">
                <AlertCircle className="size-5" />
                {g.status === "error" ? "Falló" : "Procesando"}
              </span>
            )}
          </button>
        ))}
      </div>

      <GenerationLightbox
        items={gens}
        openId={openId}
        onOpenChange={setOpenId}
        onDelete={remove}
        onSavePreset={async (x, name, mode) => {
          const form = new FormData();
          form.set("name", name);
          form.set("generationId", x.id);
          form.set("mode", mode);
          await api("/api/presets", { method: "POST", body: form });
          toast.success("Preset guardado");
        }}
        onVisibility={async (g, patch) => {
          setGens((all) =>
            all.map((x) =>
              x.id === g.id
                ? {
                    ...x,
                    is_public: patch.isPublic === undefined ? x.is_public : +patch.isPublic,
                    source_public: patch.sourcePublic === undefined ? x.source_public : +patch.sourcePublic,
                  }
                : x,
            ),
          );
          try {
            await api(`/api/generations/${g.id}`, { method: "PATCH", body: jsonBody(patch) });
          } catch (e) {
            toast.error((e as Error).message);
          }
        }}
        onModifierClick={(id) => {
          filterModifier(id);
          setOpenId(null);
        }}
        modifierHint="Toca uno para ver todos sus resultados."
        footer={
          presetId
            ? (g) => (
                <Button variant="outline" className="h-10 w-full rounded-xl" onClick={() => unlink(g)}>
                  <Unlink /> Quitar de este preset
                </Button>
              )
            : undefined
        }
      />
    </div>
  );
}
