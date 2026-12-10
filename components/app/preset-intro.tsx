"use client";

import { useEffect, useRef, useState } from "react";
import { api, thumbUrl } from "@/lib/client";
import { MODES, type StudioMode } from "@/lib/modes";
import { cn } from "@/lib/utils";
import type { CommunityPreset } from "@/lib/types";
import type { StudioState } from "./use-studio";

const MAX = 12;
const HOLD_MS = 1100; // tiempo que el grid se queda quieto antes de volar
const FLY_MS = 650;
const MAX_DELAY_MS = 700; // retraso aleatorio de cada miniatura

const rand = (a: number, b: number) => a + Math.random() * (b - a);

function shuffle<T>(list: T[]) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// El botón (móvil) o la columna (escritorio) de la biblioteca que esté visible.
function libraryTarget() {
  return [...document.querySelectorAll<HTMLElement>('[data-tour="library"]')].find((el) => el.getBoundingClientRect().width > 0) ?? null;
}

// Al abrir el Studio o cambiar de modo: un grid con las portadas de los presets del modo cubre la pantalla
// y cada una vuela (con retraso aleatorio) hacia la biblioteca, para insinuar que ahí están.
export function PresetIntro({ s }: { s: StudioState }) {
  const [community, setCommunity] = useState<CommunityPreset[] | null>(null);
  const [run, setRun] = useState<{ key: number; mode: StudioMode; images: string[] } | null>(null);

  useEffect(() => {
    api<{ presets: CommunityPreset[] }>("/api/community/presets")
      .then((r) => setCommunity(r.presets))
      .catch(() => setCommunity([]));
  }, []);

  const ready = !s.loading && community !== null;
  useEffect(() => {
    if (!ready || s.tour.step) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // Si se llegó con un preset ya aplicado de este modo (p. ej. desde la galería), no hace falta la pista.
    const applied = s.presets.find((p) => p.id === s.appliedPresetId);
    if (applied?.mode === s.mode) return;
    const files = new Set<string>();
    for (const p of s.modePresets) {
      const f = p.ref_file ?? p.results?.[0]?.file;
      if (f) files.add(f);
    }
    const copied = new Set(s.presets.map((p) => p.source_id).filter(Boolean));
    for (const p of community ?? []) if (p.mode === s.mode && p.ref_file && !p.saved && !copied.has(p.id)) files.add(p.ref_file);
    const images = shuffle([...files]).slice(0, MAX);
    if (!images.length) return;
    // Pequeña espera (al cargar, el modo guardado se restaura justo después del primer render) y precarga de las
    // miniaturas para que el grid aparezca completo; si tardan, sale con las que haya tras 1.5 s.
    let cancelled = false;
    const mode = s.mode;
    const t = setTimeout(() => {
      const loads = images.map(
        (f) =>
          new Promise<void>((done) => {
            const img = new Image();
            img.onload = img.onerror = () => done();
            img.src = thumbUrl(f);
          }),
      );
      Promise.race([Promise.all(loads), new Promise((r) => setTimeout(r, 1500))]).then(() => {
        if (!cancelled) setRun({ key: Date.now(), mode, images });
      });
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.mode, ready]);

  if (!run) return null;
  return <IntroGrid key={run.key} mode={run.mode} images={run.images} onDone={() => setRun(null)} />;
}

function IntroGrid({ mode, images, onDone }: { mode: StudioMode; images: string[]; onDone: () => void }) {
  const tiles = useRef<(HTMLDivElement | null)[]>([]);
  const [flying, setFlying] = useState(false);
  const label = MODES.find((m) => m.id === mode)?.label ?? mode;

  useEffect(() => {
    const timers: number[] = [];
    const anims: Animation[] = [];

    // Entrada: cada miniatura aparece con un pequeño desfase.
    tiles.current.forEach((el, i) => {
      if (!el) return;
      anims.push(
        el.animate(
          [
            { opacity: 0, transform: "scale(0.6) translateY(12px)" },
            { opacity: 1, transform: "none" },
          ],
          { duration: 380, delay: i * 45 + rand(0, 120), easing: "cubic-bezier(.2,.8,.3,1.2)", fill: "backwards" },
        ),
      );
    });

    timers.push(
      window.setTimeout(() => {
        const target = libraryTarget();
        if (!target) return onDone();
        setFlying(true);
        const t = target.getBoundingClientRect();
        const tx = t.left + Math.min(t.width, 160) / 2;
        const ty = t.top + Math.min(t.height, 120) / 2;
        const small = t.width < 120;
        const primary = getComputedStyle(document.documentElement).getPropertyValue("--primary").trim() || "#e11d48";
        // Cada llegada hace "latir" la biblioteca.
        const bump = () =>
          target.animate(
            [
              { boxShadow: `0 0 0 0 ${primary}`, transform: "scale(1)" },
              { boxShadow: `0 0 0 ${small ? 6 : 4}px ${primary}`, transform: small ? "scale(1.15)" : "scale(1)" },
              { boxShadow: "0 0 0 0 transparent", transform: "scale(1)" },
            ],
            { duration: 420, easing: "ease-out" },
          );

        let last = 0;
        tiles.current.forEach((el) => {
          if (!el) return;
          const r = el.getBoundingClientRect();
          const delay = rand(0, MAX_DELAY_MS);
          last = Math.max(last, delay);
          const a = el.animate(
            [
              { transform: "none", opacity: 1 },
              {
                transform: `translate(${tx - (r.left + r.width / 2)}px, ${ty - (r.top + r.height / 2)}px) scale(0.12) rotate(${rand(-35, 35)}deg)`,
                opacity: 0.5,
              },
            ],
            { duration: FLY_MS, delay, easing: "cubic-bezier(.55,0,.75,.2)", fill: "forwards" },
          );
          a.onfinish = () => {
            el.style.visibility = "hidden";
            bump();
          };
          anims.push(a);
        });
        timers.push(window.setTimeout(onDone, last + FLY_MS + 150));
      }, HOLD_MS + images.length * 45),
    );

    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onDone();
    window.addEventListener("keydown", onKey);
    return () => {
      timers.forEach(clearTimeout);
      anims.forEach((a) => a.cancel());
      window.removeEventListener("keydown", onKey);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      role="presentation"
      onClick={onDone}
      className={cn("fixed inset-0 z-[60] flex flex-col items-center justify-center gap-5 p-6", flying && "pointer-events-none")}
    >
      <div
        className={cn(
          "absolute inset-0 bg-background/85 backdrop-blur-sm transition-opacity duration-700",
          flying ? "opacity-0" : "animate-in fade-in-0",
        )}
      />
      {/* 4 por fila en móvil y 6 en pantallas grandes, centradas aunque sean pocas. */}
      <div className="relative flex max-w-[18rem] flex-wrap justify-center gap-2 sm:max-w-[34.5rem] sm:gap-3 lg:max-w-[40rem]">
        {images.map((f, i) => (
          <div
            key={f}
            ref={(el) => {
              tiles.current[i] = el;
            }}
            className="size-16 overflow-hidden rounded-xl border bg-muted shadow-lg sm:size-20 lg:size-24"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={thumbUrl(f)} alt="" className="size-full object-cover" />
          </div>
        ))}
      </div>
      <p className={cn("relative text-center text-sm font-medium transition-opacity duration-300", flying && "opacity-0")}>
        Presets de {label} · los encuentras en tu <span className="text-primary">Biblioteca</span>
      </p>
    </div>
  );
}
