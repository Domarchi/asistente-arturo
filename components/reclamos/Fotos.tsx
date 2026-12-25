"use client";

import { agregarFotos, quitarFoto } from "@/app/(app)/edificios/[id]/reclamos/actions";
import BotonAccion from "@/components/BotonAccion";
import { ACEPTA_ARCHIVOS, conArchivo } from "@/lib/archivos";
import { useFormulario } from "@/lib/usar-formulario";

type Foto = { id: string; nombre: string; mime_type: string | null };
// Los navegadores no muestran HEIC (fotos de iPhone) ni PDF como imagen: esos van como enlace.
const seVe = (tipo: string | null) => ["image/jpeg", "image/png", "image/webp"].includes(tipo ?? "");

export default function Fotos({ edificioId, reclamoId, fotos }: { edificioId: string; reclamoId: string; fotos: Foto[] }) {
  const { estado, pendiente, onSubmit } = useFormulario(conArchivo(edificioId, agregarFotos.bind(null, edificioId, reclamoId)), { limpiar: true });
  return (
    <>
      {fotos.length > 0 && (
        <div className="fotos">
          {fotos.map((x) => (
            <figure key={x.id}>
              <a href={`/api/documentos/${x.id}`} target="_blank">
                {seVe(x.mime_type) ? <img src={`/api/documentos/${x.id}`} alt={x.nombre} loading="lazy" /> : <>📎 {x.nombre}</>}
              </a>
              <BotonAccion className="peligro" etiqueta={`Quitar ${x.nombre}`} confirmar="¿Quitar esta foto? No se puede recuperar." accion={quitarFoto.bind(null, edificioId, reclamoId, x.id)}>
                ✕
              </BotonAccion>
            </figure>
          ))}
        </div>
      )}
      <form onSubmit={onSubmit} className="form-linea">
        <input type="file" name="archivo" accept={ACEPTA_ARCHIVOS} multiple required aria-label="Fotos" />
        <button disabled={pendiente}>{pendiente ? "Subiendo…" : "Agregar fotos"}</button>
        {estado.error && <span className="alerta">{estado.error}</span>}
      </form>
    </>
  );
}
