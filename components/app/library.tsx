"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  Bookmark,
  Globe,
  Images,
  Loader2,
  Lock,
  Pencil,
  Plus,
  ScanSearch,
  Star,
  Trash2,
  Wand2,
  X,
} from "lucide-react";
import { confirmAction, toast } from "@/lib/alerts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { api, fileUrl, jsonBody, runBatch, thumbUrl } from "@/lib/client";
import { cn } from "@/lib/utils";
import type { Modifier, Preset } from "@/lib/types";
import { CategorySelect } from "./category-select";
import { ModifierEditor } from "./modifier-editor";
import { PresetEditor } from "./preset-editor";
import { PresetFilterBar, filterPresets } from "./preset-filter";
import { tagsForMode } from "@/lib/preset-tags";
import { PresetTransfer } from "./preset-transfer";
import {
  SelectBox,
  SelectToggle,
  SelectionBar,
  useSelection,
} from "./selection";
import { useLibrary } from "./use-library";
import { usePaged } from "./use-paged";

/** Aviso del resultado de una acción en lote. */
function report(r: { done: string[]; failed: number }, what: string) {
  if (r.done.length) toast.success(`${r.done.length} ${what}`);
  if (r.failed) toast.error(`${r.failed} no se pudieron procesar`);
}

export function Library() {
  const { categories, modifiers, presets, tags, loading, refresh, setModifiers } =
    useLibrary();
  // Buscador y carrete de etiquetas (aquí se ven todos los modos: todas las etiquetas).
  const [presetSearch, setPresetSearch] = useState("");
  const [presetTag, setPresetTag] = useState<string | null>(null);
  const tagChips = useMemo(() => tagsForMode(tags, "pro"), [tags]);
  const tagName = useMemo(() => new Map(tags.map((t) => [t.id, t.name])), [tags]);
  const shownPresets = useMemo(
    () => filterPresets(presets, presetSearch, tagChips.find((c) => c.key === presetTag) ?? null),
    [presets, presetSearch, presetTag, tagChips],
  );
  // Se abre en Presets; los modificadores se cargan por partes (pueden ser cientos con imágenes).
  const [view, setViewRaw] = useState<"mods" | "presets">("presets");
  const sel = useSelection();
  const [busy, setBusy] = useState(false);
  const setView = (v: "mods" | "presets") => {
    sel.stop();
    setViewRaw(v);
  };
  const [editingPreset, setEditingPreset] = useState<Preset | null>(null);
  const [tab, setTab] = useState("all");
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<Modifier | null>(null);
  const [newCat, setNewCat] = useState<string | null>(null);

  const list = useMemo(() => {
    const filtered = modifiers.filter((m) =>
      tab === "all" || tab === "new"
        ? true
        : tab === "favs"
          ? m.favorite === 1
          : m.category_id === tab,
    );
    return tab === "new"
      ? [...filtered].sort((a, b) => b.created_at - a.created_at)
      : filtered;
  }, [modifiers, tab]);
  const {
    shown: pagedShown,
    hasMore: pagedHasMore,
    more: pagedMore,
    sentinel: pagedSentinel,
    total: pagedTotal,
  } = usePaged(list, tab, 20);

  // ── Acciones en lote ──
  async function batch(
    ids: string[],
    fn: (id: string) => Promise<unknown>,
    what: string,
  ) {
    setBusy(true);
    const r = await runBatch(ids, fn);
    setBusy(false);
    report(r, what);
    sel.clear();
    await refresh();
  }
  const patchPresets = (ids: string[], body: object, what: string) =>
    batch(
      ids,
      (id) =>
        api(`/api/presets/${id}`, { method: "PATCH", body: jsonBody(body) }),
      what,
    );
  const patchMods = (ids: string[], body: object, what: string) =>
    batch(
      ids,
      (id) =>
        api(`/api/modifiers/${id}`, { method: "PATCH", body: jsonBody(body) }),
      what,
    );
  async function deleteMany(ids: string[]) {
    const isPresets = view === "presets";
    if (
      !(await confirmAction(
        isPresets
          ? "Se borrarán de tu biblioteca."
          : "Tus resultados anteriores conservan su registro.",
        {
          title: isPresets
            ? `¿Eliminar ${ids.length} preset${ids.length === 1 ? "" : "s"}?`
            : `¿Quitar ${ids.length} modificador${ids.length === 1 ? "" : "es"} de tu biblioteca?`,
          confirmText: isPresets ? "Eliminar" : "Quitar",
          danger: true,
        },
      ))
    )
      return;
    await batch(
      ids,
      (id) =>
        api(`/api/${isPresets ? "presets" : "modifiers"}/${id}`, {
          method: "DELETE",
        }),
      isPresets ? "presets eliminados" : "modificadores quitados",
    );
  }

  // Quita la relación entre un resultado y un preset: deja de aparecer en él (el resultado no se borra).
  async function unlinkResult(p: Preset, generationId: string) {
    if (
      !(await confirmAction(
        "El resultado se conserva en tu galería; solo deja de aparecer en este preset.",
        {
          title: `¿Quitar este resultado de "${p.name}"?`,
          confirmText: "Quitar del preset",
        },
      ))
    )
      return;
    try {
      await api(`/api/generations/${generationId}`, {
        method: "PATCH",
        body: jsonBody({ unlinkPreset: true }),
      });
      toast.success("Resultado quitado del preset");
      await refresh();
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  async function toggleFav(m: Modifier) {
    const next = m.favorite ? 0 : 1;
    setModifiers((all) =>
      all.map((x) => (x.id === m.id ? { ...x, favorite: next } : x)),
    );
    try {
      await api(`/api/modifiers/${m.id}`, {
        method: "PATCH",
        body: jsonBody({ favorite: !!next }),
      });
    } catch (e) {
      toast.error((e as Error).message);
      refresh();
    }
  }

  async function togglePublic(m: Modifier) {
    const next = m.is_public ? 0 : 1;
    setModifiers((all) =>
      all.map((x) => (x.id === m.id ? { ...x, is_public: next } : x)),
    );
    try {
      await api(`/api/modifiers/${m.id}`, {
        method: "PATCH",
        body: jsonBody({ isPublic: !!next }),
      });
      toast.success(
        next
          ? "Ahora es público: otros usuarios pueden guardarlo"
          : "Ahora es privado",
      );
    } catch (e) {
      toast.error((e as Error).message);
      refresh();
    }
  }

  async function remove(m: Modifier) {
    if (
      !(await confirmAction(
        "Tus resultados anteriores conservan su registro.",
        {
          title: "¿Quitar este modificador de tu biblioteca?",
          confirmText: "Quitar",
          danger: true,
        },
      ))
    )
      return;
    try {
      await api(`/api/modifiers/${m.id}`, { method: "DELETE" });
      setModifiers((all) => all.filter((x) => x.id !== m.id));
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  async function togglePresetPublic(p: Preset) {
    try {
      await api(`/api/presets/${p.id}`, {
        method: "PATCH",
        body: jsonBody({ isPublic: !p.is_public }),
      });
      toast.success(
        p.is_public
          ? "Ahora es privado"
          : "Ahora es público: otros usuarios pueden guardarlo",
      );
      await refresh();
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  async function removePreset(p: Preset) {
    if (
      !(await confirmAction("Se borrará de tu biblioteca.", {
        title: `¿Eliminar el preset "${p.name}"?`,
        confirmText: "Eliminar",
        danger: true,
      }))
    )
      return;
    try {
      await api(`/api/presets/${p.id}`, { method: "DELETE" });
      await refresh();
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  async function addCategory() {
    if (!newCat?.trim()) return setNewCat(null);
    try {
      await api("/api/categories", {
        method: "POST",
        body: jsonBody({ name: newCat }),
      });
      setNewCat(null);
      await refresh();
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  return (
    <div className="mx-auto flex w-full flex-1 flex-col gap-4 lg:max-w-3xl">
      <header className="flex items-end justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Biblioteca</h1>
          <p className="text-sm text-muted-foreground">
            {modifiers.length} modificadores · {presets.length} presets
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2">
          <SelectToggle
            sel={sel}
            disabled={
              loading ||
              (view === "presets" ? presets.length : list.length) === 0
            }
          />
          {view === "presets" && <PresetTransfer onImported={refresh} />}
          {view === "mods" && (
            <Button
              onClick={() => {
                setEditing(null);
                setEditorOpen(true);
              }}
            >
              <Plus /> Nuevo
            </Button>
          )}
        </div>
      </header>

      <div
        role="tablist"
        className="grid grid-cols-2 gap-1 rounded-xl bg-muted p-1"
      >
        {(
          [
            ["presets", "Presets"],
            ["mods", "Modificadores"],
          ] as const
        ).map(([v, label]) => (
          <button
            key={v}
            type="button"
            role="tab"
            aria-selected={view === v}
            onClick={() => setView(v)}
            className={cn(
              "h-9 rounded-lg text-sm font-medium transition-colors",
              view === v
                ? "bg-background shadow-sm"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {view === "presets" && !loading && presets.length > 0 && (
        <PresetFilterBar
          search={presetSearch}
          onSearch={setPresetSearch}
          chips={tagChips}
          tag={presetTag}
          onTag={setPresetTag}
        />
      )}

      {view === "presets" && (
        <ul className="space-y-2 pb-4">
          {loading &&
            [0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-24 rounded-xl" />
            ))}
          {!loading && presets.length === 0 && (
            <li className="py-12 text-center text-sm text-muted-foreground">
              Aún no tienes presets. Elige modificadores en el Studio y
              guárdalos como preset.
            </li>
          )}
          {!loading && presets.length > 0 && shownPresets.length === 0 && (
            <li className="py-12 text-center text-sm text-muted-foreground">
              Ningún preset coincide con la búsqueda.
            </li>
          )}
          {shownPresets.map((p) => {
            const mods = p.modifier_ids
              .map((id) => modifiers.find((m) => m.id === id))
              .filter((m): m is Modifier => !!m);
            return (
              <li
                key={p.id}
                className={cn(
                  "rounded-xl border bg-card p-3",
                  sel.ids.has(p.id) && "ring-2 ring-primary",
                )}
              >
                <div className="flex gap-3">
                  {sel.on && (
                    <SelectBox
                      checked={sel.ids.has(p.id)}
                      onChange={() => sel.toggle(p.id)}
                      label={`Seleccionar ${p.name}`}
                      className="mt-1"
                    />
                  )}
                  <div className="relative flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-muted">
                    {p.ref_file ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={thumbUrl(p.ref_file)}
                        alt=""
                        loading="lazy"
                        className="size-full object-cover"
                      />
                    ) : (
                      <Bookmark className="size-7 text-muted-foreground/40" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{p.name}</p>
                    {p.tag_ids.some((id) => tagName.has(id)) && (
                      <p className="mt-0.5 flex flex-wrap gap-1">
                        {p.tag_ids
                          .filter((id) => tagName.has(id))
                          .map((id) => (
                            <span
                              key={id}
                              className="rounded-full bg-primary/15 px-2 py-0.5 text-[11px] font-medium text-primary"
                            >
                              {tagName.get(id)}
                            </span>
                          ))}
                      </p>
                    )}
                    {p.free_text && (
                      <p className="mt-0.5 line-clamp-2 text-sm text-muted-foreground">
                        {p.free_text}
                      </p>
                    )}
                    {mods.length > 0 && (
                      <ul className="mt-1.5 flex flex-wrap gap-1">
                        {mods.slice(0, 4).map((m) => (
                          <li
                            key={m.id}
                            className="max-w-full truncate rounded-full bg-muted px-2 py-0.5 text-[11px]"
                          >
                            {m.text}
                          </li>
                        ))}
                        {mods.length > 4 && (
                          <li className="rounded-full bg-muted px-2 py-0.5 text-[11px]">
                            +{mods.length - 4}
                          </li>
                        )}
                      </ul>
                    )}
                  </div>
                </div>
                {(p.results?.length ?? 0) > 0 && (
                  // Resultados hechos con el preset; la ✕ quita la relación para que deje de aparecer aquí.
                  <ul className="mt-3 flex gap-1.5 overflow-x-auto pb-1">
                    {p.results!.map((r) => (
                      <li key={r.id} className="group relative shrink-0">
                        <Link
                          href={`/galeria?preset=${p.id}`}
                          title="Ver resultados de este preset"
                          className="block size-16 overflow-hidden rounded-xl border bg-muted"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={thumbUrl(r.file)}
                            alt="Resultado"
                            loading="lazy"
                            className="size-full object-cover"
                          />
                        </Link>
                        <button
                          type="button"
                          onClick={() => unlinkResult(p, r.id)}
                          aria-label="Quitar este resultado del preset"
                          title="Quitar del preset"
                          className="absolute top-1 right-1 flex size-6 items-center justify-center rounded-full bg-black/75 text-white transition-opacity hover:bg-destructive lg:opacity-0 lg:group-hover:opacity-100 lg:focus-visible:opacity-100"
                        >
                          <X className="size-3.5" />
                        </button>
                      </li>
                    ))}
                    {(p.result_count ?? 0) > p.results!.length && (
                      <li className="shrink-0">
                        <Link
                          href={`/galeria?preset=${p.id}`}
                          className="flex size-16 items-center justify-center rounded-xl border bg-muted text-sm font-medium text-muted-foreground hover:text-foreground"
                        >
                          +{(p.result_count ?? 0) - p.results!.length}
                        </Link>
                      </li>
                    )}
                  </ul>
                )}
                <div className="mt-2 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-xs text-muted-foreground">
                  <span>
                    {p.modifier_ids.length} modificador
                    {p.modifier_ids.length === 1 ? "" : "es"}
                    {(p.result_count ?? 0) > 0 &&
                      ` · ${p.result_count} resultado${p.result_count === 1 ? "" : "s"}`}
                    {p.is_public === 1 && " · público"}
                  </span>
                  <span className="ml-auto flex flex-wrap items-center justify-end gap-1">
                    <button
                      type="button"
                      aria-label={
                        p.is_public ? "Hacer privado" : "Hacer público"
                      }
                      title={
                        p.is_public
                          ? "Público: clic para hacerlo privado"
                          : "Privado: clic para compartirlo"
                      }
                      className={cn(
                        "flex size-8 items-center justify-center rounded-md hover:bg-muted",
                        p.is_public && "text-primary",
                      )}
                      onClick={() => togglePresetPublic(p)}
                    >
                      {p.is_public ? (
                        <Globe className="size-3.5" />
                      ) : (
                        <Lock className="size-3.5" />
                      )}
                    </button>
                    {(p.result_count ?? 0) > 0 && (
                      <Link
                        href={`/galeria?preset=${p.id}`}
                        className="flex h-8 items-center gap-1 rounded-md px-2 hover:bg-muted"
                      >
                        <Images className="size-3.5" /> Resultados
                      </Link>
                    )}
                    <Link
                      href={`/studio?preset=${p.id}`}
                      className="flex h-8 items-center gap-1 rounded-md px-2 font-medium text-primary hover:bg-muted"
                    >
                      <Wand2 className="size-3.5" /> Usar en Studio
                    </Link>
                    <button
                      type="button"
                      aria-label="Editar preset"
                      className="flex size-8 items-center justify-center rounded-md hover:bg-muted"
                      onClick={() => setEditingPreset(p)}
                    >
                      <Pencil className="size-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label="Eliminar preset"
                      className="flex size-8 items-center justify-center rounded-md text-destructive hover:bg-muted"
                      onClick={() => removePreset(p)}
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </span>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {view === "presets" && (
        <SelectionBar sel={sel} allIds={shownPresets.map((p) => p.id)} busy={busy}>
          {busy && <Loader2 className="size-4 animate-spin self-center" />}
          <Button
            size="sm"
            variant="outline"
            disabled={busy || !sel.ids.size}
            onClick={() =>
              patchPresets(
                [...sel.ids],
                { favorite: true },
                "marcados como favoritos",
              )
            }
          >
            <Star /> Favoritos
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={busy || !sel.ids.size}
            onClick={() =>
              patchPresets(
                [...sel.ids],
                { isPublic: true },
                "ahora son públicos",
              )
            }
          >
            <Globe /> Públicos
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={busy || !sel.ids.size}
            onClick={() =>
              patchPresets(
                [...sel.ids],
                { isPublic: false },
                "ahora son privados",
              )
            }
          >
            <Lock /> Privados
          </Button>
          <Button
            size="sm"
            variant="destructive"
            disabled={busy || !sel.ids.size}
            onClick={() => deleteMany([...sel.ids])}
          >
            <Trash2 /> Eliminar
          </Button>
        </SelectionBar>
      )}

      {view === "mods" && (
        <>
          <div className="flex gap-2">
            {newCat === null ? (
              <>
                <CategorySelect
                  className="flex-1"
                  value={tab}
                  onChange={setTab}
                  categories={categories}
                  extra={[
                    { value: "all", label: "Todos" },
                    { value: "new", label: "Más nuevos" },
                    { value: "favs", label: "★ Favoritos" },
                  ]}
                />
                <Button
                  variant="outline"
                  className="h-10 rounded-xl"
                  onClick={() => setNewCat("")}
                >
                  <Plus /> Categoría
                </Button>
              </>
            ) : (
              <form
                className="flex flex-1 gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  addCategory();
                }}
              >
                <Input
                  autoFocus
                  value={newCat}
                  onChange={(e) => setNewCat(e.target.value)}
                  placeholder="Nombre de la categoría"
                  className="h-10 flex-1 rounded-xl text-base"
                />
                <Button type="submit" className="h-10 rounded-xl">
                  Crear
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  className="h-10 rounded-xl"
                  onClick={() => setNewCat(null)}
                >
                  Cancelar
                </Button>
              </form>
            )}
          </div>

          <ul className="space-y-2 pb-4">
            {loading &&
              [0, 1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-20 rounded-xl" />
              ))}
            {!loading && list.length === 0 && (
              <li className="py-12 text-center text-sm text-muted-foreground">
                No hay modificadores en esta vista.
              </li>
            )}
            {pagedShown.map((m) => (
              <li
                key={m.id}
                className={cn(
                  "rounded-xl border bg-card p-3",
                  sel.ids.has(m.id) && "ring-2 ring-primary",
                )}
              >
                <div className="flex items-start gap-2">
                  {sel.on && (
                    <SelectBox
                      checked={sel.ids.has(m.id)}
                      onChange={() => sel.toggle(m.id)}
                      label="Seleccionar modificador"
                    />
                  )}
                  <p className="min-w-0 flex-1 text-sm">{m.text}</p>
                  <button
                    type="button"
                    aria-label="Favorito"
                    onClick={() => toggleFav(m)}
                    className="-m-1 p-1"
                  >
                    <Star
                      className={cn(
                        "size-5",
                        m.favorite
                          ? "fill-accent text-accent"
                          : "text-muted-foreground",
                      )}
                    />
                  </button>
                </div>
                {(m.origin_file || (m.thumbs?.length ?? 0) > 0) && (
                  <div className="mt-3 flex items-center gap-2">
                    {m.origin_file && (
                      <a
                        href={fileUrl(m.origin_file)}
                        target="_blank"
                        rel="noreferrer"
                        title="Imagen de la que salió este modificador (abrir)"
                        className="relative block size-14 shrink-0 overflow-hidden rounded-xl ring-2 ring-primary/60"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={thumbUrl(m.origin_file)}
                          alt="Imagen de origen"
                          loading="lazy"
                          className="size-full object-cover"
                        />
                        <span className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-0.5 bg-black/70 py-0.5 text-[9px] font-medium text-white">
                          <ScanSearch className="size-2.5" /> Origen
                        </span>
                      </a>
                    )}
                    {(m.thumbs?.length ?? 0) > 0 && (
                      <>
                        {m.origin_file && (
                          <span className="h-8 w-px bg-border" />
                        )}
                        <ul className="flex gap-1.5 overflow-hidden">
                          {m.thumbs!.map((f) => (
                            <li key={f}>
                              <Link
                                href={`/galeria?modifier=${m.id}`}
                                title="Ver resultados con este modificador"
                                className="block size-14 overflow-hidden rounded-xl border bg-muted"
                              >
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={thumbUrl(f)}
                                  alt="Resultado"
                                  loading="lazy"
                                  className="size-full object-cover"
                                />
                              </Link>
                            </li>
                          ))}
                        </ul>
                      </>
                    )}
                  </div>
                )}
                <div className="mt-2 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-xs text-muted-foreground">
                  <span>
                    {categories.find((c) => c.id === m.category_id)?.name} ·{" "}
                    {m.usage_count} {m.usage_count === 1 ? "uso" : "usos"}
                    {m.parent_id && " · editado"}
                    {m.is_public === 1 && " · público"}
                  </span>
                  <span className="ml-auto flex flex-wrap items-center justify-end gap-1">
                    {m.usage_count > 0 && (
                      <Link
                        href={`/galeria?modifier=${m.id}`}
                        className="flex h-8 items-center gap-1 rounded-md px-2 hover:bg-muted"
                      >
                        <Images className="size-3.5" /> Resultados
                      </Link>
                    )}
                    <button
                      type="button"
                      aria-label={
                        m.is_public ? "Hacer privado" : "Hacer público"
                      }
                      title={
                        m.is_public
                          ? "Público: clic para hacerlo privado"
                          : "Privado: clic para compartirlo"
                      }
                      className={cn(
                        "flex size-8 items-center justify-center rounded-md hover:bg-muted",
                        m.is_public && "text-primary",
                      )}
                      onClick={() => togglePublic(m)}
                    >
                      {m.is_public ? (
                        <Globe className="size-3.5" />
                      ) : (
                        <Lock className="size-3.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      aria-label="Editar"
                      className="flex size-8 items-center justify-center rounded-md hover:bg-muted"
                      onClick={() => {
                        setEditing(m);
                        setEditorOpen(true);
                      }}
                    >
                      <Pencil className="size-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label="Quitar"
                      className="flex size-8 items-center justify-center rounded-md text-destructive hover:bg-muted"
                      onClick={() => remove(m)}
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </span>
                </div>
              </li>
            ))}
          </ul>
          {!loading && pagedHasMore && (
            <div
              ref={pagedSentinel}
              className="flex flex-col items-center gap-1 pb-4"
            >
              <Button variant="outline" onClick={pagedMore}>
                Mostrar más
              </Button>
              <span className="text-xs text-muted-foreground">
                {pagedShown.length} de {pagedTotal}
              </span>
            </div>
          )}

          <SelectionBar sel={sel} allIds={list.map((m) => m.id)} busy={busy}>
            {busy && <Loader2 className="size-4 animate-spin self-center" />}
            <Button
              size="sm"
              variant="outline"
              disabled={busy || !sel.ids.size}
              onClick={() =>
                patchMods(
                  [...sel.ids],
                  { favorite: true },
                  "marcados como favoritos",
                )
              }
            >
              <Star /> Favoritos
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={busy || !sel.ids.size}
              onClick={() =>
                patchMods(
                  [...sel.ids],
                  { isPublic: true },
                  "ahora son públicos",
                )
              }
            >
              <Globe /> Públicos
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={busy || !sel.ids.size}
              onClick={() =>
                patchMods(
                  [...sel.ids],
                  { isPublic: false },
                  "ahora son privados",
                )
              }
            >
              <Lock /> Privados
            </Button>
            <Button
              size="sm"
              variant="destructive"
              disabled={busy || !sel.ids.size}
              onClick={() => deleteMany([...sel.ids])}
            >
              <Trash2 /> Quitar
            </Button>
          </SelectionBar>
        </>
      )}

      <PresetEditor
        preset={editingPreset}
        onOpenChange={(o) => !o && setEditingPreset(null)}
        categories={categories}
        modifiers={modifiers}
        tags={tags}
        onSaved={refresh}
      />

      <ModifierEditor
        open={editorOpen}
        onOpenChange={setEditorOpen}
        categories={categories}
        defaultCategoryId={
          categories.some((c) => c.id === tab) ? tab : undefined
        }
        editing={editing}
        onSaved={refresh}
      />
    </div>
  );
}
