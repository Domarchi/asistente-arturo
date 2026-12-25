import Link from "next/link";
import FormPeriodo from "@/components/gastos/FormPeriodo";
import { clp, fecha, hoyChile, nombreMes } from "@/lib/formato";
import { supabaseServidor } from "@/lib/supabase/server";
import { todas } from "@/lib/supabase/todas";
import { MES_DEUDA_INICIAL, type Periodo } from "@/lib/tipos";

export default async function PaginaGastos({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await supabaseServidor();
  const [periodos, gastos] = await Promise.all([
    todas<Periodo>((d, h) => supabase.from("periodos").select("*").eq("edificio_id", id).neq("mes", MES_DEUDA_INICIAL).order("mes", { ascending: false }).range(d, h)),
    todas<{ periodo_id: string; monto: number }>((d, h) =>
      supabase.from("gastos").select("periodo_id, monto, periodos!inner(edificio_id)").eq("periodos.edificio_id", id).order("id").range(d, h),
    ),
  ]);
  const total = new Map<string, number>();
  for (const g of gastos) total.set(g.periodo_id, (total.get(g.periodo_id) ?? 0) + g.monto);

  // Se propone el mes siguiente al último creado o, si no hay ninguno, el mes actual.
  const [a, m] = (periodos[0]?.mes ?? hoyChile()).split("-").map(Number);
  const propuesto = !periodos.length ? { anio: a, mes: m } : m === 12 ? { anio: a + 1, mes: 1 } : { anio: a, mes: m + 1 };

  return (
    <>
      <div className="tarjeta">
        <p className="ayuda">Cree el mes, cargue sus gastos y emita: la página reparte el total entre las unidades según su alícuota.</p>
        <FormPeriodo key={`${propuesto.anio}-${propuesto.mes}`} edificioId={id} {...propuesto} />
      </div>
      {periodos.length === 0 ? (
        <p className="ayuda">Todavía no hay meses cargados.</p>
      ) : (
        <div className="lista-tarjetas">
          {periodos.map((p) => (
            <Link key={p.id} href={`/edificios/${id}/gastos/${p.id}`} className="tarjeta enlace">
              <strong className="mayuscula">{nombreMes(p.mes)}</strong>
              <span>
                <span className={`etiqueta ${p.estado}`}>{p.estado === "borrador" ? "En preparación" : "Emitido"}</span>
              </span>
              <span>{clp(total.get(p.id))} en gastos</span>
              <span className="ayuda">Vence el {fecha(p.vencimiento)}</span>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
