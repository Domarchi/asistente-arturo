import { createHash, timingSafeEqual } from "node:crypto";
import { enviarResumen, urlPagina } from "@/lib/resumen";
import { supabaseAdmin } from "@/lib/supabase/server";

export const maxDuration = 120;

const huella = (s: string) => createHash("sha256").update(s).digest();

/** Lo llama Vercel cada mañana (ver vercel.json) con el secreto CRON_SECRET. Le escribe solo a Arturo. */
export async function GET(request: Request) {
  const secreto = process.env.CRON_SECRET?.trim();
  const recibido = request.headers.get("authorization") ?? "";
  if (!secreto || !timingSafeEqual(huella(recibido), huella(`Bearer ${secreto}`))) return Response.json({ error: "No autorizado" }, { status: 401 });
  try {
    const r = await enviarResumen(supabaseAdmin(), { url: urlPagina(new URL(request.url).origin), manual: false });
    if (r.estado === "error") console.error("No salió el resumen diario:", r.error);
    // Sin el correo en la respuesta: queda en los registros de Vercel.
    return Response.json({ estado: r.estado }, { status: r.estado === "error" ? 500 : 200 });
  } catch (e) {
    console.error("Falló el resumen diario:", e);
    return Response.json({ estado: "error" }, { status: 500 });
  }
}
