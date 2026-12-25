"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { hoyChile, leerPesos } from "@/lib/formato";
import type { Resultado } from "@/lib/resultado";
import { requerirUsuario } from "@/lib/supabase/server";
import { todas } from "@/lib/supabase/todas";
import { MES_DEUDA_INICIAL } from "@/lib/tipos";

/**
 * Guarda lo que cada unidad debía antes de usar la página. Reemplaza lo que hubiera cargado antes.
 * Campos: fecha, deuda_<unidad> (sin intereses) e interes_<unidad>.
 */
export async function guardarDeudas(edificioId: string, f: FormData): Promise<Resultado> {
  const { supabase } = await requerirUsuario();
  const fecha = z.iso.date().safeParse(f.get("fecha"));
  if (!fecha.success) return { error: "Elija hasta qué fecha está calculada la deuda" };
  if (fecha.data >= hoyChile()) return { error: "La fecha debe ser anterior a hoy" };
  if (fecha.data < "2001-01-01") return { error: "La fecha es demasiado antigua" };

  let unidades: { id: string; numero: string }[];
  try {
    unidades = await todas((d, h) => supabase.from("unidades").select("id, numero").eq("edificio_id", edificioId).order("id").range(d, h));
  } catch (e) {
    return { error: "No se pudieron leer las unidades: " + (e as Error).message };
  }

  const filas = [];
  for (const u of unidades) {
    const montos: number[] = [];
    for (const campo of ["deuda", "interes"]) {
      const escrito = String(f.get(`${campo}_${u.id}`) ?? "").trim();
      const monto = leerPesos(escrito);
      if ((escrito && !/\d/.test(escrito)) || monto < 0 || monto > 10_000_000_000) return { error: `Revise el monto de la unidad ${u.numero}` };
      montos.push(monto);
    }
    const [deuda, interes] = montos;
    if (deuda + interes > 0) filas.push({ unidad_id: u.id, gasto_comun: deuda, interes, total_mes: deuda + interes, vencimiento: fecha.data });
  }

  const listo = (mensaje: string): Resultado => {
    revalidatePath(`/edificios/${edificioId}`, "layout");
    return { ok: true, mensaje };
  };

  if (!filas.length) {
    const { error } = await supabase.from("periodos").delete().eq("edificio_id", edificioId).eq("mes", MES_DEUDA_INICIAL);
    return error ? { error: "No se pudo guardar: " + error.message } : listo("Ninguna unidad tiene deuda anterior");
  }

  // emitido_en al mediodía de Chile de esa fecha: desde ahí se cuentan los intereses del primer mes que se emita.
  const { data: periodo, error: e1 } = await supabase
    .from("periodos")
    .upsert(
      { edificio_id: edificioId, mes: MES_DEUDA_INICIAL, estado: "cerrado", vencimiento: fecha.data, emitido_en: `${fecha.data}T15:00:00Z` },
      { onConflict: "edificio_id,mes" },
    )
    .select("id")
    .single();
  if (e1) return { error: "No se pudo guardar: " + e1.message };

  const { error: e2 } = await supabase
    .from("cobros")
    .upsert(filas.map((c) => ({ ...c, periodo_id: periodo.id })), { onConflict: "periodo_id,unidad_id" });
  if (e2) return { error: "No se pudo guardar. Intente de nuevo: " + e2.message };

  // Quita las unidades que quedaron sin deuda.
  const conDeuda = new Set(filas.map((c) => c.unidad_id));
  const sinDeuda = unidades.filter((u) => !conDeuda.has(u.id)).map((u) => u.id);
  for (let i = 0; i < sinDeuda.length; i += 100) {
    const { error } = await supabase.from("cobros").delete().eq("periodo_id", periodo.id).in("unidad_id", sinDeuda.slice(i, i + 100));
    if (error) return { error: "Se guardó solo una parte. Vuelva a guardar: " + error.message };
  }
  return listo(`Deuda anterior guardada en ${filas.length} ${filas.length === 1 ? "unidad" : "unidades"}`);
}
