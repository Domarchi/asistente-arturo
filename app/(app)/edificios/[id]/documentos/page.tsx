import ListaDocumentos, { type DocumentoLista } from "@/components/documentos/ListaDocumentos";
import { hoyChile } from "@/lib/formato";
import { supabaseServidor } from "@/lib/supabase/server";
import { todas } from "@/lib/supabase/todas";
import type { Documento } from "@/lib/tipos";

type Fila = Documento & { gastos: { periodo_id: string }[]; pagos: { unidad_id: string }[]; reclamo_fotos: { reclamo_id: string }[] };

export default async function PaginaDocumentos({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await supabaseServidor();
  const filas = await todas<Fila>((d, h) =>
    supabase
      .from("documentos")
      .select("*, gastos(periodo_id), pagos(unidad_id), reclamo_fotos(reclamo_id)")
      .eq("edificio_id", id)
      .order("fecha", { ascending: false })
      .order("id")
      .range(d, h),
  );
  const documentos: DocumentoLista[] = filas.map(({ gastos, pagos, reclamo_fotos, ...d }) => ({
    ...d,
    adjuntoA: gastos[0]
      ? { texto: "un gasto", ruta: `/edificios/${id}/gastos/${gastos[0].periodo_id}` }
      : pagos[0]
        ? { texto: "un pago", ruta: `/edificios/${id}/pagos/${pagos[0].unidad_id}` }
        : reclamo_fotos[0]
          ? { texto: "un reclamo", ruta: `/edificios/${id}/reclamos/${reclamo_fotos[0].reclamo_id}` }
          : null,
  }));
  return <ListaDocumentos edificioId={id} documentos={documentos} hoy={hoyChile()} />;
}
