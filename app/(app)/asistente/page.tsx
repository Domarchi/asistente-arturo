import { z } from "zod";
import Chat from "@/components/Chat";
import type { DocumentoElegido } from "@/lib/chat";
import { supabaseServidor } from "@/lib/supabase/server";

/** ?documento=<id> llega desde "Preguntar a la IA" en Documentos. */
export default async function PaginaAsistente({ searchParams }: { searchParams: Promise<{ documento?: string | string[] }> }) {
  const id = z.uuid().safeParse((await searchParams).documento);
  let documento: DocumentoElegido | null = null;
  if (id.success) {
    const { data } = await (await supabaseServidor()).from("documentos").select("id, nombre, edificios(nombre)").eq("id", id.data).maybeSingle();
    const d = data as unknown as { id: string; nombre: string; edificios: { nombre: string } | null } | null;
    if (d) documento = { id: d.id, nombre: d.nombre, edificio: d.edificios?.nombre ?? "" };
  }
  return <Chat documento={documento} />;
}
