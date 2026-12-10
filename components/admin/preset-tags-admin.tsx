"use client";

import { useCallback, useEffect, useState } from "react";
import { ArrowDown, ArrowUp, Check, Pencil, Plus, Trash2, X } from "lucide-react";
import { confirmAction, toast } from "@/lib/alerts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { api, jsonBody } from "@/lib/client";
import { MODES, type StudioMode } from "@/lib/modes";
import type { PresetTag } from "@/lib/types";

// Etiquetas de presets por modo: las eligen los usuarios al guardar un preset y sirven para filtrar la Biblioteca.
export function PresetTagsAdmin() {
  const [tags, setTags] = useState<PresetTag[] | null>(null);

  const load = useCallback(async () => {
    try {
      setTags((await api<{ tags: PresetTag[] }>("/api/admin/preset-tags")).tags);
    } catch (e) {
      toast.error((e as Error).message);
    }
  }, []);
  useEffect(() => {
    api<{ tags: PresetTag[] }>("/api/admin/preset-tags")
      .then((r) => setTags(r.tags))
      .catch((e: Error) => toast.error(e.message));
  }, []);

  if (!tags) return <Skeleton className="h-96 rounded-xl" />;

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold">Etiquetas de presets</h2>
        <p className="max-w-2xl text-sm text-muted-foreground">
          Los usuarios eligen entre estas etiquetas al guardar o editar un preset, y en la Biblioteca filtran por ellas. Estudio Pro muestra
          además las etiquetas de todos los demás modos (las que se llaman igual cuentan como una sola).
        </p>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {MODES.map((m) => (
          <ModeTags key={m.id} mode={m.id} label={m.label} tags={tags.filter((t) => t.mode === m.id).sort((a, b) => a.sort - b.sort)} onChange={load} />
        ))}
      </div>
    </div>
  );
}

function ModeTags({ mode, label, tags, onChange }: { mode: StudioMode; label: string; tags: PresetTag[]; onChange: () => Promise<void> }) {
  const [name, setName] = useState("");
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function call(fn: () => Promise<unknown>) {
    setBusy(true);
    try {
      await fn();
      await onChange();
      return true;
    } catch (e) {
      toast.error((e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function add() {
    if (!name.trim()) return;
    if (await call(() => api("/api/admin/preset-tags", { method: "POST", body: jsonBody({ mode, name: name.trim() }) }))) setName("");
  }

  async function rename() {
    if (!editing?.name.trim()) return;
    const e = editing;
    if (await call(() => api(`/api/admin/preset-tags/${e.id}`, { method: "PATCH", body: jsonBody({ name: e.name.trim() }) }))) setEditing(null);
  }

  async function remove(t: PresetTag) {
    if (!(await confirmAction("Los presets que la tenían dejarán de mostrarla.", { title: `¿Eliminar "${t.name}"?`, confirmText: "Eliminar", danger: true }))) return;
    await call(() => api(`/api/admin/preset-tags/${t.id}`, { method: "DELETE" }));
  }

  return (
    <section className="space-y-3 rounded-xl border bg-card p-4">
      <h3 className="font-semibold">{label}</h3>
      {tags.length === 0 ? (
        <p className="text-sm text-muted-foreground">Sin etiquetas.</p>
      ) : (
        <ul className="space-y-1.5">
          {tags.map((t, i) => (
            <li key={t.id} className="flex items-center gap-1.5 rounded-lg bg-muted px-2 py-1.5">
              {editing?.id === t.id ? (
                <>
                  <Input
                    value={editing.name}
                    onChange={(e) => setEditing({ id: t.id, name: e.target.value })}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") rename();
                      if (e.key === "Escape") setEditing(null);
                    }}
                    maxLength={40}
                    autoFocus
                    className="h-8 flex-1"
                  />
                  <Button size="icon-sm" aria-label="Guardar" disabled={busy} onClick={rename}>
                    <Check />
                  </Button>
                  <Button size="icon-sm" variant="ghost" aria-label="Cancelar" onClick={() => setEditing(null)}>
                    <X />
                  </Button>
                </>
              ) : (
                <>
                  <span className="min-w-0 flex-1 truncate text-sm">{t.name}</span>
                  <Button size="icon-sm" variant="ghost" aria-label="Subir" disabled={busy || i === 0} onClick={() => call(() => api(`/api/admin/preset-tags/${t.id}`, { method: "PATCH", body: jsonBody({ move: "up" }) }))}>
                    <ArrowUp />
                  </Button>
                  <Button size="icon-sm" variant="ghost" aria-label="Bajar" disabled={busy || i === tags.length - 1} onClick={() => call(() => api(`/api/admin/preset-tags/${t.id}`, { method: "PATCH", body: jsonBody({ move: "down" }) }))}>
                    <ArrowDown />
                  </Button>
                  <Button size="icon-sm" variant="ghost" aria-label="Renombrar" onClick={() => setEditing({ id: t.id, name: t.name })}>
                    <Pencil />
                  </Button>
                  <Button size="icon-sm" variant="ghost" aria-label="Eliminar" disabled={busy} onClick={() => remove(t)}>
                    <Trash2 />
                  </Button>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
      <div className="flex gap-2">
        <Input value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && add()} maxLength={40} placeholder="Nueva etiqueta" className="h-9 flex-1" />
        <Button size="sm" className="h-9" disabled={busy || !name.trim()} onClick={add}>
          <Plus /> Agregar
        </Button>
      </div>
    </section>
  );
}
