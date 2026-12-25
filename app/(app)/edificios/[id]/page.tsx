import ImportarExcel from "@/components/edificios/ImportarExcel";
import TablaUnidades from "@/components/edificios/TablaUnidades";
import { pct } from "@/lib/formato";
import { supabaseServidor } from "@/lib/supabase/server";
import type { UnidadConPersonas } from "@/lib/tipos";

export default async function UnidadesEdificio({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await supabaseServidor();
  const { data, error } = await supabase
    .from("unidades")
    .select("*, personas(*)")
    .eq("edificio_id", id)
    .order("numero", { ascending: true })
    .order("nombre", { referencedTable: "personas" });
  if (error) throw error;
  const unidades = ((data ?? []) as UnidadConPersonas[]).sort((a, b) =>
    a.numero.localeCompare(b.numero, "es", { numeric: true }),
  );
  const suma = unidades.reduce((s, u) => s + Number(u.alicuota), 0);
  const residentes = unidades.reduce((s, u) => s + u.personas.length, 0);
  const sinContacto = unidades.filter((u) => !u.personas.some((p) => p.email || p.telefono)).length;

  return (
    <>
      <div className="resumen">
        <div><span className="numero-grande">{unidades.length}</span> unidades</div>
        <div><span className="numero-grande">{residentes}</span> residentes</div>
        <div className={unidades.length && Math.abs(suma - 100) > 0.01 ? "alerta" : ""}>
          <span className="numero-grande">{pct(suma)}</span> suma de alícuotas
        </div>
        {sinContacto > 0 && <div className="alerta"><span className="numero-grande">{sinContacto}</span> sin correo ni teléfono</div>}
      </div>
      {unidades.length > 0 && Math.abs(suma - 100) > 0.01 && (
        <p className="alerta">Las alícuotas deberían sumar 100%. Revíselas antes de emitir gastos comunes.</p>
      )}
      <ImportarExcel edificioId={id} />
      <TablaUnidades edificioId={id} unidades={unidades} />
    </>
  );
}
