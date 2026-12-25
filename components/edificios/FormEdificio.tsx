"use client";

import { crearEdificio, actualizarEdificio, eliminarEdificio } from "@/app/(app)/edificios/actions";
import type { Edificio } from "@/lib/tipos";
import { useFormulario } from "@/lib/usar-formulario";

export default function FormEdificio({ edificio }: { edificio?: Edificio }) {
  const accion = edificio ? actualizarEdificio.bind(null, edificio.id) : crearEdificio;
  const { estado, pendiente, onSubmit } = useFormulario(accion);
  const e = edificio;

  return (
    <form onSubmit={onSubmit} className="formulario tarjeta">
      <div className="campos">
        <label className="ancho">
          Nombre del edificio *
          <input name="nombre" required defaultValue={e?.nombre} placeholder="Ej: Edificio Los Aromos" />
        </label>
        <label className="ancho">
          Dirección
          <input name="direccion" defaultValue={e?.direccion ?? ""} placeholder="Av. Siempre Viva 742" />
        </label>
        <label>
          Comuna
          <input name="comuna" defaultValue={e?.comuna ?? ""} />
        </label>
        <label>
          RUT de la comunidad
          <input name="rut" defaultValue={e?.rut ?? ""} placeholder="65.123.456-7" />
        </label>
        <label>
          Fondo de reserva (% sobre el gasto)
          <input name="fondo_reserva_pct" inputMode="decimal" defaultValue={e?.fondo_reserva_pct ?? 5} />
        </label>
        <label>
          Interés por atraso (% mensual)
          <input name="interes_mora_pct" inputMode="decimal" defaultValue={e?.interes_mora_pct ?? 0} />
        </label>
        <label>
          Día de vencimiento del pago
          <input name="dia_vencimiento" type="number" min={1} max={28} defaultValue={e?.dia_vencimiento ?? 10} />
        </label>
        <label className="ancho">
          Datos para transferir (aparecen en los cobros)
          <textarea name="datos_transferencia" rows={3} defaultValue={e?.datos_transferencia ?? ""} placeholder={"Banco Estado, Cuenta Corriente 123456\nComunidad Edificio Los Aromos, RUT 65.123.456-7\nComprobante a: pagos@..."} />
        </label>
        <label className="ancho check">
          <input type="checkbox" name="recordar_morosos" defaultChecked={e?.recordar_morosos ?? false} />
          Recordarme cuándo cobrar a los morosos: el resumen diario avisa si pasaron 15 días sin escribirles (usted envía las cartas)
        </label>
        <label className="ancho">
          Notas
          <textarea name="notas" rows={2} defaultValue={e?.notas ?? ""} placeholder="Conserje, horarios, claves de acceso a sala de bombas, etc." />
        </label>
      </div>
      {estado.error && <p className="alerta">{estado.error}</p>}
      {estado.mensaje && <p className="exito">✓ {estado.mensaje}</p>}
      <div className="botones">
        <button className="primario" disabled={pendiente}>
          {pendiente ? "Guardando…" : edificio ? "Guardar cambios" : "Crear edificio"}
        </button>
        {edificio && (
          <button
            type="button"
            className="peligro"
            onClick={() => {
              if (confirm(`¿Eliminar "${edificio.nombre}" con TODAS sus unidades, residentes, cobros y pagos? Esto no se puede deshacer.`))
                eliminarEdificio(edificio.id);
            }}
          >
            Eliminar edificio
          </button>
        )}
      </div>
    </form>
  );
}
