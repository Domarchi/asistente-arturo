import Link from "next/link";
import { notFound } from "next/navigation";
import PanelEnvio from "@/components/envios/PanelEnvio";
import { configCorreo } from "@/lib/correo";
import { prepararConvocatoria } from "@/lib/envios";
import { supabaseServidor } from "@/lib/supabase/server";

export default async function EnviarConvocatoria({ params }: { params: Promise<{ id: string; asamblea: string }> }) {
  const { id, asamblea } = await params;
  const supabase = await supabaseServidor();
  const [lista, correo] = await Promise.all([prepararConvocatoria(supabase, asamblea), configCorreo(supabase)]);
  if (!lista || lista.edificioId !== id) notFound();
  return (
    <>
      <p><Link href={`/edificios/${id}/asambleas/${asamblea}`}>← Volver a la asamblea</Link></p>
      <h2>Enviar citación</h2>
      <p className="ayuda">Vienen marcados los propietarios. Quien tiene varias unidades recibe un solo correo.</p>
      <PanelEnvio tipo="convocatoria" origenId={asamblea} edificioId={id} items={lista.items} sinContacto={lista.sinContacto} correo={correo} />
    </>
  );
}
