import ListaMantenciones from "@/components/mantenciones/ListaMantenciones";
import { fecha, hoyChile, nombreMes } from "@/lib/formato";
import { calendario } from "@/lib/mantenciones";
import { supabaseServidor } from "@/lib/supabase/server";
import { todas } from "@/lib/supabase/todas";
import type { Mantencion, Proveedor } from "@/lib/tipos";

export default async function PaginaMantenciones({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await supabaseServidor();
  const [mantenciones, proveedores] = await Promise.all([
    todas<Mantencion>((d, h) => supabase.from("mantenciones").select("*").eq("edificio_id", id).order("proxima_fecha").order("id").range(d, h)),
    supabase.from("proveedores").select("id, nombre, telefono").order("nombre"),
  ]);
  if (proveedores.error) throw proveedores.error;
  const hoy = hoyChile();

  return (
    <>
      <ListaMantenciones edificioId={id} hoy={hoy} mantenciones={mantenciones} proveedores={proveedores.data as Pick<Proveedor, "id" | "nombre" | "telefono">[]} />
      {mantenciones.length > 0 && (
        <div className="tarjeta">
          <h3>Próximos 12 meses</h3>
          <div className="calendario">
            {calendario(mantenciones, hoy).map(({ mes, tareas }) => (
              <div key={mes} className={tareas.length ? "" : "vacio"}>
                <b className="mayuscula">{nombreMes(mes)}</b>
                {tareas.length ? tareas.map(({ fecha: dia, m }) => <div key={m.id + dia}>{m.proxima_fecha < hoy && dia === hoy ? <span className="alerta">Atrasada</span> : fecha(dia).slice(0, 5)} · {m.equipo}</div>) : <div className="ayuda">—</div>}
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
