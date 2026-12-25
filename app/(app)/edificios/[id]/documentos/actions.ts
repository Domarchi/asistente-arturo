"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { borrarDocumentos, registrarDocumentos } from "@/lib/documentos";
import { campo, primerError } from "@/lib/formulario";
import type { Resultado } from "@/lib/resultado";
import { requerirUsuario } from "@/lib/supabase/server";
import { TIPOS_DOCUMENTO } from "@/lib/tipos";

const esquema = z.object({
  tipo: z.enum(TIPOS_DOCUMENTO, "Elija qué tipo de documento es"),
  nombre: z.string().max(200, "El nombre es demasiado largo").nullable(),
  fecha: z.iso.date("Elija la fecha del documento"),
});
const leer = (f: FormData) => esquema.safeParse({ tipo: f.get("tipo"), nombre: campo(f, "nombre"), fecha: f.get("fecha") });

export async function subirDocumentos(edificioId: string, f: FormData): Promise<Resultado> {
  const { supabase } = await requerirUsuario();
  const datos = leer(f);
  if (!datos.success) return { error: primerError(datos.error) };
  try {
    const ids = await registrarDocumentos(supabase, edificioId, datos.data.tipo, f, datos.data);
    if (!ids.length) return { error: "Elija el archivo" };
    revalidatePath(`/edificios/${edificioId}`, "layout");
    return { ok: true, mensaje: ids.length === 1 ? "Documento guardado" : `${ids.length} documentos guardados` };
  } catch (e) {
    return { error: "No se pudo guardar: " + (e as Error).message };
  }
}

export async function editarDocumento(edificioId: string, id: string, f: FormData): Promise<Resultado> {
  const { supabase } = await requerirUsuario();
  const datos = leer(f);
  if (!datos.success) return { error: primerError(datos.error) };
  if (!datos.data.nombre) return { error: "Falta el nombre" };
  const { error } = await supabase.from("documentos").update(datos.data).eq("id", id).eq("edificio_id", edificioId);
  if (error) return { error: "No se pudo guardar: " + error.message };
  revalidatePath(`/edificios/${edificioId}`, "layout");
  return { ok: true };
}

/** Borra un documento suelto. Los adjuntos de un gasto, pago o reclamo se quitan desde ahí. */
export async function eliminarDocumento(edificioId: string, id: string): Promise<Resultado> {
  const { supabase } = await requerirUsuario();
  const [gastos, pagos, fotos] = await Promise.all([
    supabase.from("gastos").select("id").eq("documento_id", id).limit(1),
    supabase.from("pagos").select("id").eq("comprobante_id", id).limit(1),
    supabase.from("reclamo_fotos").select("documento_id").eq("documento_id", id).limit(1),
  ]);
  if (gastos.error || pagos.error || fotos.error) return { error: "No se pudo eliminar. Intente de nuevo." };
  if (gastos.data.length || pagos.data.length || fotos.data.length) return { error: "Este archivo está adjunto a un gasto, pago o reclamo. Quítelo desde ahí." };
  await borrarDocumentos(supabase, [id]);
  revalidatePath(`/edificios/${edificioId}`, "layout");
  return { ok: true };
}
