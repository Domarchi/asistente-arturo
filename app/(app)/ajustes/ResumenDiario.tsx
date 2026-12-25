"use client";

import { useState, useTransition } from "react";
import type { Resultado } from "@/lib/resultado";
import { enviarResumenAhora } from "./actions";

type Props = { problema: string | null; email: string | null; falta: string[]; ultimo: { fecha: string; error: string | null } | null };

export default function ResumenDiario({ problema, email, falta, ultimo }: Props) {
  const [r, setR] = useState<Resultado>({});
  const [pendiente, iniciar] = useTransition();
  return (
    <div className="tarjeta">
      <h3>Resumen diario</h3>
      <p>Cada mañana, cerca de las 8:00, le llega un correo con lo pendiente: pagos que vencen, morosos nuevos, mantenciones, reclamos y asambleas. Si no hay nada, no se envía.</p>
      <p className="ayuda">Le llega solo a usted. A los residentes nunca se les escribe solo: las cartas las envía usted.</p>
      {falta.length > 0 && <p className="aviso-prueba">Todavía no sale solo. Falta: {falta.join("; ")}.</p>}
      {ultimo && <p className={ultimo.error ? "alerta" : "ayuda"}>{ultimo.error ? `El último intento, el ${ultimo.fecha}, falló: ${ultimo.error}` : `Último resumen automático: ${ultimo.fecha}.`}</p>}
      {problema && <p className="alerta">{problema}</p>}
      {r.error && <p className="alerta">{r.error}</p>}
      {r.mensaje && <p className="exito">✓ {r.mensaje}</p>}
      <button
        disabled={pendiente || !!problema || !email}
        onClick={() =>
          iniciar(async () => {
            try {
              setR(await enviarResumenAhora());
            } catch {
              setR({ error: "No se pudo enviar. Revise su conexión." });
            }
          })
        }
      >
        {pendiente ? "Enviando…" : "Enviarme el resumen ahora"}
      </button>
    </div>
  );
}
