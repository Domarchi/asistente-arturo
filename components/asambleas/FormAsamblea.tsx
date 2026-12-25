"use client";

import { guardarAsamblea } from "@/app/(app)/edificios/[id]/asambleas/actions";
import RellenarBorrador from "@/components/RellenarBorrador";
import { aHoraLocal } from "@/lib/fechas";
import type { Asamblea } from "@/lib/tipos";
import { useFormulario } from "@/lib/usar-formulario";

export default function FormAsamblea({ edificioId, asamblea: a }: { edificioId: string; asamblea?: Asamblea }) {
  const { estado, pendiente, onSubmit } = useFormulario(guardarAsamblea.bind(null, edificioId, a?.id ?? null));
  return (
    <form onSubmit={onSubmit} className="formulario">
      <RellenarBorrador tipo="asamblea" />
      <div className="campos">
        <label>
          Tipo
          <select name="tipo" defaultValue={a?.tipo ?? "ordinaria"}>
            <option>ordinaria</option>
            <option>extraordinaria</option>
          </select>
        </label>
        <label>
          Fecha y hora
          <input type="datetime-local" name="fecha" defaultValue={a ? aHoraLocal(a.fecha) : ""} required />
        </label>
        <label className="ancho">
          Lugar o enlace
          <input name="lugar" defaultValue={a?.lugar ?? ""} placeholder="Ej: Sala de eventos, piso 1" />
        </label>
        <label className="ancho">
          Tabla (temas a tratar, uno por línea)
          <textarea name="tabla" rows={5} defaultValue={a?.tabla ?? ""} placeholder={"1. Rendición de cuentas\n2. Presupuesto del próximo año\n3. Elección del comité\n4. Varios"} />
        </label>
      </div>
      {estado.error && <p className="alerta">{estado.error}</p>}
      {estado.mensaje && <p className="exito">✓ {estado.mensaje}</p>}
      <div className="botones"><button className="primario" disabled={pendiente}>{pendiente ? "Guardando…" : a ? "Guardar cambios" : "Crear asamblea"}</button></div>
    </form>
  );
}
