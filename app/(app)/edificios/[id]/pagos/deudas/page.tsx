import Link from "next/link";
import FormDeudas from "@/components/pagos/FormDeudas";
import { cargarCuentas } from "@/lib/cuentas";
import { hoyChile } from "@/lib/formato";
import { supabaseServidor } from "@/lib/supabase/server";
import { MES_DEUDA_INICIAL } from "@/lib/tipos";

const restarDia = (dia: string) => new Date(Date.parse(dia + "T12:00:00Z") - 86_400_000).toISOString().slice(0, 10);

export default async function PaginaDeudas({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await supabaseServidor();
  const [{ unidades, cobros }, inicial, emitidos] = await Promise.all([
    cargarCuentas(supabase, id),
    supabase.from("periodos").select("id, vencimiento").eq("edificio_id", id).eq("mes", MES_DEUDA_INICIAL).maybeSingle(),
    supabase.from("periodos").select("id").eq("edificio_id", id).eq("estado", "emitido").limit(1),
  ]);
  if (inicial.error) throw inicial.error;
  if (emitidos.error) throw emitidos.error;
  const hoy = hoyChile();

  return (
    <>
      <p><Link href={`/edificios/${id}/pagos`}>← Pagos y morosos</Link></p>
      <h2>Deudas anteriores</h2>
      {unidades.length === 0 ? (
        <p className="ayuda">Primero cargue las unidades del edificio.</p>
      ) : (
        <FormDeudas
          edificioId={id}
          // Por defecto, el último día del mes pasado.
          fecha={inicial.data?.vencimiento ?? restarDia(hoy.slice(0, 7) + "-01")}
          maxima={restarDia(hoy)}
          yaEmitio={emitidos.data.length > 0}
          unidades={unidades.map((u) => {
            const c = (cobros.get(u.id) ?? []).find((x) => x.periodo_id === inicial.data?.id);
            return { id: u.id, numero: u.numero, nombres: u.personas.map((p) => p.nombre).join(", "), deuda: c?.gasto_comun ?? 0, interes: c?.interes ?? 0 };
          })}
        />
      )}
    </>
  );
}
