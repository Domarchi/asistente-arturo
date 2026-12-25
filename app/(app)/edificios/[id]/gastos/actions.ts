"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { calcularEmision, totalEmision } from "@/lib/cuentas";
import { borrarDocumentos, registrarDocumento } from "@/lib/documentos";
import { vencimientoSugerido } from "@/lib/finanzas";
import { clp, leerPesos, nombreMes } from "@/lib/formato";
import type { Resultado } from "@/lib/resultado";
import { requerirUsuario } from "@/lib/supabase/server";
import { CATEGORIAS_GASTO, MES_DEUDA_INICIAL, type Periodo } from "@/lib/tipos";

type Cliente = Awaited<ReturnType<typeof requerirUsuario>>["supabase"];

const refrescar = (edificioId: string) => revalidatePath(`/edificios/${edificioId}`, "layout");

async function buscarPeriodo(supabase: Cliente, id: string): Promise<Periodo | null> {
  const { data } = await supabase.from("periodos").select("*").eq("id", id).neq("mes", MES_DEUDA_INICIAL).maybeSingle();
  return data as Periodo | null;
}

const YA_EMITIDO: Resultado = { error: "Este mes ya fue emitido. Para cambiarlo, primero deshaga la emisión." };

export async function crearPeriodo(edificioId: string, f: FormData): Promise<Resultado> {
  const { supabase } = await requerirUsuario();
  const mes = `${f.get("anio")}-${String(f.get("mes")).padStart(2, "0")}-01`;
  if (!/^20\d\d-(0[1-9]|1[0-2])-01$/.test(mes) || mes === MES_DEUDA_INICIAL) return { error: "Elija el mes y el año" };
  const { data: edificio } = await supabase.from("edificios").select("dia_vencimiento").eq("id", edificioId).single();
  if (!edificio) return { error: "No se encontró el edificio" };
  const { data, error } = await supabase
    .from("periodos")
    .insert({ edificio_id: edificioId, mes, vencimiento: vencimientoSugerido(mes, edificio.dia_vencimiento) })
    .select("id")
    .single();
  if (error) return { error: error.code === "23505" ? `Ya existe ${nombreMes(mes)} en este edificio` : "No se pudo crear: " + error.message };
  refrescar(edificioId);
  redirect(`/edificios/${edificioId}/gastos/${data.id}`);
}

export async function guardarVencimiento(periodoId: string, f: FormData): Promise<Resultado> {
  const { supabase } = await requerirUsuario();
  const vencimiento = z.iso.date("Elija una fecha válida").safeParse(f.get("vencimiento"));
  if (!vencimiento.success) return { error: "Elija una fecha válida" };
  const { data, error } = await supabase
    .from("periodos")
    .update({ vencimiento: vencimiento.data })
    .eq("id", periodoId)
    .eq("estado", "borrador")
    .select("edificio_id");
  if (error) return { error: "No se pudo guardar: " + error.message };
  if (!data.length) return YA_EMITIDO;
  refrescar(data[0].edificio_id);
  return { ok: true, mensaje: "Fecha guardada" };
}

export async function eliminarPeriodo(periodoId: string): Promise<Resultado> {
  const { supabase } = await requerirUsuario();
  const periodo = await buscarPeriodo(supabase, periodoId);
  if (!periodo) return { error: "No se encontró el mes" };
  if (periodo.estado !== "borrador") return YA_EMITIDO;
  const { data: gastos } = await supabase.from("gastos").select("documento_id").eq("periodo_id", periodoId);
  const { error } = await supabase.from("periodos").delete().eq("id", periodoId).eq("estado", "borrador");
  if (error) return { error: "No se pudo eliminar: " + error.message };
  await borrarDocumentos(supabase, (gastos ?? []).map((g) => g.documento_id));
  refrescar(periodo.edificio_id);
  redirect(`/edificios/${periodo.edificio_id}/gastos`);
}

// ───────────── Gastos del mes ─────────────
const esquemaGasto = z.object({
  categoria: z.enum(CATEGORIAS_GASTO, "Elija una categoría"),
  descripcion: z.string().trim().min(1, "Falta la descripción del gasto").max(300, "La descripción es demasiado larga"),
  monto: z.number().int().positive("El monto debe ser mayor que 0").max(10_000_000_000, "El monto es demasiado alto"),
  proveedor_id: z.uuid("Elija un proveedor de la lista").nullable(),
});

const leerGasto = (f: FormData) =>
  esquemaGasto.safeParse({
    categoria: f.get("categoria"),
    descripcion: String(f.get("descripcion") ?? ""),
    monto: leerPesos(String(f.get("monto") ?? "")),
    proveedor_id: String(f.get("proveedor_id") ?? "") || null,
  });

export async function guardarGasto(periodoId: string, gastoId: string | null, f: FormData): Promise<Resultado> {
  const { supabase } = await requerirUsuario();
  const datos = leerGasto(f);
  if (!datos.success) return { error: datos.error.issues[0].message };
  const periodo = await buscarPeriodo(supabase, periodoId);
  if (!periodo) return { error: "No se encontró el mes" };
  if (periodo.estado !== "borrador") return YA_EMITIDO;

  let anterior: string | null = null;
  if (gastoId) {
    const { data } = await supabase.from("gastos").select("documento_id").eq("id", gastoId).maybeSingle();
    anterior = data?.documento_id ?? null;
  }
  let documento: string | null = null;
  try {
    documento = await registrarDocumento(supabase, periodo.edificio_id, "boleta", f);
  } catch (e) {
    return { error: "No se pudo guardar la boleta: " + (e as Error).message };
  }
  const fila = { ...datos.data, ...(documento ? { documento_id: documento } : {}) };
  const { error } = gastoId
    ? await supabase.from("gastos").update(fila).eq("id", gastoId).eq("periodo_id", periodoId)
    : await supabase.from("gastos").insert({ ...fila, periodo_id: periodoId });
  if (error) {
    await borrarDocumentos(supabase, [documento]);
    return { error: "No se pudo guardar: " + error.message };
  }
  if (documento) await borrarDocumentos(supabase, [anterior]); // la boleta nueva reemplaza a la anterior
  refrescar(periodo.edificio_id);
  return { ok: true };
}

/** Guarda un gasto indicando el mes en vez del período. Si el mes todavía no existe, lo crea. Lo usa la tarjeta del asistente. */
export async function guardarGastoDelMes(edificioId: string, f: FormData): Promise<Resultado> {
  const { supabase } = await requerirUsuario();
  const mes = `${f.get("mes")}-01`;
  if (!/^20\d\d-(0[1-9]|1[0-2])-01$/.test(mes) || mes === MES_DEUDA_INICIAL) return { error: "Elija el mes en que se cobra" };
  const datos = leerGasto(f); // antes de crear el mes, para no dejar uno vacío
  if (!datos.success) return { error: datos.error.issues[0].message };
  const buscar = () => supabase.from("periodos").select("id").eq("edificio_id", edificioId).eq("mes", mes).maybeSingle();
  const { data: edificio } = await supabase.from("edificios").select("dia_vencimiento").eq("id", edificioId).maybeSingle();
  if (!edificio) return { error: "No se encontró el edificio" };

  let { data: periodo, error } = await buscar();
  if (!periodo && !error) {
    const nuevo = await supabase.from("periodos").insert({ edificio_id: edificioId, mes, vencimiento: vencimientoSugerido(mes, edificio.dia_vencimiento) }).select("id").single();
    // 23505: otra pestaña lo creó recién.
    ({ data: periodo, error } = nuevo.error?.code === "23505" ? await buscar() : nuevo);
  }
  if (!periodo) return { error: "No se pudo guardar: " + (error?.message ?? "no se encontró el mes") };

  const r = await guardarGasto(periodo.id, null, f);
  return r.error ? r : { ok: true, mensaje: `Gasto de ${clp(datos.data.monto)} guardado en ${nombreMes(mes)}` };
}

export async function eliminarGasto(periodoId: string, gastoId: string): Promise<Resultado> {
  const { supabase } = await requerirUsuario();
  const periodo = await buscarPeriodo(supabase, periodoId);
  if (!periodo) return { error: "No se encontró el mes" };
  if (periodo.estado !== "borrador") return YA_EMITIDO;
  const { data, error } = await supabase.from("gastos").delete().eq("id", gastoId).eq("periodo_id", periodoId).select("documento_id");
  if (error) return { error: "No se pudo eliminar: " + error.message };
  await borrarDocumentos(supabase, data.map((g) => g.documento_id));
  refrescar(periodo.edificio_id);
  return { ok: true };
}

// ───────────── Emisión ─────────────

/** `totalVisto` es el total que Arturo confirmó en pantalla: si los datos cambiaron, no se emite. */
export async function emitirPeriodo(periodoId: string, conInteres: boolean, totalVisto: number): Promise<Resultado> {
  const { supabase } = await requerirUsuario();
  const periodo = await buscarPeriodo(supabase, periodoId);
  if (!periodo) return { error: "No se encontró el mes" };
  if (periodo.estado !== "borrador") return YA_EMITIDO;
  if (!periodo.vencimiento) return { error: "Falta la fecha de vencimiento" };

  let emision: Awaited<ReturnType<typeof calcularEmision>>;
  try {
    emision = await calcularEmision(supabase, periodo);
  } catch (e) {
    return { error: "No se pudo calcular: " + (e as Error).message };
  }
  if (emision.mesPosterior) return { error: `Ya emitió ${nombreMes(emision.mesPosterior)}, que es posterior a este mes.` };
  if (emision.totalGastos <= 0) return { error: "Agregue al menos un gasto antes de emitir." };
  const filas = emision.calcular(conInteres);
  if (!filas.length) return { error: "Ninguna unidad tiene alícuota. Cárguelas antes de emitir." };
  if (totalEmision(filas) !== totalVisto) {
    refrescar(periodo.edificio_id);
    return { error: "Los datos cambiaron mientras revisaba. Vuelva a mirar los montos y emita de nuevo." };
  }

  // Limpia los cobros de una emisión que hubiera quedado a medias; luego se guardan todos juntos o ninguno.
  const limpieza = await supabase.from("cobros").delete().eq("periodo_id", periodoId);
  if (limpieza.error) return { error: "No se pudo emitir: " + limpieza.error.message };
  const { error } = await supabase
    .from("cobros")
    .insert(filas.map(({ numero: _, ...c }) => ({ ...c, periodo_id: periodoId, vencimiento: periodo.vencimiento })));
  if (error) return { error: "No se pudo emitir: " + error.message };
  const { error: e2 } = await supabase
    .from("periodos")
    .update({ estado: "emitido", emitido_en: new Date().toISOString() })
    .eq("id", periodoId);
  if (e2) {
    await supabase.from("cobros").delete().eq("periodo_id", periodoId);
    return { error: "No se pudo emitir. Intente de nuevo: " + e2.message };
  }
  refrescar(periodo.edificio_id);
  return { ok: true, mensaje: `Se emitieron ${filas.length} cobros` };
}

/** Vuelve el último mes emitido a borrador y borra sus cobros. Los pagos no se tocan. */
export async function deshacerEmision(periodoId: string): Promise<Resultado> {
  const { supabase } = await requerirUsuario();
  const periodo = await buscarPeriodo(supabase, periodoId);
  if (!periodo || periodo.estado === "borrador") return { error: "Este mes no está emitido" };
  const { data: posteriores, error: e0 } = await supabase
    .from("periodos")
    .select("mes")
    .eq("edificio_id", periodo.edificio_id)
    .neq("estado", "borrador")
    .gt("mes", periodo.mes)
    .limit(1);
  if (e0) return { error: "No se pudo revisar: " + e0.message };
  if (posteriores.length) return { error: "Solo se puede deshacer el último mes emitido, porque los siguientes dependen de él." };
  const { error } = await supabase.from("periodos").update({ estado: "borrador", emitido_en: null }).eq("id", periodoId);
  if (error) return { error: "No se pudo deshacer: " + error.message };
  const { error: e2 } = await supabase.from("cobros").delete().eq("periodo_id", periodoId);
  if (e2) {
    await supabase.from("periodos").update({ estado: periodo.estado, emitido_en: periodo.emitido_en }).eq("id", periodoId);
    return { error: "No se pudo deshacer: " + e2.message };
  }
  refrescar(periodo.edificio_id);
  return { ok: true };
}
