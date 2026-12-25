import Link from "next/link";
import FormEdificio from "@/components/edificios/FormEdificio";
import { supabaseServidor } from "@/lib/supabase/server";

export default async function PaginaEdificios() {
  const supabase = await supabaseServidor();
  const { data: edificios, error } = await supabase
    .from("edificios")
    .select("id, nombre, direccion, comuna, unidades(count)")
    .order("nombre");

  if (error) throw error;

  return (
    <div className="pagina">
      <h1>Edificios</h1>
      {edificios && edificios.length > 0 && (
        <div className="lista-tarjetas">
          {edificios.map((e) => (
            <Link key={e.id} href={`/edificios/${e.id}`} className="tarjeta enlace">
              <strong>{e.nombre}</strong>
              <span className="ayuda">{[e.direccion, e.comuna].filter(Boolean).join(", ") || "Sin dirección"}</span>
              <span className="ayuda">{(e.unidades as unknown as { count: number }[])[0]?.count ?? 0} unidades</span>
            </Link>
          ))}
        </div>
      )}
      <h2>Agregar edificio</h2>
      <FormEdificio />
    </div>
  );
}
