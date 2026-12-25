"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { aInstante } from "@/lib/fechas";
import { leerDecimal } from "@/lib/formato";
import { campo, primerError } from "@/lib/formulario";
import type { Resultado } from "@/lib/resultado";
import { requerirUsuario } from "@/lib/supabase/server";

const refrescar = (edificioId: string) => revalidatePath(`/edificios/${edificioId}`, "layout");

const esquema = z.object({
  tipo: z.enum(["ordinaria", "extraordinaria"], "Elija el tipo de asamblea"),
  fecha: z.string().regex(/^20\d\d-\d\d-\d\dT\d\d:\d\d/, "Elija la fecha y la hora"),
  lugar: z.string().max(300, "El lugar es demasiado largo").nullable(),
  tabla: z.string().max(5000, "La tabla es demasiado larga").nullable(),
});

export async function guardarAsamblea(edificioId: string, id: string | null, f: FormData): Promise<Resultado> {
  const { supabase } = await requerirUsuario();
  const datos = esquema.safeParse({ tipo: f.get("tipo"), fecha: f.get("fecha"), lugar: campo(f, "lugar"), tabla: campo(f, "tabla") });
  if (!datos.success) return { error: primerError(datos.error) };
  const fila = { ...datos.data, fecha: aInstante(datos.data.fecha) };
  if (id) {
    const { error } = await supabase.from("asambleas").update(fila).eq("id", id).eq("edificio_id", edificioId);
    if (error) return { error: "No se pudo guardar: " + error.message };
    refrescar(edificioId);
    return { ok: true, mensaje: "Cambios guardados" };
  }
  const { data, error } = await supabase.from("asambleas").insert({ ...fila, edificio_id: edificioId }).select("id").single();
  if (error) return { error: "No se pudo guardar: " + error.message };
  refrescar(edificioId);
  redirect(`/edificios/${edificioId}/asambleas/${data.id}`);
}

const esquemaActa = z.object({
  asistencia_pct: z.number().min(0, "La asistencia no puede ser negativa").max(100, "La asistencia no puede superar 100%").nullable(),
  acta: z.string().max(50_000, "El acta es demasiado larga").nullable(),
  acuerdos: z.string().max(10_000, "Los acuerdos son demasiado largos").nullable(),
});

export async function guardarActa(edificioId: string, id: string, f: FormData): Promise<Resultado> {
  const { supabase } = await requerirUsuario();
  const asistencia = campo(f, "asistencia_pct");
  const datos = esquemaActa.safeParse({ asistencia_pct: asistencia === null ? null : leerDecimal(asistencia), acta: campo(f, "acta"), acuerdos: campo(f, "acuerdos") });
  if (!datos.success) return { error: primerError(datos.error) };
  const { data: a } = await supabase.from("asambleas").select("fecha, estado").eq("id", id).eq("edificio_id", edificioId).maybeSingle();
  if (!a) return { error: "No se encontró la asamblea" };
  if (a.estado === "cancelada") return { error: "La asamblea está cancelada" };
  if (new Date(a.fecha) > new Date()) return { error: "La asamblea todavía no se realiza" };
  const { error } = await supabase.from("asambleas").update({ ...datos.data, estado: "realizada" }).eq("id", id);
  if (error) return { error: "No se pudo guardar: " + error.message };
  refrescar(edificioId);
  return { ok: true, mensaje: "Acta guardada" };
}

export async function cancelarAsamblea(edificioId: string, id: string, cancelar: boolean): Promise<Resultado> {
  const { supabase } = await requerirUsuario();
  const { error } = await supabase
    .from("asambleas")
    .update({ estado: cancelar ? "cancelada" : "programada" })
    .eq("id", id)
    .eq("edificio_id", edificioId)
    .eq("estado", cancelar ? "programada" : "cancelada");
  if (error) return { error: "No se pudo cambiar: " + error.message };
  refrescar(edificioId);
  return { ok: true };
}

export async function eliminarAsamblea(edificioId: string, id: string): Promise<Resultado> {
  const { supabase } = await requerirUsuario();
  const { error } = await supabase.from("asambleas").delete().eq("id", id).eq("edificio_id", edificioId);
  if (error) return { error: "No se pudo eliminar: " + error.message };
  refrescar(edificioId);
  redirect(`/edificios/${edificioId}/asambleas`);
}
