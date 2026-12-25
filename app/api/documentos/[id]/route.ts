import { supabaseServidor } from "@/lib/supabase/server";

/** Abre un archivo privado: crea un enlace que dura un minuto y redirige a él. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await supabaseServidor();
  const { data } = await supabase.from("documentos").select("storage_path").eq("id", id).maybeSingle();
  if (!data) return new Response("No se encontró el documento", { status: 404 });
  const { data: enlace, error } = await supabase.storage.from("documentos").createSignedUrl(data.storage_path, 60);
  if (error) return new Response("No se pudo abrir el archivo", { status: 502 });
  return new Response(null, { status: 307, headers: { Location: enlace.signedUrl, "Cache-Control": "no-store" } });
}
