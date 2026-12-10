"use client";

import { useEffect, useState } from "react";
import { Bookmark, BookmarkCheck, Check, ChevronDown, ChevronLeft, ChevronRight, Copy, Download, Globe, Heart, Lock, Recycle, Trash2 } from "lucide-react";
import { confirmAction, toast } from "@/lib/alerts";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { fileUrl, thumbUrl } from "@/lib/client";
import { MODELS } from "@/lib/models";
import { MODES, isMode, type StudioMode } from "@/lib/modes";
import { cn } from "@/lib/utils";
import { CategoryIcon } from "./category-icon";
import { belongsToPreset } from "@/lib/preset-results";
import type { Generation, Preset } from "@/lib/types";
import type { ReusePart } from "./use-studio";

type Props = {
  items: Generation[];
  openId: string | null;
  onOpenChange: (id: string | null) => void;
  onDelete: (id: string) => Promise<void> | void;
  onReuse?: (g: Generation, parts: ReusePart[]) => void;
  onModifierClick?: (modifierId: string) => void;
  /** Texto de ayuda sobre qué hace tocar un modificador (p. ej. agregarlo a la edición). */
  modifierHint?: string;
  /** Modificadores que ya están en la edición actual (se marcan con palomita). */
  activeModifierIds?: Set<string>;
  /** Guarda los modificadores y el prompt manual del resultado como preset (su imagen es la portada) en el modo elegido. */
  onSavePreset?: (g: Generation, name: string, mode: StudioMode) => Promise<void>;
  /** Modo que se propone al guardar como preset (si el resultado no tiene uno). */
  defaultPresetMode?: StudioMode;
  /** Cambia la visibilidad pública del resultado o de su referencia. */
  onVisibility?: (g: Generation, patch: { isPublic?: boolean; sourcePublic?: boolean }) => void;
  /** Vista de comunidad (resultado ajeno): sin borrar, reutilizar ni privacidad. */
  readOnly?: boolean;
  footer?: (g: Generation) => React.ReactNode;
  /** Aviso destacado arriba (lo usa el tutorial). */
  banner?: string;
  /** Presets del usuario: se muestra con cuál se hizo el resultado. */
  presets?: Preset[];
  /** Aplica el preset utilizado (si falta, solo se muestra). */
  onApplyPreset?: (p: Preset) => void;
  /** Texto del botón para aplicar el preset. */
  applyPresetLabel?: string;
  /** Marca o desmarca el resultado como favorito. */
  onFavorite?: (g: Generation) => void;
};

/** Preset con el que se hizo el resultado: el ligado o, si no tiene liga, el que tenga sus mismos modificadores y texto. */
export function presetOfGeneration(g: Generation, presets: Preset[]) {
  if (g.preset_id) return presets.find((p) => p.id === g.preset_id) ?? null;
  if (g.preset_id === "") return null;
  const mod_key = g.modifiers.map((m) => m.modifier_id).sort().join(",");
  return presets.find((p) => belongsToPreset({ preset_id: g.preset_id, free_text: g.free_text, mod_key }, p)) ?? null;
}

const REUSE: { parts: ReusePart[]; label: string }[] = [
  { parts: ["reference", "modifiers", "text", "model"], label: "Todo" },
  { parts: ["reference"], label: "Referencia" },
  { parts: ["result"], label: "Este resultado" },
  { parts: ["modifiers"], label: "Modificadores" },
  { parts: ["text"], label: "Texto" },
  { parts: ["model"], label: "Modelo" },
];

// Botón que se despliega en un campo de nombre y un selector de modo para guardar el resultado como preset.
function SavePresetRow({
  g,
  onSave,
  defaultMode,
}: {
  g: Generation;
  onSave: (g: Generation, name: string, mode: StudioMode) => Promise<void>;
  defaultMode: StudioMode;
}) {
  const [name, setName] = useState<string | null>(null);
  const [mode, setMode] = useState<StudioMode>(isMode(g.mode) ? g.mode : defaultMode);
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (!name?.trim()) return;
    setBusy(true);
    try {
      await onSave(g, name.trim(), mode);
      setName(null);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (name === null) {
    return (
      <Button variant="outline" className="h-10 w-full rounded-xl" onClick={() => setName("")}>
        <Bookmark /> Guardar como preset
      </Button>
    );
  }
  return (
    <div className="space-y-2 rounded-2xl border p-3">
      <p className="text-xs font-semibold text-muted-foreground uppercase">Guardar en</p>
      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4" role="radiogroup" aria-label="Modo del preset">
        {MODES.map((m) => (
          <button
            key={m.id}
            type="button"
            role="radio"
            aria-checked={mode === m.id}
            onClick={() => setMode(m.id)}
            className={cn(
              "h-9 rounded-lg border text-sm font-medium transition-colors",
              mode === m.id ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted",
            )}
          >
            {m.label}
          </button>
        ))}
      </div>
      <div className="flex gap-2">
        <Input
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={60}
          placeholder="Nombre del preset"
          autoFocus
          className="h-10 flex-1 text-base"
          onKeyDown={(e) => e.key === "Enter" && !busy && submit()}
        />
        <Button className="h-10" disabled={busy || !name.trim()} onClick={submit}>
          Guardar
        </Button>
      </div>
    </div>
  );
}

export function GenerationLightbox({
  items,
  openId,
  onOpenChange,
  onDelete,
  onReuse,
  onModifierClick,
  modifierHint,
  activeModifierIds,
  onSavePreset,
  defaultPresetMode = "pro",
  onVisibility,
  readOnly,
  footer,
  banner,
  presets,
  onApplyPreset,
  applyPresetLabel = "Aplicar",
  onFavorite,
}: Props) {
  const index = items.findIndex((g) => g.id === openId);
  const g = index >= 0 ? items[index] : null;
  // Prompt y modificadores van plegados; se guardan por resultado para que al cambiar de imagen vuelvan a plegarse.
  const [promptOpen, setPromptOpen] = useState<string | null>(null);
  const [modsOpen, setModsOpen] = useState<string | null>(null);

  const go = (delta: number) => {
    const next = items[index + delta];
    if (next) onOpenChange(next.id);
  };

  useEffect(() => {
    if (!g) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft") go(-1);
      if (e.key === "ArrowRight") go(1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [g?.id, index, items]);

  const modelLabel = (id: string) => MODELS.find((m) => m.id === id)?.label ?? id;
  const usedPreset = g && presets ? presetOfGeneration(g, presets) : null;
  const usedCover = usedPreset ? (usedPreset.ref_file ?? usedPreset.results?.[0]?.file ?? null) : null;

  async function remove() {
    if (!g || !(await confirmAction("Esta acción no se puede deshacer.", { title: "¿Eliminar este resultado?", confirmText: "Eliminar", danger: true }))) return;
    const next = items[index + 1] ?? items[index - 1];
    await onDelete(g.id);
    onOpenChange(next?.id ?? null);
  }

  return (
    <Dialog open={!!g} onOpenChange={(o) => !o && onOpenChange(null)}>
      <DialogContent className="max-h-[92dvh] max-w-[calc(100%-1rem)] overflow-y-auto p-3 sm:max-w-5xl lg:p-4">
        {banner && (
          <p className="rounded-xl bg-primary px-3 py-2 text-sm font-medium text-primary-foreground">{banner}</p>
        )}
        {g && (
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
            <div className="relative flex items-center justify-center overflow-hidden rounded-2xl bg-black">
              {g.result_file ? (
                g.kind === "video" ? (
                  <video src={fileUrl(g.result_file)} controls playsInline className="max-h-[78dvh] w-full" />
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={fileUrl(g.result_file)} alt="Resultado" className="max-h-[78dvh] w-full object-contain" />
                )
              ) : (
                <p className="p-10 text-sm text-muted-foreground">{g.error ?? "Sin resultado"}</p>
              )}
              {index > 0 && (
                <button
                  type="button"
                  aria-label="Anterior"
                  onClick={() => go(-1)}
                  className="absolute top-1/2 left-2 flex size-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/60 text-white"
                >
                  <ChevronLeft />
                </button>
              )}
              {index < items.length - 1 && (
                <button
                  type="button"
                  aria-label="Siguiente"
                  onClick={() => go(1)}
                  className="absolute top-1/2 right-2 flex size-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/60 text-white"
                >
                  <ChevronRight />
                </button>
              )}
            </div>

            <div className="flex min-w-0 flex-col gap-4 lg:max-h-[78dvh] lg:overflow-y-auto lg:pr-1">
              <div className="flex items-start justify-between gap-3 pr-8">
                <div className="min-w-0">
                  <DialogTitle className="text-lg">{modelLabel(g.model)}</DialogTitle>
                  <DialogDescription>
                    {new Date(g.created_at).toLocaleString("es-MX")}
                    {g.aspect_ratio && ` · Proporción ${g.aspect_ratio === "auto" ? "automática" : g.aspect_ratio}`}
                    {g.tokens_spent ? ` · ${g.tokens_spent} tokens` : ""}
                  </DialogDescription>
                </div>
                {onFavorite && !readOnly && g.result_file && (
                  <Button
                    variant="outline"
                    size="icon"
                    className={cn("shrink-0 rounded-full", g.favorite && "border-rose-500/60 bg-rose-500/10")}
                    aria-pressed={!!g.favorite}
                    aria-label={g.favorite ? "Quitar de favoritos" : "Marcar como favorito"}
                    title={g.favorite ? "Quitar de favoritos" : "Marcar como favorito"}
                    onClick={() => onFavorite(g)}
                  >
                    <Heart className={cn(g.favorite && "fill-rose-500 text-rose-500")} />
                  </Button>
                )}
              </div>

              {g.source_file && (
                <section className="space-y-2">
                  <h3 className="text-xs font-semibold text-muted-foreground uppercase">Imagen de referencia</h3>
                  <a href={fileUrl(g.source_file)} target="_blank" rel="noreferrer" className="block w-fit">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={thumbUrl(g.source_file)} alt="Referencia" className="h-28 rounded-xl border object-cover" />
                  </a>
                </section>
              )}

              {usedPreset && (
                <section className="space-y-2">
                  <h3 className="text-xs font-semibold text-muted-foreground uppercase">Preset utilizado</h3>
                  <button
                    type="button"
                    disabled={!onApplyPreset}
                    onClick={() => {
                      onApplyPreset?.(usedPreset);
                      onOpenChange(null);
                    }}
                    className="flex w-full items-center gap-3 rounded-xl border p-2 text-left transition-colors enabled:hover:bg-muted disabled:cursor-default"
                  >
                    {usedCover ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={thumbUrl(usedCover)} alt="" className="size-12 shrink-0 rounded-lg object-cover" />
                    ) : (
                      <span className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-muted">
                        <BookmarkCheck className="size-5 text-muted-foreground" />
                      </span>
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{usedPreset.name}</span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {MODES.find((m) => m.id === usedPreset.mode)?.label ?? usedPreset.mode} · {usedPreset.modifier_ids.length} modificador
                        {usedPreset.modifier_ids.length === 1 ? "" : "es"}
                      </span>
                    </span>
                    {onApplyPreset && (
                      <span className="inline-flex h-8 shrink-0 items-center rounded-lg bg-primary px-3 text-xs font-medium text-primary-foreground">
                        {applyPresetLabel}
                      </span>
                    )}
                  </button>
                </section>
              )}

              <section className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-muted-foreground uppercase">Prompt completo</h3>
                  <button
                    type="button"
                    className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
                    onClick={() => navigator.clipboard.writeText(g.prompt).then(() => toast.success("Prompt copiado"))}
                  >
                    <Copy className="size-3" /> Copiar
                  </button>
                </div>
                <div className="rounded-xl bg-muted p-3 text-sm">
                  <p className={cn("whitespace-pre-wrap", promptOpen !== g.id && "line-clamp-3")}>{g.prompt}</p>
                  {g.prompt.length > 160 && (
                    <button
                      type="button"
                      onClick={() => setPromptOpen(promptOpen === g.id ? null : g.id)}
                      className="mt-1 text-xs font-medium text-primary hover:underline"
                    >
                      {promptOpen === g.id ? "Ver menos" : "Leer más"}
                    </button>
                  )}
                </div>
              </section>

              {g.modifiers.length > 0 && (
                <section className="space-y-2">
                  <button
                    type="button"
                    aria-expanded={modsOpen === g.id}
                    onClick={() => setModsOpen(modsOpen === g.id ? null : g.id)}
                    className="flex w-full items-center justify-between rounded-xl border px-3 py-2 text-left text-xs font-semibold text-muted-foreground uppercase hover:bg-muted"
                  >
                    Modificadores ({g.modifiers.length})
                    <ChevronDown className={cn("size-4 transition-transform", modsOpen === g.id && "rotate-180")} />
                  </button>
                  {modsOpen === g.id && (
                    <>
                      {modifierHint && onModifierClick && <p className="text-xs text-muted-foreground">{modifierHint}</p>}
                      <ul className="space-y-1.5">
                        {g.modifiers.map((m) => {
                          const on = activeModifierIds?.has(m.modifier_id);
                          return (
                            <li key={m.modifier_id}>
                              <button
                                type="button"
                                disabled={!onModifierClick}
                                onClick={() => onModifierClick?.(m.modifier_id)}
                                className={cn(
                                  "flex w-full items-start gap-2 rounded-xl px-3 py-2 text-left text-sm transition-colors disabled:cursor-default",
                                  on ? "bg-primary text-primary-foreground" : "bg-primary/10 text-foreground enabled:hover:bg-primary/20",
                                )}
                              >
                                <CategoryIcon slug={m.category_slug} className={cn("mt-0.5 size-4 shrink-0", !on && "text-primary")} />
                                <span className="min-w-0 flex-1">{m.text}</span>
                                {on && <Check className="mt-0.5 size-4 shrink-0" aria-label="Ya en la edición" />}
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    </>
                  )}
                </section>
              )}

              {g.error && <p className="text-sm text-destructive">{g.error}</p>}

              {!readOnly && onVisibility && (
                <section className="space-y-3 rounded-2xl border p-3">
                  <h3 className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground uppercase">
                    {g.is_public || g.source_public ? <Globe className="size-3.5" /> : <Lock className="size-3.5" />}
                    Privacidad
                  </h3>
                  <label className="flex items-center justify-between gap-3 text-sm">
                    <span>
                      Resultado público
                      <span className="block text-xs text-muted-foreground">
                        Otros verán la imagen, el prompt y los modificadores.
                      </span>
                    </span>
                    <Switch checked={!!g.is_public} onCheckedChange={(v) => onVisibility(g, { isPublic: v })} />
                  </label>
                  {g.source_file && !g.source_deleted_at && (
                    <label className="flex items-center justify-between gap-3 text-sm">
                      <span>
                        Referencia pública
                        <span className="block text-xs text-muted-foreground">Comparte también la foto original.</span>
                      </span>
                      <Switch checked={!!g.source_public} onCheckedChange={(v) => onVisibility(g, { sourcePublic: v })} />
                    </label>
                  )}
                </section>
              )}

              {onSavePreset && !readOnly && g.result_file && g.kind === "image" && (g.modifiers.length > 0 || g.free_text) && (
                <SavePresetRow key={g.id} g={g} onSave={onSavePreset} defaultMode={defaultPresetMode} />
              )}

              {onReuse && !readOnly && (
                <section className="space-y-2">
                  <h3 className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground uppercase">
                    <Recycle className="size-3.5" /> Reutilizar en el editor
                  </h3>
                  <div className="flex flex-wrap gap-1.5">
                    {REUSE.filter(
                      (r) =>
                        (!r.parts.includes("result") || (g.kind === "image" && g.result_file)) &&
                        (!r.parts.includes("modifiers") || g.modifiers.length > 0 || r.parts.length > 1),
                    ).map((r) => (
                      <Button
                        key={r.label}
                        size="sm"
                        variant={r.label === "Todo" ? "default" : "outline"}
                        onClick={() => {
                          onReuse(g, r.parts);
                          onOpenChange(null);
                        }}
                      >
                        {r.label}
                      </Button>
                    ))}
                  </div>
                </section>
              )}

              <div className="mt-auto flex gap-2 pt-2">
                {g.result_file && (
                  <a
                    href={fileUrl(g.result_file)}
                    download
                    className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-xl border text-sm font-medium"
                  >
                    <Download className="size-4" /> Descargar
                  </a>
                )}
                {!readOnly && (
                  <Button variant="destructive" className="h-10 flex-1 rounded-xl" onClick={remove}>
                    <Trash2 /> Eliminar
                  </Button>
                )}
              </div>
              {footer?.(g)}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
