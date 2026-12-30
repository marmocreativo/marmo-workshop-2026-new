"use client";

import { AD_SLOTS, AdSlot } from "./ad-slot";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { AlertCircle, Bookmark, Globe, Heart, HeartOff, Loader2, Lock, Play, Search, Trash2, Unlink, X } from "lucide-react";
import { confirmAction, toast } from "@/lib/alerts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { api, jsonBody, runBatch, thumbUrl } from "@/lib/client";
import { cn } from "@/lib/utils";
import type { Generation, Modifier, Preset, SourceImage } from "@/lib/types";
import { Chip, ChipRow } from "./chip";
import { FavoriteButton } from "./gallery-panel";
import { GenerationLightbox } from "./generation-lightbox";
import { SelectBox, SelectToggle, SelectionBar, useSelection } from "./selection";
import { usePaged } from "./use-paged";

/** fav: "yes" solo favoritos, "no" los que no lo son · failed: solo los que fallaron. */
type Filters = { preset: string | null; modifier: string | null; source: string | null; fav: "yes" | "no" | null; failed: boolean; q: string };
const NO_FILTERS: Omit<Filters, "preset" | "modifier"> = { source: null, fav: null, failed: false, q: "" };

export function Gallery({ initialModifierId, initialPresetId }: { initialModifierId?: string; initialPresetId?: string }) {
  // Filtros combinables: preset, modificador, imagen de referencia, favoritos / no favoritos, fallidos y texto.
  // Con un preset elegido, sus resultados se pueden desligar de él (uno o en lote) para que ya no aparezcan.
  const [fl, setFl] = useState<Filters>({ preset: initialPresetId ?? null, modifier: initialModifierId ?? null, ...NO_FILTERS });
  const [search, setSearch] = useState("");
  const { preset: presetId, modifier: modifierId, source } = fl;
  const [sources, setSources] = useState<SourceImage[]>([]);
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
    api<{ sources: SourceImage[] }>("/api/generations/sources")
      .then((r) => setSources(r.sources.filter((x) => !x.deleted)))
      .catch(() => {});
  }, []);

  // El texto se aplica al dejar de escribir.
  useEffect(() => {
    const t = setTimeout(() => setFl((f) => (f.q === search.trim() ? f : { ...f, q: search.trim() })), 350);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => {
    setLoading(true);
    const qs = new URLSearchParams();
    if (fl.preset) qs.set("presetId", fl.preset);
    if (fl.modifier) qs.set("modifierId", fl.modifier);
    if (fl.source) qs.set("source", fl.source);
    if (fl.fav) qs.set("favorite", fl.fav === "yes" ? "1" : "0");
    if (fl.failed) qs.set("status", "error");
    if (fl.q) qs.set("q", fl.q);
    api<{ generations: Generation[] }>(`/api/generations?${qs}`)
      .then((r) => setGens(r.generations))
      .catch((e: Error) => toast.error(e.message))
      .finally(() => setLoading(false));
  }, [fl]);

  function filter(patch: Partial<Filters>) {
    sel.stop();
    setFl((f) => ({ ...f, ...patch }));
  }
  const anyFilter = !!(fl.preset || fl.modifier || fl.source || fl.fav || fl.failed || fl.q);
  function clearFilters() {
    setSearch("");
    filter({ preset: null, modifier: null, ...NO_FILTERS });
  }

  // Con el filtro Favoritos / No favoritos, lo que deja de cumplirlo sale de la lista y de la selección, para no
  // borrar por error un favorito recién marcado (si está abierto en el visor, se queda hasta recargar).
  const fitsFav = (favorite: number | undefined) => fl.fav === null || (fl.fav === "yes") === !!favorite;
  function dropUnfit(ids: Set<string>, favorite: number) {
    if (fitsFav(favorite)) return;
    sel.setIds((cur) => new Set([...cur].filter((id) => !ids.has(id))));
    if (!openId || !ids.has(openId)) drop([...ids]);
  }

  async function toggleFavorite(g: Generation) {
    const next = g.favorite ? 0 : 1;
    setGens((all) => all.map((x) => (x.id === g.id ? { ...x, favorite: next } : x)));
    try {
      await api(`/api/generations/${g.id}`, { method: "PATCH", body: jsonBody({ favorite: !!next }) });
      dropUnfit(new Set([g.id]), next);
    } catch (e) {
      toast.error((e as Error).message);
      setGens((all) => all.map((x) => (x.id === g.id ? { ...x, favorite: g.favorite } : x)));
    }
  }

  async function setFavorite(ids: string[], favorite: boolean) {
    setBusy(true);
    const r = await runBatch(ids, (id) => api(`/api/generations/${id}`, { method: "PATCH", body: jsonBody({ favorite }) }));
    setBusy(false);
    const ok = new Set(r.done);
    setGens((all) => all.map((g) => (ok.has(g.id) ? { ...g, favorite: +favorite } : g)));
    dropUnfit(ok, +favorite);
    report(r, favorite ? "marcado como favorito" : "quitado de favoritos", favorite ? "marcados como favoritos" : "quitados de favoritos");
  }

  const preset = presets.find((p) => p.id === presetId) ?? null;
  const active = useMemo(() => used.find((m) => m.id === modifierId), [used, modifierId]);
  const withResults = presets.filter((p) => (p.result_count ?? 0) > 0 || p.id === presetId);
  const { shown, hasMore, more, sentinel } = usePaged(gens, JSON.stringify(fl), 40);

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
            {anyFilter
              ? `${loading ? "Buscando…" : `${gens.length}${gens.length === 200 ? "+" : ""} resultado${gens.length === 1 ? "" : "s"}`}${preset ? ` · preset “${preset.name}”` : ""}${active ? ` · “${active.text}”` : ""}${fl.source ? " · con esa referencia" : ""}${fl.fav === "yes" ? " · favoritos" : fl.fav === "no" ? " · no favoritos" : ""}${fl.failed ? " · fallidos" : ""}`
              : "Busca o filtra por preset, imagen de referencia o modificador."}
          </p>
        </div>
        <SelectToggle sel={sel} disabled={loading || gens.length === 0} />
      </header>

      <AdSlot slot={AD_SLOTS.gallery} className="min-h-[90px]" />

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-0 flex-1 basis-60">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar en prompts y modificadores"
            aria-label="Buscar resultados"
            className="h-10 pr-9 pl-9"
          />
          {search && (
            <button
              type="button"
              aria-label="Borrar búsqueda"
              onClick={() => setSearch("")}
              className="absolute top-1/2 right-2 flex size-6 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground hover:bg-muted"
            >
              <X className="size-3.5" />
            </button>
          )}
        </div>
        <Chip active={fl.fav === "yes"} aria-pressed={fl.fav === "yes"} onClick={() => filter({ fav: fl.fav === "yes" ? null : "yes", failed: false })} className="h-10">
          <Heart className={cn("size-4", fl.fav === "yes" && "fill-current")} /> Favoritos
        </Chip>
        <Chip active={fl.fav === "no"} aria-pressed={fl.fav === "no"} onClick={() => filter({ fav: fl.fav === "no" ? null : "no" })} className="h-10">
          <HeartOff className="size-4" /> No favoritos
        </Chip>
        <Chip active={fl.failed} aria-pressed={fl.failed} onClick={() => filter({ failed: !fl.failed, fav: fl.fav === "yes" ? null : fl.fav })} className="h-10">
          <AlertCircle className="size-4" /> Fallidos
        </Chip>
        {anyFilter && (
          <Button variant="ghost" className="h-10" onClick={clearFilters}>
            <X /> Limpiar filtros
          </Button>
        )}
      </div>

      {withResults.length > 0 && (
        <section className="space-y-1.5">
          <h2 className="text-xs font-semibold text-muted-foreground uppercase">Presets</h2>
          <ChipRow>
            {withResults.map((p) => (
              <Chip key={p.id} active={presetId === p.id} aria-pressed={presetId === p.id} onClick={() => filter({ preset: presetId === p.id ? null : p.id })} className="max-w-60 pl-1">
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

      {sources.length > 0 && (
        <section className="space-y-1.5">
          <h2 className="text-xs font-semibold text-muted-foreground uppercase">Imagen de referencia</h2>
          <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
            {sources.slice(0, 80).map((r) => {
              const on = source === r.file;
              return (
                <button
                  key={r.file}
                  type="button"
                  aria-pressed={on}
                  title={`${r.uses} resultado${r.uses === 1 ? "" : "s"} con esta referencia`}
                  onClick={() => filter({ source: on ? null : r.file })}
                  className={cn(
                    "relative size-14 shrink-0 overflow-hidden rounded-xl border-2 bg-muted transition",
                    on ? "border-primary ring-2 ring-primary/40" : "border-transparent opacity-80 hover:opacity-100",
                  )}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={thumbUrl(r.file)} alt="" loading="lazy" className="size-full object-cover" />
                  <span className="absolute right-0.5 bottom-0.5 rounded bg-black/70 px-1 text-[10px] leading-4 text-white">{r.uses}</span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {used.length > 0 && (
        <section className="space-y-1.5">
          <h2 className="text-xs font-semibold text-muted-foreground uppercase">Modificadores</h2>
          <ChipRow>
            {used.map((m) => (
              <Chip key={m.id} active={modifierId === m.id} aria-pressed={modifierId === m.id} onClick={() => filter({ modifier: modifierId === m.id ? null : m.id })} className="max-w-56">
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
            {anyFilter ? "Ningún resultado coincide con estos filtros." : "Aún no hay resultados. Genera tu primera imagen en el Studio."}
          </p>
        )}
        {!loading &&
          shown.map((g) => {
            const picked = sel.ids.has(g.id);
            return (
              <div key={g.id} className="group relative">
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
                  {g.is_public === 1 && <Globe className="absolute bottom-2 left-2 size-4 text-white drop-shadow" aria-label="Público" />}
                </button>
                {g.result_file && !sel.on && <FavoriteButton on={!!g.favorite} onClick={() => toggleFavorite(g)} />}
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

      <SelectionBar sel={sel} allIds={gens.filter((g) => fitsFav(g.favorite)).map((g) => g.id)} busy={busy}>
        {busy && <Loader2 className="size-4 animate-spin self-center" />}
        {presetId && (
          <Button size="sm" variant="outline" disabled={busy || !ids.length} onClick={() => unlink(ids)}>
            <Unlink /> Quitar del preset
          </Button>
        )}
        <Button size="sm" variant="outline" disabled={busy || !ids.length} onClick={() => setFavorite(ids, true)}>
          <Heart /> Favoritos
        </Button>
        <Button size="sm" variant="outline" disabled={busy || !ids.length} onClick={() => setFavorite(ids, false)}>
          <HeartOff /> Quitar favoritos
        </Button>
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
        onFavorite={toggleFavorite}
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
          // Ver todos los resultados de ese modificador: reemplaza los demás filtros.
          setSearch("");
          filter({ preset: null, modifier: id, ...NO_FILTERS });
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
