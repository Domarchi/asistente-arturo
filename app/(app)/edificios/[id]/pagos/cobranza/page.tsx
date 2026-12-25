import Link from "next/link";
import PanelEnvio from "@/components/envios/PanelEnvio";
import { configCorreo } from "@/lib/correo";
import { prepararCobranza } from "@/lib/envios";
import { supabaseServidor } from "@/lib/supabase/server";

export default async function EnviarCobranza({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await supabaseServidor();
  const [lista, correo] = await Promise.all([prepararCobranza(supabase, id), configCorreo(supabase)]);
  return (
    <>
      <p><Link href={`/edificios/${id}/pagos`}>← Pagos y morosos</Link></p>
      <h2>Cartas de cobranza</h2>
      <p className="ayuda">Solo aparecen las unidades con deuda vencida.{correo.activo && " No vienen marcadas las que recibieron una carta hace menos de 15 días."}</p>
      <PanelEnvio tipo="cobranza" origenId={id} edificioId={id} items={lista.items} sinContacto={lista.sinContacto} correo={correo} />
    </>
  );
}
