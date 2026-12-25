"use client";

import { useEffect, useRef, useState } from "react";
import type { Borrador, TipoBorrador, TipoConPantalla } from "@/lib/borradores";

const clave = (tipo: TipoBorrador) => `borrador:${tipo}`;

/** Deja el borrador listo para que lo tome el formulario de la pantalla de destino. */
export const pasarBorrador = (b: Borrador) => sessionStorage.setItem(clave(b.tipo), JSON.stringify(b));

/** Va dentro de un formulario: si la IA dejó un borrador para esta pantalla, rellena los campos. No guarda nada. */
export default function RellenarBorrador({ tipo }: { tipo: TipoConPantalla }) {
  const ref = useRef<HTMLDivElement>(null);
  const [relleno, setRelleno] = useState(false);
  useEffect(() => {
    const guardado = sessionStorage.getItem(clave(tipo));
    if (!guardado) return;
    const b = JSON.parse(guardado) as Borrador;
    if (b.ruta !== location.pathname) return;
    sessionStorage.removeItem(clave(tipo));
    const form = ref.current!.closest("form")!;
    for (const [nombre, valor] of Object.entries(b.campos)) {
      const campo = form.elements.namedItem(nombre);
      if (campo instanceof HTMLInputElement || campo instanceof HTMLTextAreaElement || campo instanceof HTMLSelectElement) campo.value = valor;
    }
    const plegado = form.closest("details");
    if (plegado) plegado.open = true;
    setRelleno(true);
    form.scrollIntoView({ block: "center" });
  }, [tipo]);
  return <div ref={ref}>{relleno && <p className="aviso-prueba">✨ Lo escribió la IA. Revíselo y corrija lo que haga falta antes de seguir.</p>}</div>;
}
