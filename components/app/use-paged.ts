"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Muestra una lista larga por partes: las primeras `size` y otras `size` cada vez que el centinela entra en pantalla
 * (o al tocar "Mostrar más"). Cambiar `resetKey` (filtro, búsqueda, categoría) vuelve a la primera parte.
 * `sentinel` es un ref de callback para el elemento que, al verse, carga la siguiente parte.
 */
export function usePaged<T>(list: T[], resetKey: string, size = 24) {
  const [st, setSt] = useState({ key: resetKey, count: size });
  const [el, sentinel] = useState<HTMLElement | null>(null);
  const count = st.key === resetKey ? st.count : size;
  const hasMore = list.length > count;
  const more = () => setSt({ key: resetKey, count: count + size });

  const moreRef = useRef(more);
  useEffect(() => {
    moreRef.current = more;
  });
  useEffect(() => {
    if (!el || !hasMore) return;
    const io = new IntersectionObserver((e) => e[0]?.isIntersecting && moreRef.current(), { rootMargin: "400px" });
    io.observe(el);
    return () => io.disconnect();
  }, [el, hasMore, count]);

  return { shown: list.slice(0, count), hasMore, more, sentinel, total: list.length };
}
