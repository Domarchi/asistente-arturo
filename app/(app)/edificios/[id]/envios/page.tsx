import Link from "next/link";
import { supabaseServidor } from "@/lib/supabase/server";
import type { Envio } from "@/lib/tipos";

const ULTIMOS = 200;
const TIPOS: Record<string, string> = { cobro: "Aviso de cobro", cobranza: "Carta de cobranza", convocatoria: "Citación a asamblea", reclamo: "Respuesta a reclamo", aviso: "Aviso", prueba: "Prueba" };
const ESTADOS: Record<Envio["estado"], string> = { enviado: "Enviado", error: "Error", abierto_whatsapp: "WhatsApp abierto" };

export default async function HistorialEnvios({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await supabaseServidor();
  const { data, error } = await supabase
    .from("envios")
    .select("*, unidades(numero), personas(nombre)")
    .eq("edificio_id", id)
    .order("creado_en", { ascending: false })
    .limit(ULTIMOS);
  if (error) throw error;
  const envios = data as (Envio & { unidades: { numero: string } | null; personas: { nombre: string } | null })[];

  return (
    <>
    <div className="tarjeta">
      <h3>Avisar a los residentes</h3>
      <p>Corte de agua, trabajos, ruidos… para todo el edificio o algunas unidades.</p>
      <Link className="boton primario" href={`/edificios/${id}/envios/aviso`}>✉️ Escribir un aviso</Link>
    </div>
    <div className="tarjeta">
      <h3>Historial de envíos</h3>
      <p className="ayuda">También se envía desde cada mes, desde “Pagos y morosos”, desde cada asamblea y desde cada reclamo. Aquí queda anotado todo.</p>
      {envios.length === 0 ? (
        <p className="ayuda">Todavía no se ha enviado nada.</p>
      ) : (
        <div className="tabla-scroll">
          <table className="tabla">
            <thead><tr><th>Fecha</th><th>Unidad</th><th>Destinatario</th><th>Qué</th><th>Estado</th></tr></thead>
            <tbody>
              {envios.map((x) => (
                <tr key={x.id}>
                  <td className="fecha">{new Date(x.creado_en).toLocaleString("es-CL", { timeZone: "America/Santiago", dateStyle: "short", timeStyle: "short" })}</td>
                  <td>{x.unidades?.numero ?? "—"}</td>
                  <td>{x.personas?.nombre}<div className="ayuda">{x.destinatario}</div></td>
                  <td>{TIPOS[x.tipo] ?? x.tipo}<div className="ayuda">{x.asunto}</div></td>
                  <td className={x.estado === "error" ? "alerta" : ""}>{ESTADOS[x.estado]}{x.error && <div>{x.error}</div>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {envios.length === ULTIMOS && <p className="ayuda">Se muestran los últimos {ULTIMOS}.</p>}
    </div>
    </>
  );
}
