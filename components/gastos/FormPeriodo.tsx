"use client";

import { crearPeriodo } from "@/app/(app)/edificios/[id]/gastos/actions";
import { useFormulario } from "@/lib/usar-formulario";

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

export default function FormPeriodo({ edificioId, anio, mes }: { edificioId: string; anio: number; mes: number }) {
  const { estado, pendiente, onSubmit } = useFormulario(crearPeriodo.bind(null, edificioId));
  return (
    <form onSubmit={onSubmit} className="form-linea">
      <select name="mes" defaultValue={mes} aria-label="Mes">
        {MESES.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
      </select>
      <select name="anio" defaultValue={anio} aria-label="Año">
        {[-2, -1, 0, 1].map((d) => <option key={d}>{anio + d}</option>)}
      </select>
      <button className="primario" disabled={pendiente}>{pendiente ? "Creando…" : "+ Crear mes"}</button>
      {estado.error && <span className="alerta">{estado.error}</span>}
    </form>
  );
}
