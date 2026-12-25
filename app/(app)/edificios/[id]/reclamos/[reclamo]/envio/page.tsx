import Link from "next/link";
import { notFound } from "next/navigation";
import PanelEnvio from "@/components/envios/PanelEnvio";
import { configCorreo } from "@/lib/correo";
import { prepararReclamo } from "@/lib/envios";
import { supabaseServidor } from "@/lib/supabase/server";

export default async function EnviarRespuesta({ params }: { params: Promise<{ id: string; reclamo: string }> }) {
  const { id, reclamo } = await params;
  const supabase = await supabaseServidor();
  const [lista, correo] = await Promise.all([prepararReclamo(supabase, reclamo), configCorreo(supabase)]);
  if (!lista || lista.edificioId !== id) notFound();
  return (
    <>
      <p><Link href={`/edificios/${id}/reclamos/${reclamo}`}>← Volver al reclamo</Link></p>
      <h2>Enviar respuesta</h2>
      <PanelEnvio tipo="reclamo" origenId={reclamo} edificioId={id} items={lista.items} sinContacto={lista.sinContacto} correo={correo} />
    </>
  );
}
