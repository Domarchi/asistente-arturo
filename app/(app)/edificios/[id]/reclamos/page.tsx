import Link from "next/link";
import FormReclamo from "@/components/reclamos/FormReclamo";
import { cargarUnidades, fechaChile } from "@/lib/cuentas";
import { diasEntre } from "@/lib/finanzas";
import { fecha, hoyChile } from "@/lib/formato";
import { porUrgencia } from "@/lib/hoy";
import { supabaseServidor } from "@/lib/supabase/server";
import { todas } from "@/lib/supabase/todas";
import { NOMBRE_ESTADO_RECLAMO, type Reclamo } from "@/lib/tipos";

type Fila = Reclamo & { unidades: { numero: string } | null; reclamo_fotos: { documento_id: string }[] };

export default async function PaginaReclamos({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await supabaseServidor();
  const [unidades, reclamos] = await Promise.all([
    cargarUnidades(supabase, id),
    todas<Fila>((d, h) =>
      supabase
        .from("reclamos")
        .select("*, unidades(numero), reclamo_fotos(documento_id)")
        .eq("edificio_id", id)
        .order("creado_en", { ascending: false })
        .order("id")
        .range(d, h),
    ),
  ]);
  const hoy = hoyChile();
  const abiertos = reclamos.filter((r) => r.estado !== "resuelto").sort(porUrgencia);
  const resueltos = reclamos.filter((r) => r.estado === "resuelto").sort((a, b) => (b.resuelto_en ?? "").localeCompare(a.resuelto_en ?? ""));

  const lista = (filas: Fila[]) => (
    <div className="lista-unidades">
      {filas.map((r) => {
        const dias = diasEntre(fechaChile(r.creado_en), hoy);
        return (
          <Link key={r.id} href={`/edificios/${id}/reclamos/${r.id}`} className="unidad fila-enlace">
            <span className="unidad-cabecera">
              <strong>{r.unidades?.numero ?? "Común"}</strong>
              <span>{r.titulo}</span>
              {(r.prioridad === "urgente" || r.prioridad === "alta") && r.estado !== "resuelto" && <span className="etiqueta moroso">{r.prioridad}</span>}
              <span className={`etiqueta ${r.estado === "en_curso" ? "borrador" : ""}`}>{NOMBRE_ESTADO_RECLAMO[r.estado]}</span>
              {r.reclamo_fotos.length > 0 && <span className="ayuda">📷 {r.reclamo_fotos.length}</span>}
              <span className="ayuda">
                {r.estado === "resuelto" ? `Resuelto el ${fecha(r.resuelto_en)}` : dias === 0 ? "Hoy" : `Hace ${dias} ${dias === 1 ? "día" : "días"}`}
              </span>
            </span>
          </Link>
        );
      })}
    </div>
  );

  return (
    <>
      <div className="tarjeta">
        <h3>Reclamos abiertos {abiertos.length > 0 && <span className="etiqueta moroso">{abiertos.length}</span>}</h3>
        {abiertos.length ? lista(abiertos) : <p className="exito">✓ No hay reclamos pendientes.</p>}
      </div>
      <div className="tarjeta">
        <h3>Registrar un reclamo</h3>
        <FormReclamo edificioId={id} unidades={unidades.map(({ id, numero }) => ({ id, numero }))} />
      </div>
      {resueltos.length > 0 && (
        <details className="tarjeta importar">
          <summary>Resueltos ({resueltos.length})</summary>
          {lista(resueltos)}
        </details>
      )}
    </>
  );
}
