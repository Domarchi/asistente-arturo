"use client";

import { useState, useTransition } from "react";
import { eliminarPago } from "@/app/(app)/edificios/[id]/pagos/actions";
import { clp, fecha } from "@/lib/formato";
import type { Pago } from "@/lib/tipos";

export default function TablaPagos({ edificioId, pagos }: { edificioId: string; pagos: (Pago & { numero: string })[] }) {
  const [error, setError] = useState("");
  const [pendiente, iniciar] = useTransition();
  if (!pagos.length) return <p className="ayuda">Todavía no hay pagos registrados.</p>;
  return (
    <div className="tabla-scroll">
      {error && <p className="alerta">{error}</p>}
      <table className="tabla">
        <thead><tr><th>Fecha</th><th>Unidad</th><th>Medio</th><th className="monto">Monto</th><th></th></tr></thead>
        <tbody>
          {pagos.map((p) => (
            <tr key={p.id}>
              <td className="fecha">{fecha(p.fecha)}</td>
              <td>{p.numero}</td>
              <td>
                {p.medio === "deposito" ? "depósito" : p.medio}
                {p.comprobante_id && <> <a href={`/api/documentos/${p.comprobante_id}`} target="_blank">📎 comprobante</a></>}
                {p.nota && <div className="ayuda">{p.nota}</div>}
              </td>
              <td className="monto">{clp(p.monto)}</td>
              <td>
                <span className="acciones">
                  <button
                    className="peligro"
                    aria-label="Eliminar pago"
                    disabled={pendiente}
                    onClick={() =>
                      confirm(`¿Eliminar el pago de ${clp(p.monto)} de la unidad ${p.numero}? La deuda vuelve a aparecer.`) &&
                      iniciar(async () => setError((await eliminarPago(edificioId, p.id)).error ?? ""))
                    }
                  >
                    ✕
                  </button>
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
