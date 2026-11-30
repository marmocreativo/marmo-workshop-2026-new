"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowRight, Ban, Loader2, Plus, Replace, Save, X } from "lucide-react";
import { toast } from "@/lib/alerts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { api, jsonBody } from "@/lib/client";
import { applyWordFilters, type WordFilters } from "@/lib/word-filters";

// Palabras prohibidas y sustituciones para los análisis de imagen. Se guardan juntas con un solo botón.
export function WordFiltersAdmin() {
  const [f, setF] = useState<WordFilters | null>(null);
  const [saved, setSaved] = useState("");
  const [word, setWord] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [sample, setSample] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<WordFilters>("/api/admin/word-filters")
      .then((r) => {
        setF(r);
        setSaved(JSON.stringify(r));
      })
      .catch((e: Error) => toast.error(e.message));
  }, []);

  const dirty = !!f && JSON.stringify(f) !== saved;
  const preview = useMemo(() => (f && sample.trim() ? applyWordFilters(sample, f) : ""), [f, sample]);

  if (!f) return <Skeleton className="h-96 rounded-xl" />;

  const has = (list: string[], w: string) => list.some((x) => x.toLowerCase() === w.toLowerCase());

  function addWord() {
    const w = word.trim();
    if (!w || !f) return;
    if (has(f.banned, w)) return toast.error("Esa palabra ya está en la lista");
    setF({ ...f, banned: [...f.banned, w] });
    setWord("");
  }

  function addSub() {
    const a = from.trim();
    if (!a || !f) return toast.error("Escribe el término a sustituir");
    const rest = f.substitutions.filter((s) => s.from.toLowerCase() !== a.toLowerCase());
    setF({ ...f, substitutions: [...rest, { from: a, to: to.trim() }] });
    setFrom("");
    setTo("");
  }

  async function save() {
    if (!f) return;
    setBusy(true);
    try {
      const r = await api<WordFilters>("/api/admin/word-filters", { method: "PUT", body: jsonBody(f) });
      setF(r);
      setSaved(JSON.stringify(r));
      toast.success("Filtros guardados");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-5 pb-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Filtros de análisis</h1>
          <p className="max-w-2xl text-sm text-muted-foreground">
            Términos que el análisis de imagen no debe devolver porque sabemos que fallan al generar. Se le pide a la IA que los evite y,
            además, se limpian del resultado antes de crear modificadores o presets. Coinciden por palabra o frase completa, sin importar
            mayúsculas.
          </p>
        </div>
        <Button onClick={save} disabled={!dirty || busy}>
          {busy ? <Loader2 className="animate-spin" /> : <Save />} {dirty ? "Guardar cambios" : "Guardado"}
        </Button>
      </header>

      <div className="grid gap-4 xl:grid-cols-2">
        <section className="flex flex-col gap-3 rounded-xl border bg-card p-4">
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <Ban className="size-4 text-destructive" /> Palabras prohibidas <span className="font-normal text-muted-foreground">({f.banned.length})</span>
          </h2>
          <p className="text-xs text-muted-foreground">Se eliminan del texto. Úsalas para lo que no tiene una alternativa segura.</p>
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              addWord();
            }}
          >
            <Input value={word} onChange={(e) => setWord(e.target.value)} maxLength={80} placeholder="Palabra o frase…" />
            <Button type="submit" variant="outline" disabled={!word.trim()}>
              <Plus /> Agregar
            </Button>
          </form>
          {f.banned.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">Sin palabras prohibidas.</p>
          ) : (
            <ul className="flex flex-wrap gap-1.5">
              {f.banned.map((w) => (
                <li key={w} className="flex items-center gap-1 rounded-full border bg-muted py-1 pr-1 pl-3 text-sm">
                  {w}
                  <button
                    type="button"
                    aria-label={`Quitar ${w}`}
                    onClick={() => setF({ ...f, banned: f.banned.filter((x) => x !== w) })}
                    className="flex size-5 items-center justify-center rounded-full hover:bg-destructive hover:text-white"
                  >
                    <X className="size-3" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="flex flex-col gap-3 rounded-xl border bg-card p-4">
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <Replace className="size-4 text-primary" /> Sustituciones <span className="font-normal text-muted-foreground">({f.substitutions.length})</span>
          </h2>
          <p className="text-xs text-muted-foreground">Cambian un término por otro que sí funciona. Si dejas el reemplazo vacío, se elimina.</p>
          <form
            className="grid gap-2 sm:grid-cols-[1fr_auto_1fr_auto] sm:items-center"
            onSubmit={(e) => {
              e.preventDefault();
              addSub();
            }}
          >
            <Input value={from} onChange={(e) => setFrom(e.target.value)} maxLength={80} placeholder="Término" aria-label="Término a sustituir" />
            <ArrowRight className="hidden size-4 text-muted-foreground sm:block" />
            <Input value={to} onChange={(e) => setTo(e.target.value)} maxLength={120} placeholder="Reemplazo" aria-label="Reemplazo" />
            <Button type="submit" variant="outline" disabled={!from.trim()}>
              <Plus /> Agregar
            </Button>
          </form>
          {f.substitutions.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">Sin sustituciones.</p>
          ) : (
            <ul className="divide-y rounded-lg border text-sm">
              {f.substitutions.map((s) => (
                <li key={s.from} className="flex items-center gap-2 px-3 py-2">
                  <span className="min-w-0 flex-1 truncate font-medium">{s.from}</span>
                  <ArrowRight className="size-3.5 shrink-0 text-muted-foreground" />
                  <span className="min-w-0 flex-1 truncate">{s.to || <em className="text-muted-foreground">(eliminar)</em>}</span>
                  <button
                    type="button"
                    aria-label={`Quitar sustitución de ${s.from}`}
                    onClick={() => setF({ ...f, substitutions: f.substitutions.filter((x) => x.from !== s.from) })}
                    className="flex size-6 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-destructive hover:text-white"
                  >
                    <X className="size-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="flex flex-col gap-3 rounded-xl border bg-card p-4">
        <h2 className="text-sm font-semibold">Probar</h2>
        <p className="text-xs text-muted-foreground">Pega una descripción para ver cómo quedaría con los filtros actuales (incluye los cambios sin guardar).</p>
        <div className="grid gap-3 lg:grid-cols-2">
          <textarea
            value={sample}
            onChange={(e) => setSample(e.target.value)}
            rows={4}
            placeholder="Ej.: Mujer en lencería de encaje bajo luz neón…"
            className="min-h-24 rounded-lg border bg-background p-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-primary"
          />
          <div className="min-h-24 rounded-lg bg-muted p-3 text-sm whitespace-pre-wrap">
            {preview || <span className="text-muted-foreground">El resultado aparecerá aquí.</span>}
          </div>
        </div>
      </section>
    </div>
  );
}
