"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { borrarDocumentos, registrarDocumento } from "@/lib/documentos";
import { sumarMeses } from "@/lib/fechas";
import { fecha, hoyChile } from "@/lib/formato";
import { campo, primerError } from "@/lib/formulario";
import type { Resultado } from "@/lib/resultado";
import { requerirUsuario } from "@/lib/supabase/server";

const refrescar = (edificioId: string) => revalidatePath(`/edificios/${edificioId}`, "layout");
const FRECUENCIA = "La frecuencia debe estar entre 1 y 120 meses";

const esquema = z.object({
  equipo: z.string("Falta el equipo o servicio").max(200, "El nombre es demasiado largo"),
  proveedor_id: z.uuid("Elija un proveedor de la lista").nullable(),
  frecuencia_meses: z.number(FRECUENCIA).int(FRECUENCIA).min(1, FRECUENCIA).max(120, FRECUENCIA),
  ultima_fecha: z.iso.date("La última fecha no es válida").nullable(),
  proxima_fecha: z.iso.date("La próxima fecha no es válida").nullable(),
  obligatoria: z.boolean(),
  notas: z.string().max(1000, "Las notas son demasiado largas").nullable(),
});

export async function guardarMantencion(edificioId: string, id: string | null, f: FormData): Promise<Resultado> {
  const { supabase } = await requerirUsuario();
  const datos = esquema.safeParse({
    equipo: campo(f, "equipo"),
    proveedor_id: campo(f, "proveedor_id"),
    frecuencia_meses: Number(f.get("frecuencia_meses")),
    ultima_fecha: campo(f, "ultima_fecha"),
    proxima_fecha: campo(f, "proxima_fecha"),
    obligatoria: f.get("obligatoria") === "on",
    notas: campo(f, "notas"),
  });
  if (!datos.success) return { error: primerError(datos.error) };
  const { ultima_fecha: ultima, frecuencia_meses } = datos.data;
  if (ultima && ultima > hoyChile()) return { error: "La última fecha no puede ser futura" };
  const proxima = datos.data.proxima_fecha ?? (ultima && sumarMeses(ultima, frecuencia_meses));
  if (!proxima) return { error: "Escriba cuándo se hizo la última vez o cuándo toca la próxima" };
  if (ultima && proxima <= ultima) return { error: "La próxima fecha debe ser posterior a la última" };

  const fila = { ...datos.data, proxima_fecha: proxima };
  const { error } = id
    ? await supabase.from("mantenciones").update(fila).eq("id", id).eq("edificio_id", edificioId)
    : await supabase.from("mantenciones").insert({ ...fila, edificio_id: edificioId });
  if (error) return { error: "No se pudo guardar: " + error.message };
  refrescar(edificioId);
  return { ok: true };
}

/** Anota que se hizo y calcula la próxima. El certificado queda en Documentos. */
export async function marcarRealizada(edificioId: string, id: string, f: FormData): Promise<Resultado> {
  const { supabase } = await requerirUsuario();
  const dia = z.iso.date().safeParse(f.get("fecha"));
  if (!dia.success) return { error: "Elija la fecha en que se hizo" };
  if (dia.data > hoyChile()) return { error: "La fecha no puede ser futura" };
  const { data: m } = await supabase.from("mantenciones").select("equipo, frecuencia_meses, ultima_fecha").eq("id", id).eq("edificio_id", edificioId).maybeSingle();
  if (!m) return { error: "No se encontró la mantención" };
  if (m.ultima_fecha && dia.data < m.ultima_fecha) return { error: `Ya hay una realizada el ${fecha(m.ultima_fecha)}, que es posterior` };

  let certificado: string | null = null;
  try {
    certificado = await registrarDocumento(supabase, edificioId, "certificado", f, { nombre: `Certificado ${m.equipo} ${fecha(dia.data)}`, fecha: dia.data });
  } catch (e) {
    return { error: "No se pudo guardar el certificado: " + (e as Error).message };
  }
  const proxima = sumarMeses(dia.data, m.frecuencia_meses);
  const { error } = await supabase.from("mantenciones").update({ ultima_fecha: dia.data, proxima_fecha: proxima }).eq("id", id);
  if (error) {
    await borrarDocumentos(supabase, [certificado]);
    return { error: "No se pudo guardar: " + error.message };
  }
  refrescar(edificioId);
  return { ok: true };
}

export async function eliminarMantencion(edificioId: string, id: string): Promise<Resultado> {
  const { supabase } = await requerirUsuario();
  const { error } = await supabase.from("mantenciones").delete().eq("id", id).eq("edificio_id", edificioId);
  if (error) return { error: "No se pudo eliminar: " + error.message };
  refrescar(edificioId);
  return { ok: true };
}
