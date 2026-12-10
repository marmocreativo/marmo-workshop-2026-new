"use client";

import { AD_SLOTS, AdSlot } from "./ad-slot";
import { Heart, Play, Sparkles } from "lucide-react";
import { thumbUrl } from "@/lib/client";
import { cn } from "@/lib/utils";
import type { StudioState } from "./use-studio";

// Resultados del Studio: columna en escritorio, drawer en móvil.
export function GalleryPanel({
  s,
  onOpen,
}: {
  s: StudioState;
  onOpen?: () => void;
}) {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <header className="flex h-8 shrink-0 items-center">
        <h2 className="text-lg font-semibold tracking-tight">Galería</h2>
      </header>
      {/* Anuncio fijo arriba, fuera del scroll y con alto fijo para que no empuje la columna. */}
      <AdSlot slot={AD_SLOTS.gallery} height={100} className="shrink-0 rounded-2xl" />
      <ul className="grid min-h-0 flex-1 grid-cols-2 content-start gap-2 overflow-y-auto">
        {Array.from({ length: s.pending }, (_, i) => (
          <li
            key={`p${i}`}
            className="flex aspect-[4/5] flex-col items-center justify-center gap-2 rounded-2xl bg-muted text-sm text-muted-foreground"
          >
            <Sparkles className="size-7 animate-pulse text-primary" />
            Generando…
          </li>
        ))}
        {s.gens.length === 0 && !s.busy && (
          <li className="col-span-2 py-16 text-center text-sm text-muted-foreground">
            Tus resultados aparecerán aquí.
          </li>
        )}
        {s.gens.map((g) => (
          <li key={g.id} className="group relative">
            <button
              type="button"
              onClick={() => {
                onOpen?.();
                s.setOpenId(g.id);
              }}
              className={cn(
                "relative block aspect-[4/5] w-full overflow-hidden rounded-2xl border bg-muted transition-transform hover:scale-[1.01]",
                s.fresh.has(g.id) &&
                  "animate-pulse border-primary ring-2 ring-primary",
              )}
            >
              {s.fresh.has(g.id) && (
                <span className="absolute top-2 left-2 z-10 rounded-full bg-primary px-2 py-0.5 text-[10px] font-semibold text-primary-foreground">
                  Nuevo
                </span>
              )}
              {g.result_file ? (
                g.kind === "video" ? (
                  <>
                    <video
                      src={thumbUrl(g.result_file)}
                      muted
                      playsInline
                      preload="metadata"
                      className="size-full object-cover"
                    />
                    <Play className="absolute top-2 right-2 size-5 fill-white text-white drop-shadow" />
                  </>
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={thumbUrl(g.result_file)}
                    alt=""
                    loading="lazy"
                    className="size-full object-cover"
                  />
                )
              ) : (
                <span className="flex size-full items-center justify-center p-2 text-center text-xs text-muted-foreground">
                  {g.status === "error" ? "Falló" : "Procesando"}
                </span>
              )}
            </button>
            {g.result_file && (
              <FavoriteButton on={!!g.favorite} onClick={() => s.toggleFavorite(g)} />
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Corazón sobre la miniatura: siempre visible si es favorito; si no, al pasar el mouse (o siempre en táctil). */
export function FavoriteButton({ on, onClick, className }: { on: boolean; onClick: () => void; className?: string }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={on ? "Quitar de favoritos" : "Marcar como favorito"}
      title={on ? "Quitar de favoritos" : "Marcar como favorito"}
      onClick={onClick}
      className={cn(
        "absolute right-2 bottom-2 z-10 flex size-8 items-center justify-center rounded-full bg-black/60 text-white backdrop-blur transition-opacity hover:bg-black/80",
        !on && "opacity-0 group-hover:opacity-100 focus-visible:opacity-100 max-lg:opacity-100",
        className,
      )}
    >
      <Heart className={cn("size-4", on && "fill-rose-500 text-rose-500")} />
    </button>
  );
}
