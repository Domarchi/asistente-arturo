import Navegacion from "@/components/Navegacion";
import { supabaseServidor } from "@/lib/supabase/server";

export default async function LayoutApp({ children }: { children: React.ReactNode }) {
  const supabase = await supabaseServidor();
  const { data: edificios } = await supabase.from("edificios").select("id, nombre").order("nombre");

  return (
    <div className="app">
      <Navegacion edificios={edificios ?? []} />
      <main className="principal">{children}</main>
    </div>
  );
}
