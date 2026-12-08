"use client";

import { AD_SLOTS, AdSlot } from "./ad-slot";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { AlertCircle, Bookmark, Globe, Loader2, Lock, Play, Trash2, Unlink } from "lucide-react";
import { confirmAction, toast } from "@/lib/alerts";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { api, jsonBody, runBatch, thumbUrl } from "@/lib/client";
import { cn } from "@/lib/utils";
import type { Generation, Modifier, Preset } from "@/lib/types";
import { Chip, ChipRow } from "./chip";
import { GenerationLightbox } from "./generation-lightbox";
import { SelectBox, SelectToggle, SelectionBar, useSelection } from "./selection";
import { usePaged } from "./use-paged";

export function Gallery({ initialModifierId, initialPresetId }: { initialModifierId?: string; initialPresetId?: string }) {
  const [modifierId, setModifierId] = useState<string | null>(initialPresetId ? null : (initialModifierId ?? null));
  // Filtro por preset: sus resultados se pueden desligar de él (uno o en lote) para que ya no aparezcan.
  const [presetId, setPresetId] = useState<string | null>(initialPresetId ?? null);
  const [presets, setPresets] = useState<Preset[]>([]);
  const [gens, setGens] = useState<Generation[]>([]);
  const [used, setUsed] = useState<Modifier[]>([]);
  const [loading, setLoading] = useState(true);
  const [openId, setOpenId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const sel = useSelection();
  const router = useRouter();

  useEffect(() => {
    api<{ modifiers: Modifier[] }>("/api/modifiers")
      .then((r) => setUsed(r.modifiers.filter((m) => m.usage_count > 0).sort((a, b) => b.usage_count - a.usage_count)))
      .catch(() => {});
  }, []);

  const loadPresets = () =>
    api<{ presets: Preset[] }>("/api/presets")
      .then((r) => setPresets(r.presets))
      .catch(() => {});
  useEffect(() => {
    loadPresets();
  }, []);

  useEffect(() => {
    setLoading(true);
    const qs = presetId ? `?presetId=${presetId}` : modifierId ? `?modifierId=${modifierId}` : "";
    api<{ generations: Generation[] }>(`/api/generations${qs}`)
      .then((r) => setGens(r.generations))
      .catch((e: Error) => toast.error(e.message))
      .finally(() => setLoading(false));
  }, [modifierId, presetId]);

  function filter(next: { modifier?: string | null; preset?: string | null }) {
    sel.stop();
    setPresetId(next.preset ?? null);
    setModifierId(next.modifier ?? null);
  }

  const preset = presets.find((p) => p.id === presetId) ?? null;
  const active = useMemo(() => used.find((m) => m.id === modifierId), [used, modifierId]);
  const withResults = presets.filter((p) => (p.result_count ?? 0) > 0 || p.id === presetId);
  const { shown, hasMore, more, sentinel } = usePaged(gens, `${modifierId}|${presetId}`, 40);

  // Quita resultados de la vista (y del visor si estaba abierto en uno de ellos).
  function drop(ids: string[]) {
    const gone = new Set(ids);
    const rest = gens.filter((g) => !gone.has(g.id));
    if (openId && gone.has(openId)) setOpenId(rest[gens.findIndex((x) => x.id === openId)]?.id ?? rest.at(-1)?.id ?? null);
    setGens(rest);
  }

  async function unlink(ids: string[]) {
    const many = ids.length > 1;
    if (
      !(await confirmAction(
        `${many ? `Los ${ids.length} resultados se conservan` : "El resultado se conserva"} en tu galería; solo deja${many ? "n" : ""} de aparecer en este preset.`,
        { title: many ? `¿Quitar ${ids.length} resultados del preset?` : "¿Quitar este resultado del preset?", confirmText: "Quitar del preset" },
      ))
    )
      return;
    setBusy(true);
    const r = await runBatch(ids, (id) => api(`/api/generations/${id}`, { method: "PATCH", body: jsonBody({ unlinkPreset: true }) }));
    setBusy(false);
    drop(r.done);
    sel.clear();
    loadPresets();
    report(r, "quitado del preset", "quitados del preset");
  }

  async function removeMany(ids: string[]) {
    if (
      !(await confirmAction("Esta acción no se puede deshacer.", {
        title: `¿Eliminar ${ids.length} resultado${ids.length === 1 ? "" : "s"}?`,
        confirmText: "Eliminar",
        danger: true,
      }))
    )
      return;
    setBusy(true);
    const r = await runBatch(ids, (id) => api(`/api/generations/${id}`, { method: "DELETE" }));
    setBusy(false);
    drop(r.done);
    sel.clear();
    loadPresets();
    report(r, "eliminado", "eliminados");
  }

  async function setPublic(ids: string[], isPublic: boolean) {
    setBusy(true);
    const r = await runBatch(ids, (id) => api(`/api/generations/${id}`, { method: "PATCH", body: jsonBody({ isPublic }) }));
    setBusy(false);
    const ok = new Set(r.done);
    setGens((all) => all.map((g) => (ok.has(g.id) ? { ...g, is_public: +isPublic } : g)));
    report(r, isPublic ? "ahora es público" : "ahora es privado", isPublic ? "ahora son públicos" : "ahora son privados");
  }

  async function remove(id: string) {
    try {
      await api(`/api/generations/${id}`, { method: "DELETE" });
      setGens((all) => all.filter((g) => g.id !== id));
      toast.success("Resultado eliminado");
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  const ids = [...sel.ids];

  return (
    <div className="mx-auto flex w-full flex-1 flex-col gap-4 lg:max-w-6xl">
      <header className="flex items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight">Galería</h1>
          <p className="truncate text-sm text-muted-foreground">
            {preset
              ? `Resultados del preset “${preset.name}”`
              : active
                ? `Resultados con “${active.text}”`
                : "Filtra por preset o modificador para ver qué resultados genera."}
          </p>
        </div>
        <SelectToggle sel={sel} disabled={loading || gens.length === 0} />
      </header>

      <AdSlot slot={AD_SLOTS.gallery} className="min-h-[90px]" />

      {withResults.length > 0 && (
        <section className="space-y-1.5">
          <h2 className="text-xs font-semibold text-muted-foreground uppercase">Presets</h2>
          <ChipRow>
            {withResults.map((p) => (
              <Chip key={p.id} active={presetId === p.id} onClick={() => filter({ preset: presetId === p.id ? null : p.id })} className="max-w-60 pl-1">
                {p.results?.[0] || p.ref_file ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={thumbUrl(p.results?.[0]?.file ?? p.ref_file!)} alt="" loading="lazy" className="size-6 shrink-0 rounded-full object-cover" />
                ) : (
                  <Bookmark className="size-4 shrink-0" />
                )}
                <span className="truncate">{p.name}</span>
                <span className="text-xs opacity-70">{p.result_count ?? 0}</span>
              </Chip>
            ))}
          </ChipRow>
        </section>
      )}

      {used.length > 0 && (
        <section className="space-y-1.5">
          <h2 className="text-xs font-semibold text-muted-foreground uppercase">Modificadores</h2>
          <ChipRow>
            <Chip active={!modifierId && !presetId} onClick={() => filter({})}>
              Todas
            </Chip>
            {used.map((m) => (
              <Chip key={m.id} active={modifierId === m.id} onClick={() => filter({ modifier: m.id })} className="max-w-56">
                <span className="truncate">{m.text}</span>
                <span className="text-xs opacity-70">{m.usage_count}</span>
              </Chip>
            ))}
          </ChipRow>
        </section>
      )}

      <div className="grid grid-cols-2 gap-2 pb-4 sm:grid-cols-3 lg:grid-cols-5">
        {loading && [0, 1, 2, 3].map((i) => <Skeleton key={i} className="aspect-[4/5] rounded-2xl" />)}
        {!loading && gens.length === 0 && (
          <p className="col-span-full py-16 text-center text-sm text-muted-foreground">
            {presetId ? "Este preset no tiene resultados." : "Aún no hay resultados. Genera tu primera imagen en el Studio."}
          </p>
        )}
        {!loading &&
          shown.map((g) => {
            const picked = sel.ids.has(g.id);
            return (
              <div key={g.id} className="relative">
                <button
                  type="button"
                  onClick={() => (sel.on ? sel.toggle(g.id) : setOpenId(g.id))}
                  aria-pressed={sel.on ? picked : undefined}
                  className={cn(
                    "relative block aspect-[4/5] w-full overflow-hidden rounded-2xl border bg-muted transition",
                    picked && "ring-3 ring-primary",
                  )}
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
                  {g.is_public === 1 && <Globe className="absolute right-2 bottom-2 size-4 text-white drop-shadow" aria-label="Público" />}
                </button>
                {sel.on && (
                  <span className="absolute top-2 left-2 flex rounded-md bg-black/60 p-1">
                    <SelectBox checked={picked} onChange={() => sel.toggle(g.id)} label="Seleccionar resultado" />
                  </span>
                )}
                {presetId && !sel.on && (
                  <button
                    type="button"
                    onClick={() => unlink([g.id])}
                    title="Quitar de este preset"
                    aria-label="Quitar de este preset"
                    className="absolute top-2 right-2 flex size-8 items-center justify-center rounded-full bg-black/70 text-white hover:bg-destructive"
                  >
                    <Unlink className="size-4" />
                  </button>
                )}
              </div>
            );
          })}
      </div>
      {!loading && hasMore && (
        <div ref={sentinel} className="flex justify-center pb-4">
          <Button variant="outline" onClick={more}>
            Mostrar más
          </Button>
        </div>
      )}

      <SelectionBar sel={sel} allIds={gens.map((g) => g.id)} busy={busy}>
        {busy && <Loader2 className="size-4 animate-spin self-center" />}
        {presetId && (
          <Button size="sm" variant="outline" disabled={busy || !ids.length} onClick={() => unlink(ids)}>
            <Unlink /> Quitar del preset
          </Button>
        )}
        <Button size="sm" variant="outline" disabled={busy || !ids.length} onClick={() => setPublic(ids, true)}>
          <Globe /> Públicos
        </Button>
        <Button size="sm" variant="outline" disabled={busy || !ids.length} onClick={() => setPublic(ids, false)}>
          <Lock /> Privados
        </Button>
        <Button size="sm" variant="destructive" disabled={busy || !ids.length} onClick={() => removeMany(ids)}>
          <Trash2 /> Eliminar
        </Button>
      </SelectionBar>

      <GenerationLightbox
        items={gens}
        openId={openId}
        onOpenChange={setOpenId}
        onDelete={remove}
        presets={presets}
        onApplyPreset={(p) => router.push(`/studio?preset=${p.id}`)}
        applyPresetLabel="Usar en Studio"
        onSavePreset={async (x, name, mode) => {
          const form = new FormData();
          form.set("name", name);
          form.set("generationId", x.id);
          form.set("mode", mode);
          await api("/api/presets", { method: "POST", body: form });
          toast.success("Preset guardado");
          loadPresets();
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
          filter({ modifier: id });
          setOpenId(null);
        }}
        modifierHint="Toca uno para ver todos sus resultados."
        footer={
          presetId
            ? (g) => (
                <Button variant="outline" className="h-10 w-full rounded-xl" onClick={() => unlink([g.id])}>
                  <Unlink /> Quitar de este preset
                </Button>
              )
            : undefined
        }
      />
    </div>
  );
}

/** Aviso del resultado de una acción en lote. */
function report(r: { done: string[]; failed: number }, one: string, many: string) {
  const n = r.done.length;
  if (n) toast.success(n === 1 ? `1 resultado ${one}` : `${n} resultados ${many}`);
  if (r.failed) toast.error(`${r.failed} no se pudieron procesar`);
}
