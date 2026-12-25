import { supabaseServidor } from "@/lib/supabase/server";
import type { Proveedor } from "@/lib/tipos";
import ListaProveedores from "./ListaProveedores";

export default async function PaginaProveedores() {
  const supabase = await supabaseServidor();
  const { data, error } = await supabase.from("proveedores").select("*").order("nombre").order("id");
  if (error) throw error;
  return (
    <div className="pagina">
      <h1>Proveedores</h1>
      <p className="ayuda subtitulo">Sirven para todos los edificios. Se pueden elegir en los gastos y en las mantenciones.</p>
      <ListaProveedores proveedores={data as Proveedor[]} />
    </div>
  );
}
