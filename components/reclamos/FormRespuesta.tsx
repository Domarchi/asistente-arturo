"use client";

import { guardarRespuesta } from "@/app/(app)/edificios/[id]/reclamos/actions";
import RellenarBorrador from "@/components/RellenarBorrador";
import { useFormulario } from "@/lib/usar-formulario";

export default function FormRespuesta({ edificioId, reclamoId, respuesta }: { edificioId: string; reclamoId: string; respuesta: string | null }) {
  const { estado, pendiente, onSubmit } = useFormulario(guardarRespuesta.bind(null, edificioId, reclamoId));
  return (
    <form onSubmit={onSubmit}>
      <RellenarBorrador tipo="respuesta" />
      <textarea name="respuesta" rows={5} defaultValue={respuesta ?? ""} aria-label="Respuesta" placeholder="Ej: Mañana a las 10:00 irá el gásfiter a revisar la filtración." />
      <p className="ayuda">El saludo y su firma se agregan solos. Guardar no envía nada.</p>
      {estado.error && <p className="alerta">{estado.error}</p>}
      {estado.mensaje && <p className="exito">✓ {estado.mensaje}</p>}
      <button disabled={pendiente}>{pendiente ? "Guardando…" : "Guardar respuesta"}</button>
    </form>
  );
}
