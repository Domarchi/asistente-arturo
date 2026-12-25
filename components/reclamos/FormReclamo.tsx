"use client";

import { guardarReclamo } from "@/app/(app)/edificios/[id]/reclamos/actions";
import { ACEPTA_ARCHIVOS, conArchivo } from "@/lib/archivos";
import { PRIORIDADES, type Reclamo } from "@/lib/tipos";
import { useFormulario } from "@/lib/usar-formulario";

type Props = { edificioId: string; unidades: { id: string; numero: string }[]; reclamo?: Reclamo };

export default function FormReclamo({ edificioId, unidades, reclamo: r }: Props) {
  const { estado, pendiente, onSubmit } = useFormulario(conArchivo(edificioId, guardarReclamo.bind(null, edificioId, r?.id ?? null)), { limpiar: !r });
  return (
    <form onSubmit={onSubmit} className="formulario">
      <div className="campos">
        <label className="ancho">
          ¿De qué se trata?
          <input name="titulo" defaultValue={r?.titulo} required placeholder="Ej: Filtración en el baño" />
        </label>
        <label>
          Unidad
          <select name="unidad_id" defaultValue={r?.unidad_id ?? ""}>
            <option value="">Espacio común / sin unidad</option>
            {unidades.map((u) => <option key={u.id} value={u.id}>{u.numero}</option>)}
          </select>
        </label>
        <label>
          Prioridad
          <select name="prioridad" defaultValue={r?.prioridad ?? "normal"}>
            {PRIORIDADES.map((p) => <option key={p}>{p}</option>)}
          </select>
        </label>
        <label className="ancho">
          Descripción
          <textarea name="descripcion" rows={3} defaultValue={r?.descripcion ?? ""} />
        </label>
        {!r && (
          <label className="ancho">
            Fotos (opcional)
            <input type="file" name="archivo" accept={ACEPTA_ARCHIVOS} multiple />
          </label>
        )}
      </div>
      {estado.error && <p className="alerta">{estado.error}</p>}
      {estado.mensaje && <p className="exito">✓ {estado.mensaje}</p>}
      <div className="botones"><button className="primario" disabled={pendiente}>{pendiente ? "Guardando…" : r ? "Guardar cambios" : "Registrar reclamo"}</button></div>
    </form>
  );
}
