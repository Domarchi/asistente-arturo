import FormEdificio from "@/components/edificios/FormEdificio";
import { supabaseServidor } from "@/lib/supabase/server";
import type { Edificio } from "@/lib/tipos";

export default async function DatosEdificio({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await supabaseServidor();
  const { data } = await supabase.from("edificios").select("*").eq("id", id).single();
  return <FormEdificio edificio={data as Edificio} />;
}
