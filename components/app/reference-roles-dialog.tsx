"use client";

import { useEffect, useState } from "react";
import { Check, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PEOPLE_ROLE } from "@/lib/material-roles";
import type { Category } from "@/lib/types";
import { cn } from "@/lib/utils";
import { CategoryIcon } from "./category-icon";

// Qué es un material: "Persona/Personas" (se agregan a la foto, en cualquier modo) o, en Estudio Pro,
// qué tomar de la imagen de referencia (su outfit, su fondo, su pose...). Son excluyentes.
export function ReferenceRolesDialog({
  file,
  categories,
  value,
  onSave,
  onOpenChange,
}: {
  file: File | null;
  categories: Category[];
  value: string[];
  onSave: (slugs: string[]) => void;
  onOpenChange: (open: boolean) => void;
}) {
  const [picked, setPicked] = useState<string[]>(value);
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!file) return;
    const u = URL.createObjectURL(file);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);
  const people = picked.includes(PEOPLE_ROLE);
  const toggle = (slug: string) =>
    setPicked((p) => (p.includes(slug) ? p.filter((x) => x !== slug) : [...p.filter((x) => x !== PEOPLE_ROLE), slug]));

  return (
    <Dialog open={!!file} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{categories.length ? "¿Qué tomamos de esta imagen?" : "¿Qué es esta imagen?"}</DialogTitle>
          <DialogDescription>
            {categories.length
              ? "Marca Persona/Personas para sumar a quien aparece en ella a tu foto, o elige qué tomar de la imagen. Si no eliges nada, se usa como material libre."
              : "Marca Persona/Personas para sumar a quien aparece en ella a tu foto. Si no, se usa como material libre (logo, prenda, objeto)."}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 sm:grid-cols-[9rem_minmax(0,1fr)]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {url && <img src={url} alt="Referencia" className="mx-auto aspect-square w-36 rounded-2xl object-cover" />}
          <div className="grid grid-cols-2 content-start gap-1.5">
            <button
              type="button"
              aria-pressed={people}
              onClick={() => setPicked(people ? [] : [PEOPLE_ROLE])}
              className={cn(
                "col-span-2 flex min-h-12 min-w-0 items-center gap-2.5 rounded-xl border px-3 py-2 text-left text-sm transition-colors",
                people ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted",
              )}
            >
              {people ? <Check className="size-5 shrink-0" /> : <Users className="size-5 shrink-0" />}
              <span className="min-w-0">
                <span className="block font-medium">Persona / Personas</span>
                <span className={cn("block text-xs", people ? "text-primary-foreground/80" : "text-muted-foreground")}>
                  Agrega a quien aparece en esta imagen a tu foto
                </span>
              </span>
            </button>
            {categories.map((c) => {
              const on = picked.includes(c.slug);
              return (
                <button
                  key={c.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggle(c.slug)}
                  className={cn(
                    "flex h-10 min-w-0 items-center gap-2 rounded-xl border px-2.5 text-left text-sm transition-colors",
                    on ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted",
                  )}
                >
                  {on ? <Check className="size-4 shrink-0" /> : <CategoryIcon slug={c.slug} className="size-4 shrink-0" />}
                  <span className="truncate">{c.name}</span>
                </button>
              );
            })}
          </div>
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button
            onClick={() => {
              onSave(picked);
              onOpenChange(false);
            }}
          >
            Listo
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
