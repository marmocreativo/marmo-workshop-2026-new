"use client";

import { useEffect, useRef, useState } from "react";
import { Bookmark, Loader2, PenLine, ScanLine, Trash2, Undo2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { api, thumbUrl } from "@/lib/client";
import type { CommunityPreset, SourceImage } from "@/lib/types";
import { cn } from "@/lib/utils";
import { ModifierEditor } from "./modifier-editor";
import { ModifierBrowser } from "./modifier-picker";
import { CommunityPresetCards, PresetCards, PresetSaveDialog } from "./preset-cards";
import { PresetFilterBar, filterPresets } from "./preset-filter";
import { PresetTransfer } from "./preset-transfer";
import type { StudioState } from "./use-studio";

type Tab = "mods" | "presets" | "images";
const TABS: [Tab, string][] = [
  ["presets", "Presets"],
  ["mods", "Modificadores"],
  ["images", "Imágenes"],
];

// Biblioteca del Studio: modificadores, presets e imágenes usadas. Va en una columna (escritorio) o en un drawer (móvil).
export function LibraryPanel({ s, onClose, className }: { s: StudioState; onClose?: () => void; className?: string }) {
  const [tabRaw, setTab] = useState<Tab>("presets");
  // Filtro, Producto y Ocio solo usan presets: la pestaña de modificadores es del Estudio Pro.
  const tabs = s.mode === "pro" ? TABS : TABS.filter(([k]) => k !== "mods");
  const tab: Tab = tabs.some(([k]) => k === tabRaw) ? tabRaw : "presets";
  const [editorOpen, setEditorOpen] = useState(false);
  const [editorMode, setEditorMode] = useState<"write" | "analyze">("write");
  const openEditor = (m: "write" | "analyze") => {
    setEditorMode(m);
    setEditorOpen(true);
  };
  const [saveOpen, setSaveOpen] = useState(false);
  const copyRef = useRef<HTMLInputElement>(null);
  const [copying, setCopying] = useState(false);
  const [trash, setTrash] = useState(false);
  const [community, setCommunity] = useState<CommunityPreset[]>([]);

  // Presets públicos de la comunidad, para empezar sin tener que armar nada.
  useEffect(() => {
    api<{ presets: CommunityPreset[] }>("/api/community/presets")
      .then((r) => setCommunity(r.presets))
      .catch(() => {});
  }, []);

  // Búsqueda y etiqueta de los presets; se reinician al cambiar de modo.
  const [filter, setFilter] = useState({ mode: s.mode, search: "", tag: null as string | null });
  const f = filter.mode === s.mode ? filter : { mode: s.mode, search: "", tag: null };
  const chip = s.modeTags.find((c) => c.key === f.tag) ?? null;
  // Los de la comunidad que ya copiaste no se repiten: se ve solo tu copia.
  const copied = new Set(s.presets.map((p) => p.source_id).filter(Boolean));
  const modeCommunity = filterPresets(
    community.filter((p) => p.mode === s.mode && !p.saved && !copied.has(p.id)),
    f.search,
    chip,
  ).slice(0, 24);
  const myPresets = filterPresets(s.modePresets, f.search, chip);
  const filtering = !!f.search.trim() || !!chip;
  // Referencias: todas las del usuario (no solo las de los últimos resultados); se recargan con cada resultado nuevo.
  const [sources, setSources] = useState<SourceImage[] | null>(null);
  const [refLimit, setRefLimit] = useState(REF_PAGE);
  const gensCount = s.gens.length;
  useEffect(() => {
    if (tab !== "images") return;
    api<{ sources: SourceImage[] }>("/api/generations/sources")
      .then((r) => setSources(r.sources))
      .catch(() => setSources([]));
  }, [tab, gensCount]);
  const refFiles = new Set((sources ?? []).map((r) => r.file));
  const liveRefs = (sources ?? []).filter((r) => !r.deleted);
  const trashRefs = (sources ?? []).filter((r) => !!r.deleted);
  // Pocos resultados recientes, separados de las referencias (y sin repetir los que ya se usaron como referencia).
  const recent: { id: string; file: string }[] = [];
  for (const g of s.gens) {
    if (recent.length >= RECENT_RESULTS) break;
    if (g.kind === "image" && g.result_file && !refFiles.has(g.result_file) && !recent.some((r) => r.file === g.result_file))
      recent.push({ id: g.id, file: g.result_file });
  }
  function toggleRef(r: SourceImage) {
    s.setSourceDeleted(r.id, !r.deleted);
    setSources((list) => list?.map((x) => (x.file === r.file ? { ...x, deleted: r.deleted ? 0 : 1 } : x)) ?? null);
  }
  const pickImage = (file: string) => {
    s.useStoredFile(file);
    onClose?.();
  };
  const canSavePreset = s.selected.size > 0 || s.freeText.trim().length > 0;

  return (
    <div className={cn("flex min-h-0 flex-1 flex-col gap-3", className)}>
      <header className="flex h-8 shrink-0 items-center justify-between">
        <h2 className="text-lg font-semibold tracking-tight">Biblioteca</h2>
        {tab === "presets" && (
          <Button variant="outline" size="sm" disabled={!canSavePreset} onClick={() => setSaveOpen(true)}>
            <Bookmark /> Guardar actual
          </Button>
        )}
      </header>

      <div className={cn("grid shrink-0 gap-1 rounded-xl bg-muted p-1 text-sm font-medium", tabs.length === 3 ? "grid-cols-3" : "grid-cols-2")}>
        {tabs.map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => setTab(k)}
            className={cn("h-8 rounded-lg px-1 text-[13px]", tab === k ? "bg-background shadow-sm" : "text-muted-foreground")}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "mods" && (
        <>
          {/* La lista termina antes del fondo: abajo quedan fijos los accesos para crear modificadores. */}
          <ModifierBrowser focused categories={s.modeCategories} modifiers={s.modeModifiers} selected={s.selected} onToggle={s.toggle} onFavorite={s.toggleModifierFavorite} />
          <div className="grid shrink-0 grid-cols-2 gap-2 border-t pt-3">
            <button
              type="button"
              onClick={() => openEditor("write")}
              className="flex h-24 flex-col items-center justify-center gap-2 rounded-2xl bg-muted px-2 text-center text-sm leading-tight font-medium transition-colors hover:bg-primary hover:text-primary-foreground"
            >
              <PenLine className="size-6" />
              Escribir un nuevo modificador
            </button>
            <button
              type="button"
              onClick={() => openEditor("analyze")}
              className="flex h-24 flex-col items-center justify-center gap-2 rounded-2xl bg-muted px-2 text-center text-sm leading-tight font-medium transition-colors hover:bg-primary hover:text-primary-foreground"
            >
              <ScanLine className="size-6" />
              Analizar imagen y obtén modificadores
            </button>
          </div>
        </>
      )}

      {tab === "presets" && (
        <>
          <PresetFilterBar
            className="shrink-0"
            search={f.search}
            onSearch={(search) => setFilter({ ...f, search })}
            chips={s.modeTags}
            tag={f.tag}
            onTag={(tag) => setFilter({ ...f, tag })}
          />
          {/* Solo la lista de presets hace scroll; las acciones quedan fijas abajo. */}
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto pb-2">
            {s.tour.step === "preset" && (
              <p className="rounded-xl bg-primary px-3 py-2 text-sm font-medium text-primary-foreground">
                {modeCommunity.length > 0 || s.modePresets.length > 0 ? "Toca un preset" : "Elige un modificador en Modificadores"}
              </p>
            )}
            {filtering && myPresets.length === 0 && modeCommunity.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">Ningún preset coincide con la búsqueda.</p>
            ) : (filtering && myPresets.length === 0) ? null : (
            <PresetCards
              presets={myPresets}
              activeId={s.appliedPresetId}
              results={s.presetResults}
              onFavorite={s.togglePresetFavorite}
              onApply={(p) => {
                // Tocar el preset ya aplicado lo deselecciona (y no cierra el panel).
                if (s.togglePreset(p)) onClose?.();
              }}
              onDelete={s.deletePreset}
              onTogglePublic={(p) => s.setPresetPublic(p.id, !p.is_public)}
            />
            )}
            {modeCommunity.length > 0 && (
              <section className="space-y-2">
                <h3 className="text-xs font-semibold text-muted-foreground uppercase">De la comunidad</h3>
                <CommunityPresetCards
                  presets={modeCommunity}
                  onUse={async (p) => {
                    await s.applyCommunityPreset(p);
                    onClose?.();
                  }}
                />
              </section>
            )}
          </div>
          <div className="flex shrink-0 flex-col gap-2 border-t pt-3">
            {/* Copiar desde imagen: analiza una foto y crea un preset optimizado para este modo. */}
            <input
              ref={copyRef}
              type="file"
              accept="image/*"
              hidden
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (!f) return;
                setCopying(true);
                await s.presetFromImage(f);
                setCopying(false);
              }}
            />
            <button
              type="button"
              disabled={copying}
              onClick={() => copyRef.current?.click()}
              title={`Elige una foto: se analiza y se crea un preset de ${s.modeDef.label} con su estilo (cuesta tokens de análisis)`}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-primary/50 text-sm font-medium text-primary transition-colors hover:bg-primary/10 disabled:opacity-60"
            >
              {copying ? <Loader2 className="size-5 animate-spin" /> : <ScanLine className="size-5" />}
              {copying ? "Analizando imagen…" : "Copiar desde imagen"}
            </button>
            <div className="flex justify-center">
              <PresetTransfer mode={s.mode} onImported={s.refresh} />
            </div>
          </div>
        </>
      )}

      {tab === "images" && (
        <>
          <div className="flex shrink-0 items-center justify-between text-xs">
            <span className="text-muted-foreground">{trash ? "Referencias eliminadas" : "Toca una imagen para editarla"}</span>
            {(trash || trashRefs.length > 0) && (
              <button type="button" onClick={() => setTrash((t) => !t)} className="flex items-center gap-1 font-medium text-primary">
                {trash ? (
                  "Volver"
                ) : (
                  <>
                    <Trash2 className="size-3" /> Eliminadas ({trashRefs.length})
                  </>
                )}
              </button>
            )}
          </div>
          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto pb-2">
            {sources === null ? (
              <p className="py-10 text-center text-sm text-muted-foreground">Cargando…</p>
            ) : trash ? (
              trashRefs.length === 0 ? (
                <p className="py-10 text-center text-sm text-muted-foreground">La papelera está vacía.</p>
              ) : (
                <ul className="grid grid-cols-3 gap-2">
                  {trashRefs.map((r) => (
                    <ImageTile key={r.file} file={r.file} kind="Referencia" dim action={{ label: "Restaurar", icon: <Undo2 className="size-3.5" />, onClick: () => toggleRef(r) }} />
                  ))}
                </ul>
              )
            ) : liveRefs.length === 0 && recent.length === 0 ? (
              <p className="py-10 text-center text-sm text-muted-foreground">Aún no has usado imágenes.</p>
            ) : (
              <>
                {liveRefs.length > 0 && (
                  <section className="space-y-2">
                    <h3 className="text-xs font-semibold text-muted-foreground uppercase">Referencias ({liveRefs.length})</h3>
                    <ul className="grid grid-cols-3 gap-2">
                      {liveRefs.slice(0, refLimit).map((r) => (
                        <ImageTile
                          key={r.file}
                          file={r.file}
                          kind="Referencia"
                          onUse={() => pickImage(r.file)}
                          action={{ label: "Quitar de la biblioteca", icon: <X className="size-3.5" />, onClick: () => toggleRef(r) }}
                        />
                      ))}
                    </ul>
                    {liveRefs.length > refLimit && (
                      <Button variant="outline" size="sm" className="w-full" onClick={() => setRefLimit((n) => n + REF_PAGE)}>
                        Mostrar más ({liveRefs.length - refLimit})
                      </Button>
                    )}
                  </section>
                )}
                {recent.length > 0 && (
                  <section className="space-y-2">
                    <h3 className="flex items-center gap-2 text-xs font-semibold text-muted-foreground uppercase">
                      <span className="h-px flex-1 bg-border" /> Resultados recientes <span className="h-px flex-1 bg-border" />
                    </h3>
                    <ul className="grid grid-cols-3 gap-2">
                      {recent.map((r) => (
                        <ImageTile key={r.id} file={r.file} kind="Resultado" onUse={() => pickImage(r.file)} />
                      ))}
                    </ul>
                  </section>
                )}
              </>
            )}
          </div>
        </>
      )}

      <ModifierEditor open={editorOpen} onOpenChange={setEditorOpen} initialMode={editorMode} studioMode={s.mode} categories={s.categories} onSaved={s.applyCreated} appliesOnScan selectedCount={s.selected.size} />
      <PresetSaveDialog open={saveOpen} onOpenChange={setSaveOpen} hasImage={!!s.image} materialCount={s.materials.length} tags={s.modeTags} onSave={s.savePreset} />
    </div>
  );
}

const REF_PAGE = 60; // referencias por página
const RECENT_RESULTS = 6; // resultados recientes (dos filas)

function ImageTile({
  file,
  kind,
  onUse,
  action,
  dim,
}: {
  file: string;
  kind: string;
  onUse?: () => void;
  action?: { label: string; icon: React.ReactNode; onClick: () => void };
  dim?: boolean;
}) {
  return (
    <li className="group relative">
      <button
        type="button"
        title={onUse ? `${kind}: usar como foto a editar` : kind}
        disabled={!onUse}
        onClick={onUse}
        className="relative block aspect-square w-full overflow-hidden rounded-xl border bg-muted"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={thumbUrl(file)} alt="" loading="lazy" className={cn("size-full object-cover", dim && "opacity-60")} />
      </button>
      {action && (
        <button
          type="button"
          aria-label={action.label}
          title={action.label}
          onClick={action.onClick}
          className="absolute top-1 right-1 flex size-7 items-center justify-center rounded-full bg-black/70 text-white opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100 max-lg:opacity-100"
        >
          {action.icon}
        </button>
      )}
    </li>
  );
}
