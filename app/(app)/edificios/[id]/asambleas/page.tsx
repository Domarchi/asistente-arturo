import Link from "next/link";
import FormAsamblea from "@/components/asambleas/FormAsamblea";
import { fechaHoraLarga } from "@/lib/fechas";
import { pct } from "@/lib/formato";
import { supabaseServidor } from "@/lib/supabase/server";
import { todas } from "@/lib/supabase/todas";
import type { Asamblea } from "@/lib/tipos";

export default async function PaginaAsambleas({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await supabaseServidor();
  const asambleas = await todas<Asamblea>((d, h) =>
    supabase.from("asambleas").select("*").eq("edificio_id", id).order("fecha", { ascending: false }).order("id").range(d, h),
  );
  const ahora = new Date().toISOString();
  const futura = (a: Asamblea) => a.estado === "programada" && new Date(a.fecha).toISOString() > ahora;

  return (
    <>
      <div className="tarjeta">
        <h3>Asambleas</h3>
        {asambleas.length === 0 && <p className="ayuda">Todavía no hay asambleas.</p>}
        <div className="lista-unidades">
          {asambleas.map((a) => (
            <Link key={a.id} href={`/edificios/${id}/asambleas/${a.id}`} className="unidad fila-enlace">
              <span className="unidad-cabecera">
                <strong className="mayuscula">{a.tipo}</strong>
                <span>{fechaHoraLarga(a.fecha)}</span>
                {a.estado === "realizada" ? (
                  <span className="etiqueta">Realizada{a.asistencia_pct !== null && ` · asistió ${pct(a.asistencia_pct)}`}</span>
                ) : a.estado === "cancelada" ? (
                  <span className="etiqueta moroso">Cancelada</span>
                ) : (
                  <span className="etiqueta borrador">{futura(a) ? "Programada" : "Falta el acta"}</span>
                )}
              </span>
            </Link>
          ))}
        </div>
      </div>
      <div className="tarjeta">
        <h3>Nueva asamblea</h3>
        <FormAsamblea edificioId={id} />
      </div>
    </>
  );
}
