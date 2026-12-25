import { notFound } from "next/navigation";
import Pestanas from "@/components/edificios/Pestanas";
import { supabaseServidor } from "@/lib/supabase/server";

export default async function LayoutEdificio({ children, params }: { children: React.ReactNode; params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await supabaseServidor();
  const { data: edificio, error } = await supabase.from("edificios").select("nombre, direccion, comuna").eq("id", id).maybeSingle();
  if (error && error.code !== "22P02") throw error; // 22P02: el enlace no trae un id válido
  if (!edificio) notFound();

  return (
    <div className="pagina">
      <h1>{edificio.nombre}</h1>
      <p className="ayuda subtitulo">{[edificio.direccion, edificio.comuna].filter(Boolean).join(", ")}</p>
      <Pestanas id={id} />
      {children}
    </div>
  );
}
