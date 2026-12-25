"use client";

import { useState, useTransition } from "react";
import { emitirPeriodo, guardarVencimiento } from "@/app/(app)/edificios/[id]/gastos/actions";
import type { FilaEmision } from "@/lib/cuentas";
import { alicuotasCuadran } from "@/lib/finanzas";
import { clp, fecha, hoyChile, pct } from "@/lib/formato";
import { useFormulario } from "@/lib/usar-formulario";

type Props = {
  periodoId: string;
  mes: string;
  vencimiento: string | null;
  totalGastos: number;
  suma: number;
  mesPosterior: string | null;
  conInteres: FilaEmision[];
  sinInteres: FilaEmision[];
};

export default function EmitirPeriodo({ periodoId, mes, vencimiento, totalGastos, suma, mesPosterior, conInteres, sinInteres }: Props) {
  const [cobrarInteres, setCobrarInteres] = useState(true);
  const [error, setError] = useState("");
  const [emitiendo, iniciar] = useTransition();
  const { estado, pendiente, onSubmit } = useFormulario(guardarVencimiento.bind(null, periodoId));

  const totalInteres = conInteres.reduce((s, f) => s + f.interes, 0);
  const filas = cobrarInteres ? conInteres : sinInteres;
  const total = filas.reduce((s, f) => s + f.total_mes, 0);
  const cuadran = alicuotasCuadran(suma);

  const emitir = () => {
    const avisos = [
      `¿Emitir ${mes}?`,
      `Se generan ${filas.length} cobros por ${clp(total)} en total, con vencimiento el ${fecha(vencimiento)}.`,
      !cuadran && `Ojo: las alícuotas suman ${pct(suma)}, no 100%.`,
      "No se envía nada a los residentes.",
    ].filter(Boolean);
    if (confirm(avisos.join("\n\n"))) {
      iniciar(async () => {
        try {
          setError((await emitirPeriodo(periodoId, cobrarInteres, total)).error ?? "");
        } catch {
          setError("No se pudo emitir. Revise su conexión y vuelva a cargar la página antes de intentar de nuevo.");
        }
      });
    }
  };

  return (
    <div className="tarjeta">
      <h3>Vista previa del cobro</h3>
      <form onSubmit={onSubmit} className="form-linea">
        <label className="en-linea">
          Vencimiento
          <input type="date" name="vencimiento" defaultValue={vencimiento ?? ""} required />
        </label>
        <button disabled={pendiente}>{pendiente ? "Guardando…" : "Guardar fecha"}</button>
        {estado.error && <span className="alerta">{estado.error}</span>}
        {estado.mensaje && <span className="exito">✓ {estado.mensaje}</span>}
      </form>
      {vencimiento && vencimiento < hoyChile() && <p className="alerta">El vencimiento ya pasó: los cobros quedarán atrasados apenas los emita.</p>}
      {!cuadran && (
        <p className="alerta">Las alícuotas suman {pct(suma)}, no 100%. El reparto se ajusta en proporción para cuadrar, pero conviene revisarlas antes.</p>
      )}
      {totalInteres > 0 && (
        <label className="check">
          <input type="checkbox" checked={cobrarInteres} onChange={(e) => setCobrarInteres(e.target.checked)} />
          Cobrar intereses por atraso ({clp(totalInteres)} en total)
        </label>
      )}
      {totalGastos === 0 ? (
        <p className="ayuda">Agregue los gastos del mes para ver cuánto paga cada unidad.</p>
      ) : filas.length === 0 ? (
        <p className="alerta">Ninguna unidad tiene alícuota. Cárguelas en “Unidades y residentes”.</p>
      ) : (
        <>
          <div className="tabla-scroll">
            <table className="tabla numeros">
              <thead>
                <tr><th>Unidad</th><th>Gasto común</th><th>Fondo reserva</th><th>Interés</th><th>Total del mes</th><th>Saldo anterior</th></tr>
              </thead>
              <tbody>
                {filas.map((f) => (
                  <tr key={f.unidad_id}>
                    <td>{f.numero}</td><td>{clp(f.gasto_comun)}</td><td>{clp(f.fondo_reserva)}</td><td>{clp(f.interes)}</td>
                    <td><b>{clp(f.total_mes)}</b></td><td>{clp(f.saldo_anterior)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td>Total</td>
                  {(["gasto_comun", "fondo_reserva", "interes", "total_mes", "saldo_anterior"] as const).map((k) => (
                    <td key={k}>{clp(filas.reduce((s, f) => s + f[k], 0))}</td>
                  ))}
                </tr>
              </tfoot>
            </table>
          </div>
          {mesPosterior ? (
            <p className="alerta">No se puede emitir: ya emitió {mesPosterior}, que es posterior.</p>
          ) : (
            <button className="primario" disabled={emitiendo || !vencimiento} onClick={emitir}>
              {emitiendo ? "Emitiendo…" : `Emitir ${mes}`}
            </button>
          )}
        </>
      )}
      {error && <p className="alerta">{error}</p>}
    </div>
  );
}
