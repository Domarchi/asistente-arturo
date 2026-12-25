import Link from "next/link";
import EditorAviso from "@/components/envios/EditorAviso";
import { configCorreo } from "@/lib/correo";
import { supabaseServidor } from "@/lib/supabase/server";

export default async function PaginaAviso({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const correo = await configCorreo(await supabaseServidor());
  return (
    <>
      <p><Link href={`/edificios/${id}/envios`}>← Envíos</Link></p>
      <h2>Aviso a los residentes</h2>
      <EditorAviso edificioId={id} correo={correo} />
    </>
  );
}
