"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Bookmark, EyeOff, Loader2, Pencil } from "lucide-react";
import { confirmAction, toast } from "@/lib/alerts";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { api, jsonBody, thumbUrl } from "@/lib/client";
import { MODES, type StudioMode } from "@/lib/modes";
import { tagsForMode } from "@/lib/preset-tags";
import type { AdminPreset, Category, Modifier, PresetTag } from "@/lib/types";
import { Chip, ChipRow } from "@/components/app/chip";
import { PresetEditor } from "@/components/app/preset-editor";
import { PresetFilterBar, filterPresets } from "@/components/app/preset-filter";

type Owner = { categories: Category[]; modifiers: Modifier[] };

const date = (n: number) => new Date(n).toLocaleDateString("es-MX", { dateStyle: "medium" });

// Todos los presets públicos de la comunidad: el administrador puede editarlos o quitarlos de la comunidad.
export function PublicPresetsAdmin() {
  const [presets, setPresets] = useState<AdminPreset[] | null>(null);
  const [tags, setTags] = useState<PresetTag[]>([]);
  const [mode, setMode] = useState<StudioMode | "all">("all");
  const [search, setSearch] = useState("");
  const [tag, setTag] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ preset: AdminPreset; owner: Owner } | null>(null);
  const [opening, setOpening] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [p, t] = await Promise.all([
        api<{ presets: AdminPreset[] }>("/api/admin/presets"),
        api<{ tags: PresetTag[] }>("/api/preset-tags").catch(() => ({ tags: [] as PresetTag[] })),
      ]);
      setPresets(p.presets);
      setTags(t.tags);
    } catch (e) {
      toast.error((e as Error).message);
    }
  }, []);
  useEffect(() => {
    void load(); // eslint-disable-line react-hooks/set-state-in-effect -- carga inicial
  }, [load]);

  // "Todos" ofrece todas las etiquetas (igual que Estudio Pro).
  const chips = useMemo(() => tagsForMode(tags, mode === "all" ? "pro" : mode), [tags, mode]);
  const chip = chips.find((c) => c.key === tag) ?? null;
  const shown = useMemo(
    () => filterPresets((presets ?? []).filter((p) => mode === "all" || p.mode === mode), search, chip),
    [presets, mode, search, chip],
  );
  const tagName = (id: string) => tags.find((t) => t.id === id)?.name;

  async function edit(p: AdminPreset) {
    setOpening(p.id);
    try {
      setEditing({ preset: p, owner: await api<Owner>(`/api/admin/presets/${p.id}`) });
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setOpening(null);
    }
  }

  async function unpublish(p: AdminPreset) {
    const ok = await confirmAction(
      "Deja de ser público: su autor lo conserva en su biblioteca y puede volver a publicarlo. Las copias que otros ya hicieron no cambian.",
      { title: `¿Quitar "${p.name}" de la comunidad?`, confirmText: "Quitar", danger: true },
    );
    if (!ok) return;
    try {
      await api(`/api/presets/${p.id}`, { method: "PATCH", body: jsonBody({ isPublic: false }) });
      setPresets((list) => list?.filter((x) => x.id !== p.id) ?? null);
      toast.success("Ya no aparece en la comunidad");
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  if (!presets)
    return (
      <div className="space-y-3">
        <Skeleton className="h-8 w-60" />
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-20 rounded-xl" />
        ))}
      </div>
    );

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold">Presets públicos</h2>
        <p className="max-w-2xl text-sm text-muted-foreground">
          Todos los presets que los usuarios compartieron con la comunidad ({presets.length}). Puedes editarlos: los cambios se guardan en el
          preset original de su autor y se ven en la comunidad, pero no en las copias que otros ya hicieron.
        </p>
      </div>

      <ChipRow className="lg:mx-0 lg:px-0">
        <Chip
          active={mode === "all"}
          onClick={() => {
            setMode("all");
            setTag(null);
          }}
        >
          Todos
        </Chip>
        {MODES.map((m) => (
          <Chip
            key={m.id}
            active={mode === m.id}
            onClick={() => {
              setMode(m.id);
              setTag(null);
            }}
          >
            {m.label}
          </Chip>
        ))}
      </ChipRow>
      <PresetFilterBar search={search} onSearch={setSearch} chips={chips} tag={tag} onTag={setTag} />

      {shown.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted-foreground">
          {presets.length ? "Ningún preset coincide con la búsqueda." : "Todavía no hay presets públicos."}
        </p>
      ) : (
        <ul className="space-y-2">
          {shown.map((p) => (
            <li key={p.id} className="flex items-center gap-3 rounded-xl border bg-card p-2.5">
              <div className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-muted">
                {p.ref_file ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={thumbUrl(p.ref_file)} alt="" loading="lazy" className="size-full object-cover" />
                ) : (
                  <Bookmark className="size-6 text-muted-foreground/40" />
                )}
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                <p className="truncate font-medium">{p.name}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {MODES.find((m) => m.id === p.mode)?.label} · {p.author} · {date(p.created_at)}
                  {p.copies > 0 && ` · ${p.copies} ${p.copies === 1 ? "copia" : "copias"}`}
                </p>
                {p.tag_ids.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {p.tag_ids.map((id) =>
                      tagName(id) ? (
                        <span key={id} className="rounded-full bg-primary/15 px-2 py-0.5 text-[11px] text-primary">
                          {tagName(id)}
                        </span>
                      ) : null,
                    )}
                  </div>
                )}
              </div>
              <div className="flex shrink-0 gap-1">
                <Button variant="outline" size="sm" disabled={opening === p.id} onClick={() => edit(p)}>
                  {opening === p.id ? <Loader2 className="animate-spin" /> : <Pencil />} Editar
                </Button>
                <Button variant="ghost" size="icon-sm" title="Quitar de la comunidad" aria-label="Quitar de la comunidad" onClick={() => unpublish(p)}>
                  <EyeOff />
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <PresetEditor
        preset={editing?.preset ?? null}
        onOpenChange={(o) => !o && setEditing(null)}
        categories={editing?.owner.categories ?? []}
        modifiers={editing?.owner.modifiers ?? []}
        tags={tags}
        allowModifierEdit={false}
        description={editing ? `Preset público de ${editing.preset.author}. Los cambios se guardan en su preset original.` : undefined}
        onSaved={load}
      />
    </div>
  );
}
