import { configCorreo } from "@/lib/correo";
import FormAjustes from "./FormAjustes";
import ProbarCorreo from "./ProbarCorreo";
import ResumenDiario from "./ResumenDiario";
import { fecha } from "@/lib/formato";
import { faltaParaAutomatico } from "@/lib/resumen";
import { supabaseServidor } from "@/lib/supabase/server";
import type { Ajustes } from "@/lib/tipos";

export default async function PaginaAjustes() {
  const supabase = await supabaseServidor();
  const { data } = await supabase.from("ajustes").select("*").single();
  const [correo, { data: ultimo }] = await Promise.all([
    configCorreo(supabase),
    supabase.from("envios").select("creado_en, error").eq("tipo", "resumen").order("creado_en", { ascending: false }).limit(1).maybeSingle(),
  ]);
  return (
    <div className="pagina">
      <h1>Ajustes</h1>
      <FormAjustes ajustes={data as Ajustes} conCorreo={correo.activo} />
      {correo.activo ? (
        <>
          <ResumenDiario
            problema={correo.problema}
            email={correo.emailAdmin}
            falta={faltaParaAutomatico()}
            ultimo={ultimo && { fecha: fecha(ultimo.creado_en), error: ultimo.error }}
          />
          <ProbarCorreo problema={correo.problema} email={correo.emailAdmin} />
        </>
      ) : (
        <p className="ayuda">Los mensajes a residentes se envían por WhatsApp. El correo y el resumen diario no están activados.</p>
      )}
    </div>
  );
}
