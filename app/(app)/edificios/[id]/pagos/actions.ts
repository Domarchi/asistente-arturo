"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { borrarDocumentos, registrarDocumento } from "@/lib/documentos";
import { clp, hoyChile, leerPesos } from "@/lib/formato";
import type { Resultado } from "@/lib/resultado";
import { requerirUsuario } from "@/lib/supabase/server";
import { MEDIOS_PAGO } from "@/lib/tipos";

const esquemaPago = z.object({
  unidad_id: z.uuid("Elija la unidad que pagó"),
  fecha: z.iso.date("Elija la fecha del pago"),
  monto: z.number().int().positive("El monto debe ser mayor que 0").max(10_000_000_000, "El monto es demasiado alto"),
  medio: z.enum(MEDIOS_PAGO, "Elija el medio de pago"),
  nota: z.string().max(500, "La nota es demasiado larga").nullable(),
});

export async function registrarPago(edificioId: string, f: FormData): Promise<Resultado> {
  const { supabase } = await requerirUsuario();
  const datos = esquemaPago.safeParse({
    unidad_id: f.get("unidad_id"),
    fecha: f.get("fecha"),
    monto: leerPesos(String(f.get("monto") ?? "")),
    medio: f.get("medio"),
    nota: String(f.get("nota") ?? "").trim() || null,
  });
  if (!datos.success) return { error: datos.error.issues[0].message };
  if (datos.data.fecha > hoyChile()) return { error: "La fecha del pago no puede ser futura" };
  const { data: unidad } = await supabase
    .from("unidades")
    .select("numero")
    .eq("id", datos.data.unidad_id)
    .eq("edificio_id", edificioId)
    .maybeSingle();
  if (!unidad) return { error: "La unidad no pertenece a este edificio" };

  let comprobante: string | null = null;
  try {
    comprobante = await registrarDocumento(supabase, edificioId, "comprobante", f);
  } catch (e) {
    return { error: "No se pudo guardar el comprobante: " + (e as Error).message };
  }
  const { error } = await supabase.from("pagos").insert({ ...datos.data, comprobante_id: comprobante });
  if (error) {
    await borrarDocumentos(supabase, [comprobante]);
    return { error: "No se pudo guardar: " + error.message };
  }
  revalidatePath(`/edificios/${edificioId}`, "layout");
  return { ok: true, mensaje: `Pago de ${clp(datos.data.monto)} registrado en la unidad ${unidad.numero}` };
}

export async function eliminarPago(edificioId: string, pagoId: string): Promise<Resultado> {
  const { supabase } = await requerirUsuario();
  const { data, error } = await supabase.from("pagos").delete().eq("id", pagoId).select("comprobante_id");
  if (error) return { error: "No se pudo eliminar: " + error.message };
  await borrarDocumentos(supabase, data.map((p) => p.comprobante_id));
  revalidatePath(`/edificios/${edificioId}`, "layout");
  return { ok: true };
}
