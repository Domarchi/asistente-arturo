"use client";

import { useState } from "react";
import { guardarDeudas } from "@/app/(app)/edificios/[id]/pagos/deudas/actions";
import { clp, leerPesos } from "@/lib/formato";
import { useFormulario } from "@/lib/usar-formulario";

type Fila = { id: string; numero: string; nombres: string; deuda: number; interes: number };
type Props = { edificioId: string; fecha: string; maxima: string; yaEmitio: boolean; unidades: Fila[] };

const escribir = (n: number) => (n ? n.toLocaleString("es-CL") : "");

export default function FormDeudas({ edificioId, fecha, maxima, yaEmitio, unidades }: Props) {
  const { estado, pendiente, onSubmit } = useFormulario(guardarDeudas.bind(null, edificioId));
  const [total, setTotal] = useState(unidades.reduce((s, u) => s + u.deuda + u.interes, 0));

  const sumar = (e: React.FormEvent<HTMLFormElement>) => {
    let suma = 0;
    new FormData(e.currentTarget).forEach((v, k) => {
      if (/^(deuda|interes)_/.test(k)) suma += leerPesos(String(v));
    });
    setTotal(suma);
  };

  return (
    <form onSubmit={onSubmit} onInput={sumar} className="tarjeta">
      <p className="ayuda">
        Anote cuánto debía cada unidad antes de empezar a usar esta página. Deje en blanco a quienes están al día. Después registre solo los
        pagos hechos luego de la fecha que indique aquí. Si alguien tiene plata a favor, regístrela como un pago.
      </p>
      {yaEmitio && <p className="alerta">Ya emitió gastos comunes: los saldos se corrigen al guardar, pero los avisos en PDF de esos meses no cambian.</p>}
      <div className="form-linea">
        <label className="en-linea">
          Deuda calculada hasta el
          <input type="date" name="fecha" defaultValue={fecha} max={maxima} required />
        </label>
        <span className="ayuda">Los días de atraso y los intereses se cuentan desde esa fecha.</span>
      </div>
      <div className="tabla-scroll">
        <table className="tabla">
          <thead><tr><th>Unidad</th><th>Residentes</th><th>Deuda sin intereses</th><th>Intereses ya sumados (opcional)</th></tr></thead>
          <tbody>
            {unidades.map((u) => (
              <tr key={u.id}>
                <td><b>{u.numero}</b></td>
                <td>{u.nombres || "—"}</td>
                <td><input name={`deuda_${u.id}`} inputMode="numeric" placeholder="$" defaultValue={escribir(u.deuda)} aria-label={`Deuda de la unidad ${u.numero}`} /></td>
                <td><input name={`interes_${u.id}`} inputMode="numeric" placeholder="$" defaultValue={escribir(u.interes)} aria-label={`Intereses de la unidad ${u.numero}`} /></td>
              </tr>
            ))}
          </tbody>
          <tfoot><tr><td colSpan={2}>Total</td><td colSpan={2}>{clp(total)}</td></tr></tfoot>
        </table>
      </div>
      {estado.error && <p className="alerta">{estado.error}</p>}
      {estado.mensaje && <p className="exito">✓ {estado.mensaje}</p>}
      <button className="primario" disabled={pendiente}>{pendiente ? "Guardando…" : "Guardar deudas"}</button>
    </form>
  );
}
