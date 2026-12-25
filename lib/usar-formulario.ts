"use client";

import { unstable_rethrow } from "next/navigation";
import { useState, useTransition } from "react";
import type { Resultado } from "@/lib/resultado";

/**
 * Envía un formulario a una Server Action conservando lo escrito si algo falla.
 * (Con `<form action>` React 19 vacía los campos al terminar, incluso cuando hay un error.)
 */
export function useFormulario(
  accion: (f: FormData) => Promise<Resultado>,
  { alListo, limpiar = false }: { alListo?: () => void; limpiar?: boolean } = {},
) {
  const [estado, setEstado] = useState<Resultado>({});
  const [pendiente, iniciar] = useTransition();

  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const datos = new FormData(form);
    setEstado({});
    iniciar(async () => {
      try {
        const r = (await accion(datos)) ?? {};
        setEstado(r);
        if (r.ok) {
          if (limpiar) form.reset();
          alListo?.();
        }
      } catch (error) {
        unstable_rethrow(error); // deja pasar las redirecciones de Next
        setEstado({ error: "No se pudo guardar. Revise su conexión e intente de nuevo." });
      }
    });
  };

  return { estado, pendiente, onSubmit };
}
