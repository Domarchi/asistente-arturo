"use client";

import { useState, useTransition } from "react";
import { deshacerEmision } from "@/app/(app)/edificios/[id]/gastos/actions";

export default function DeshacerEmision({ periodoId, mes }: { periodoId: string; mes: string }) {
  const [error, setError] = useState("");
  const [pendiente, iniciar] = useTransition();
  return (
    <>
      <button
        className="peligro"
        disabled={pendiente}
        onClick={() =>
          confirm(`¿Deshacer la emisión de ${mes}?\n\nSe borran sus cobros y el mes vuelve a quedar en preparación para corregirlo. Los pagos registrados se conservan.`) &&
          iniciar(async () => setError((await deshacerEmision(periodoId)).error ?? ""))
        }
      >
        {pendiente ? "Deshaciendo…" : "Deshacer emisión"}
      </button>
      {error && <span className="alerta">{error}</span>}
    </>
  );
}
