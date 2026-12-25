import Link from "next/link";
import { notFound } from "next/navigation";
import { cancelarAsamblea, eliminarAsamblea } from "../actions";
import FormActa from "@/components/asambleas/FormActa";
import FormAsamblea from "@/components/asambleas/FormAsamblea";
import BotonAccion from "@/components/BotonAccion";
import { cargarUnidades, fechaChile } from "@/lib/cuentas";
import { fechaHoraLarga } from "@/lib/fechas";
import { diasEntre } from "@/lib/finanzas";
import { fecha, hoyChile } from "@/lib/formato";
import { supabaseServidor } from "@/lib/supabase/server";
import type { Asamblea } from "@/lib/tipos";

export default async function PaginaAsamblea({ params }: { params: Promise<{ id: string; asamblea: string }> }) {
  const { id, asamblea } = await params;
  const supabase = await supabaseServidor();
  const [{ data }, unidades, envios] = await Promise.all([
    supabase.from("asambleas").select("*, edificios(nombre, comuna)").eq("id", asamblea).eq("edificio_id", id).maybeSingle(),
    cargarUnidades(supabase, id),
    supabase.from("envios").select("creado_en").eq("referencia_id", asamblea).eq("tipo", "convocatoria").neq("estado", "error").order("creado_en", { ascending: false }).limit(1),
  ]);
  if (!data) notFound();
  const a = data as Asamblea & { edificios: { nombre: string; comuna: string | null } };
  const futura = new Date(a.fecha) > new Date();
  const dias = diasEntre(hoyChile(), fechaChile(a.fecha));
  const enviada = envios.data?.[0]?.creado_en as string | undefined;
  const plantilla = [
    `En ${a.edificios.comuna ?? "________"}, con fecha ${fechaHoraLarga(a.fecha)}${a.lugar ? `, en ${a.lugar}` : ""}, se reunió la asamblea ${a.tipo} de copropietarios de ${a.edificios.nombre}.`,
    "Presidió la sesión: ________\nActuó en la secretaría: ________",
    "Unidades presentes o representadas: ________",
    "Desarrollo de la sesión:\n",
  ].join("\n\n");

  return (
    <>
      <p><Link href={`/edificios/${id}/asambleas`}>← Todas las asambleas</Link></p>
      <h2 className="titulo-mes">Asamblea {a.tipo}</h2>
      <p className="ayuda">{fechaHoraLarga(a.fecha)}{a.lugar && ` · ${a.lugar}`}</p>

      {a.estado === "cancelada" && <p className="alerta">Esta asamblea está cancelada.</p>}
      {a.estado === "programada" && futura && (
        <div className="tarjeta">
          <h3>Citación</h3>
          <p>{dias === 0 ? "Es hoy." : dias === 1 ? "Es mañana." : `Faltan ${dias} días.`} <span className="ayuda">Revise en el reglamento y en la ley con cuántos días de anticipación hay que citar.</span></p>
          {!a.tabla && <p className="alerta">Falta la tabla con los temas a tratar. Agréguela antes de citar.</p>}
          {enviada && <p className="exito">✓ Última citación enviada el {fecha(enviada)}. Si cambia la fecha, el lugar o la tabla, vuelva a enviarla.</p>}
          <div className="botones">
            <Link className="boton primario" href={`/edificios/${id}/asambleas/${a.id}/envio`}>✉️ Enviar citación</Link>
            <a className="boton" href={`/api/pdf/convocatoria?id=${a.id}`} target="_blank">📄 Citación en PDF</a>
          </div>
        </div>
      )}
      {a.estado !== "cancelada" && !futura && (
        <div className="tarjeta">
          <h3>Asistencia y acta</h3>
          {a.estado === "programada" && <p className="ayuda">Complete lo que falta y guarde. Las líneas ________ son para llenar.</p>}
          <FormActa
            edificioId={id}
            asamblea={a}
            plantilla={plantilla}
            unidades={unidades.map((u) => ({ id: u.id, numero: u.numero, alicuota: Number(u.alicuota), nombres: u.personas.filter((p) => p.rol === "propietario").map((p) => p.nombre).join(", ") }))}
          />
          {a.estado === "realizada" && (
            <div className="botones"><a className="boton" href={`/api/pdf/acta?id=${a.id}`} target="_blank">📄 Acta en PDF</a></div>
          )}
        </div>
      )}

      <details className="tarjeta importar" open={!a.tabla && futura}>
        <summary>Fecha, lugar y tabla</summary>
        <FormAsamblea edificioId={id} asamblea={a} />
      </details>
      <div className="botones">
        {a.estado === "programada" && futura && (
          <BotonAccion confirmar="¿Cancelar esta asamblea? No se avisa a nadie automáticamente." accion={cancelarAsamblea.bind(null, id, a.id, true)}>Cancelar asamblea</BotonAccion>
        )}
        {a.estado === "cancelada" && <BotonAccion accion={cancelarAsamblea.bind(null, id, a.id, false)}>Volver a programarla</BotonAccion>}
        <BotonAccion className="peligro" confirmar="¿Eliminar esta asamblea con su acta? No se puede deshacer." accion={eliminarAsamblea.bind(null, id, a.id)}>Eliminar</BotonAccion>
      </div>
    </>
  );
}
