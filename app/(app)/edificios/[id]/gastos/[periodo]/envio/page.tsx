import Link from "next/link";
import { notFound } from "next/navigation";
import PanelEnvio from "@/components/envios/PanelEnvio";
import { configCorreo } from "@/lib/correo";
import { prepararCobros } from "@/lib/envios";
import { supabaseServidor } from "@/lib/supabase/server";

export default async function EnviarCobros({ params }: { params: Promise<{ id: string; periodo: string }> }) {
  const { id, periodo } = await params;
  const supabase = await supabaseServidor();
  const [lista, correo] = await Promise.all([prepararCobros(supabase, periodo), configCorreo(supabase)]);
  if (!lista || lista.edificioId !== id) notFound();
  return (
    <>
      <p><Link href={`/edificios/${id}/gastos/${periodo}`}>← Volver al mes</Link></p>
      <h2>Enviar avisos de cobro</h2>
      <PanelEnvio tipo="cobro" origenId={periodo} edificioId={id} items={lista.items} sinContacto={lista.sinContacto} correo={correo} />
    </>
  );
}
