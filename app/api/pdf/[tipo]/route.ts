import type { NextRequest } from "next/server";
import { crearAvisoCobro, crearCartaCobranza, crearPdfAsamblea } from "@/lib/pdf/datos";
import { supabaseServidor } from "@/lib/supabase/server";

/**
 * /api/pdf/cobro?id=<cobro>       aviso de una unidad
 * /api/pdf/periodo?id=<periodo>   avisos de todo el mes
 * /api/pdf/cobranza?id=<unidad>   carta de cobranza
 * /api/pdf/convocatoria?id=<asamblea>, /api/pdf/acta?id=<asamblea>
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ tipo: string }> }) {
  const { tipo } = await params;
  const id = request.nextUrl.searchParams.get("id") ?? "";
  const supabase = await supabaseServidor();
  const pdf = !/^[0-9a-f-]{36}$/i.test(id)
    ? null
    : tipo === "cobro" || tipo === "periodo"
      ? await crearAvisoCobro(supabase, tipo, id)
      : tipo === "cobranza"
        ? await crearCartaCobranza(supabase, id)
        : tipo === "convocatoria" || tipo === "acta"
          ? await crearPdfAsamblea(supabase, tipo, id)
          : null;
  if (!pdf) return new Response("No se encontró el documento", { status: 404 });
  return new Response(new Uint8Array(pdf.contenido), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="documento.pdf"; filename*=UTF-8''${encodeURIComponent(pdf.nombre)}`,
      "Cache-Control": "no-store",
    },
  });
}
