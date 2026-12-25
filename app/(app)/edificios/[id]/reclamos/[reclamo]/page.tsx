import Link from "next/link";
import { notFound } from "next/navigation";
import { cambiarEstadoReclamo, eliminarReclamo } from "../actions";
import BotonAccion from "@/components/BotonAccion";
import FormReclamo from "@/components/reclamos/FormReclamo";
import FormRespuesta from "@/components/reclamos/FormRespuesta";
import Fotos from "@/components/reclamos/Fotos";
import { cargarUnidades } from "@/lib/cuentas";
import { fecha } from "@/lib/formato";
import { supabaseServidor } from "@/lib/supabase/server";
import { ESTADOS_RECLAMO, NOMBRE_ESTADO_RECLAMO, type Reclamo } from "@/lib/tipos";

type Fila = Reclamo & { unidades: { numero: string } | null; reclamo_fotos: { documentos: { id: string; nombre: string; mime_type: string | null } }[] };

export default async function PaginaReclamo({ params }: { params: Promise<{ id: string; reclamo: string }> }) {
  const { id, reclamo } = await params;
  const supabase = await supabaseServidor();
  const [{ data }, unidades] = await Promise.all([
    supabase.from("reclamos").select("*, unidades(numero), reclamo_fotos(documentos(id, nombre, mime_type))").eq("id", reclamo).eq("edificio_id", id).maybeSingle(),
    cargarUnidades(supabase, id),
  ]);
  if (!data) notFound();
  const r = data as unknown as Fila;

  return (
    <>
      <p><Link href={`/edificios/${id}/reclamos`}>← Todos los reclamos</Link></p>
      <h2 className="titulo-mes">{r.titulo}</h2>
      <p className="ayuda">
        {r.unidades ? `Unidad ${r.unidades.numero}` : "Espacio común"} · prioridad {r.prioridad} · registrado el {fecha(r.creado_en)}
        {r.resuelto_en && ` · resuelto el ${fecha(r.resuelto_en)}`}
      </p>
      <div className="tarjeta">
        <h3>Estado</h3>
        <div className="botones sin-margen">
          {ESTADOS_RECLAMO.map((x) => (
            <BotonAccion key={x} className={x === r.estado ? "primario" : ""} accion={cambiarEstadoReclamo.bind(null, id, r.id, x)}>
              {x === r.estado && "✓ "}{NOMBRE_ESTADO_RECLAMO[x]}
            </BotonAccion>
          ))}
        </div>
        {r.descripcion && <p className="texto-usuario separado">{r.descripcion}</p>}
      </div>
      <div className="tarjeta">
        <h3>Fotos</h3>
        <Fotos edificioId={id} reclamoId={r.id} fotos={r.reclamo_fotos.map((x) => x.documentos)} />
      </div>
      <div className="tarjeta">
        <h3>Respuesta al residente</h3>
        <FormRespuesta edificioId={id} reclamoId={r.id} respuesta={r.respuesta} />
        {r.respuesta && r.unidad_id && (
          <div className="botones"><Link className="boton primario" href={`/edificios/${id}/reclamos/${r.id}/envio`}>✉️ Enviar la respuesta guardada</Link></div>
        )}
        {!r.unidad_id && <p className="ayuda">Este reclamo no tiene unidad, así que no hay a quién enviarle la respuesta.</p>}
      </div>
      <details className="tarjeta importar">
        <summary>Editar o eliminar</summary>
        <FormReclamo edificioId={id} unidades={unidades.map(({ id, numero }) => ({ id, numero }))} reclamo={r} />
        <div className="botones">
          <BotonAccion className="peligro" confirmar="¿Eliminar este reclamo con sus fotos? No se puede deshacer." accion={eliminarReclamo.bind(null, id, r.id)}>Eliminar reclamo</BotonAccion>
        </div>
      </details>
    </>
  );
}
