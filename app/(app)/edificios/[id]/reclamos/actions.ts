"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { borrarDocumentos, registrarDocumentos } from "@/lib/documentos";
import { campo, primerError } from "@/lib/formulario";
import type { Resultado } from "@/lib/resultado";
import { requerirUsuario } from "@/lib/supabase/server";
import { ESTADOS_RECLAMO, PRIORIDADES } from "@/lib/tipos";

type Cliente = Awaited<ReturnType<typeof requerirUsuario>>["supabase"];
const refrescar = (edificioId: string) => revalidatePath(`/edificios/${edificioId}`, "layout");

const esquema = z.object({
  titulo: z.string("Escriba de qué se trata el reclamo").max(200, "El título es demasiado largo"),
  descripcion: z.string().max(5000, "La descripción es demasiado larga").nullable(),
  unidad_id: z.uuid("Elija la unidad de la lista").nullable(),
  prioridad: z.enum(PRIORIDADES, "Elija la prioridad"),
});

/** Guarda las fotos recién subidas y las une al reclamo. Si algo falla, no deja nada a medias. */
async function agregar(supabase: Cliente, edificioId: string, reclamoId: string, f: FormData): Promise<string | null> {
  let ids: string[] = [];
  try {
    ids = await registrarDocumentos(supabase, edificioId, "foto", f);
  } catch (e) {
    return (e as Error).message;
  }
  if (!ids.length) return null;
  const { error } = await supabase.from("reclamo_fotos").insert(ids.map((documento_id) => ({ reclamo_id: reclamoId, documento_id })));
  if (error) await borrarDocumentos(supabase, ids);
  return error?.message ?? null;
}

export async function guardarReclamo(edificioId: string, reclamoId: string | null, f: FormData): Promise<Resultado> {
  const { supabase } = await requerirUsuario();
  const datos = esquema.safeParse({
    titulo: campo(f, "titulo"),
    descripcion: campo(f, "descripcion"),
    unidad_id: campo(f, "unidad_id"),
    prioridad: f.get("prioridad"),
  });
  if (!datos.success) return { error: primerError(datos.error) };
  if (datos.data.unidad_id) {
    const { data } = await supabase.from("unidades").select("id").eq("id", datos.data.unidad_id).eq("edificio_id", edificioId).maybeSingle();
    if (!data) return { error: "La unidad no pertenece a este edificio" };
  }

  if (reclamoId) {
    const { error } = await supabase.from("reclamos").update(datos.data).eq("id", reclamoId).eq("edificio_id", edificioId);
    if (error) return { error: "No se pudo guardar: " + error.message };
    refrescar(edificioId);
    return { ok: true, mensaje: "Cambios guardados" };
  }
  const { data, error } = await supabase.from("reclamos").insert({ ...datos.data, edificio_id: edificioId }).select("id").single();
  if (error) return { error: "No se pudo guardar: " + error.message };
  const fallo = await agregar(supabase, edificioId, data.id, f);
  if (fallo) {
    await supabase.from("reclamos").delete().eq("id", data.id);
    return { error: "No se pudieron guardar las fotos: " + fallo };
  }
  refrescar(edificioId);
  return { ok: true, mensaje: "Reclamo registrado" };
}

export async function cambiarEstadoReclamo(edificioId: string, reclamoId: string, estado: string): Promise<Resultado> {
  const { supabase } = await requerirUsuario();
  const nuevo = z.enum(ESTADOS_RECLAMO).safeParse(estado);
  if (!nuevo.success) return { error: "Estado inválido" };
  const { error } = await supabase
    .from("reclamos")
    .update({ estado: nuevo.data, resuelto_en: nuevo.data === "resuelto" ? new Date().toISOString() : null })
    .eq("id", reclamoId)
    .eq("edificio_id", edificioId);
  if (error) return { error: "No se pudo cambiar: " + error.message };
  refrescar(edificioId);
  return { ok: true };
}

export async function guardarRespuesta(edificioId: string, reclamoId: string, f: FormData): Promise<Resultado> {
  const { supabase } = await requerirUsuario();
  const respuesta = campo(f, "respuesta");
  if (respuesta && respuesta.length > 5000) return { error: "La respuesta es demasiado larga" };
  const { error } = await supabase.from("reclamos").update({ respuesta }).eq("id", reclamoId).eq("edificio_id", edificioId);
  if (error) return { error: "No se pudo guardar: " + error.message };
  refrescar(edificioId);
  return { ok: true, mensaje: "Respuesta guardada" };
}

export async function agregarFotos(edificioId: string, reclamoId: string, f: FormData): Promise<Resultado> {
  const { supabase } = await requerirUsuario();
  if (!f.get("archivo_ruta")) return { error: "Elija las fotos" };
  const { data } = await supabase.from("reclamos").select("id").eq("id", reclamoId).eq("edificio_id", edificioId).maybeSingle();
  if (!data) return { error: "No se encontró el reclamo" };
  const fallo = await agregar(supabase, edificioId, reclamoId, f);
  if (fallo) return { error: "No se pudieron guardar las fotos: " + fallo };
  refrescar(edificioId);
  return { ok: true };
}

export async function quitarFoto(edificioId: string, reclamoId: string, documentoId: string): Promise<Resultado> {
  const { supabase } = await requerirUsuario();
  const { data } = await supabase.from("reclamo_fotos").select("documento_id").eq("reclamo_id", reclamoId).eq("documento_id", documentoId).maybeSingle();
  if (!data) return { error: "No se encontró la foto" };
  await borrarDocumentos(supabase, [documentoId]);
  refrescar(edificioId);
  return { ok: true };
}

export async function eliminarReclamo(edificioId: string, reclamoId: string): Promise<Resultado> {
  const { supabase } = await requerirUsuario();
  const { data: fotos, error: e1 } = await supabase.from("reclamo_fotos").select("documento_id").eq("reclamo_id", reclamoId);
  if (e1) return { error: "No se pudo eliminar: " + e1.message };
  const { error } = await supabase.from("reclamos").delete().eq("id", reclamoId).eq("edificio_id", edificioId);
  if (error) return { error: "No se pudo eliminar: " + error.message };
  await borrarDocumentos(supabase, fotos.map((x) => x.documento_id));
  refrescar(edificioId);
  redirect(`/edificios/${edificioId}/reclamos`);
}
