"use client";

import { unstable_rethrow } from "next/navigation";
import { useState, useTransition } from "react";
import type { Resultado } from "@/lib/resultado";

type Props = { accion: () => Promise<Resultado | void>; confirmar?: string; className?: string; etiqueta?: string; children: React.ReactNode };

/** Botón que llama a una Server Action, pide confirmación si hace falta y muestra el error al lado. */
export default function BotonAccion({ accion, confirmar, className, etiqueta, children }: Props) {
  const [error, setError] = useState("");
  const [pendiente, iniciar] = useTransition();
  return (
    <>
      <button
        type="button"
        className={className}
        aria-label={etiqueta}
        disabled={pendiente}
        onClick={() => {
          if (confirmar && !confirm(confirmar)) return;
          iniciar(async () => {
            try {
              setError((await accion())?.error ?? "");
            } catch (e) {
              unstable_rethrow(e);
              setError("No se pudo completar. Revise su conexión e intente de nuevo.");
            }
          });
        }}
      >
        {children}
      </button>
      {error && <span className="alerta">{error}</span>}
    </>
  );
}
