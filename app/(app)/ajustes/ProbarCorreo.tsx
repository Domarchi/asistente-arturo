"use client";

import { useState, useTransition } from "react";
import type { Resultado } from "@/lib/resultado";
import { probarCorreo } from "./actions";

export default function ProbarCorreo({ problema, email }: { problema: string | null; email: string | null }) {
  const [r, setR] = useState<Resultado>({});
  const [pendiente, iniciar] = useTransition();
  return (
    <div className="tarjeta">
      <h3>Probar el correo</h3>
      {problema ? <p className="alerta">{problema}</p> : <p className="ayuda">Envía un correo corto a {email ?? "su correo"} para confirmar que todo funciona.</p>}
      {r.error && <p className="alerta">{r.error}</p>}
      {r.mensaje && <p className="exito">✓ {r.mensaje}</p>}
      <button
        disabled={pendiente || !!problema || !email}
        onClick={() =>
          iniciar(async () => {
            try {
              setR(await probarCorreo());
            } catch {
              setR({ error: "No se pudo enviar. Revise su conexión." });
            }
          })
        }
      >
        {pendiente ? "Enviando…" : "Enviarme un correo de prueba"}
      </button>
    </div>
  );
}
