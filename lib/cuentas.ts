import type { SupabaseClient } from "@supabase/supabase-js";
import { calcularCobros, estadoCuenta, interesPorAtraso, sumaAlicuotas, type LineaCobro } from "@/lib/finanzas";
import { hoyChile } from "@/lib/formato";
import { todas } from "@/lib/supabase/todas";
import type { Cobro, Gasto, Pago, Periodo, Persona, Unidad } from "@/lib/tipos";

export type UnidadCuenta = Pick<Unidad, "id" | "numero" | "tipo" | "alicuota"> & {
  personas: Pick<Persona, "id" | "nombre" | "rol" | "email" | "telefono" | "recibe_cobro">[];
};

const agrupar = <T extends { unidad_id: string }>(filas: T[]) => {
  const m = new Map<string, T[]>();
  for (const f of filas) m.set(f.unidad_id, [...(m.get(f.unidad_id) ?? []), f]);
  return m;
};

export const porNumero = (a: { numero: string }, b: { numero: string }) => a.numero.localeCompare(b.numero, "es", { numeric: true });

/** Unidades de un edificio con sus residentes, ordenadas por número. */
export const cargarUnidades = async (supabase: SupabaseClient, edificioId: string) =>
  (
    await todas<UnidadCuenta>((d, h) =>
      supabase
        .from("unidades")
        .select("id, numero, tipo, alicuota, personas(id, nombre, rol, email, telefono, recibe_cobro)")
        .eq("edificio_id", edificioId)
        .order("id")
        .range(d, h),
    )
  ).sort(porNumero);

/** Unidades, cobros y pagos de un edificio completo. */
export async function cargarCuentas(supabase: SupabaseClient, edificioId: string) {
  const [unidades, cobros, pagos] = await Promise.all([
    cargarUnidades(supabase, edificioId),
    todas<Cobro>((d, h) =>
      supabase.from("cobros").select("*, periodos!inner(edificio_id)").eq("periodos.edificio_id", edificioId).order("id").range(d, h),
    ),
    todas<Pago>((d, h) =>
      supabase.from("pagos").select("*, unidades!inner(edificio_id)").eq("unidades.edificio_id", edificioId).order("id").range(d, h),
    ),
  ]);
  return { unidades, cobros: agrupar(cobros), pagos: agrupar(pagos), listaPagos: pagos };
}

/** Fecha (en Chile) de un instante guardado en la base. */
export const fechaChile = (iso: string) => new Date(iso).toLocaleDateString("sv-SE", { timeZone: "America/Santiago" });

export type FilaEmision = LineaCobro & { numero: string };

/** Calcula el cobro de cada unidad para un período en borrador. Lo usan la vista previa y la emisión. */
export async function calcularEmision(supabase: SupabaseClient, periodo: Periodo) {
  const [cuentas, edificio, gastosPeriodo, emitidos] = await Promise.all([
    cargarCuentas(supabase, periodo.edificio_id),
    supabase.from("edificios").select("fondo_reserva_pct, interes_mora_pct").eq("id", periodo.edificio_id).single(),
    todas<Gasto>((d, h) => supabase.from("gastos").select("*").eq("periodo_id", periodo.id).order("id").range(d, h)),
    supabase
      .from("periodos")
      .select("mes, emitido_en")
      .eq("edificio_id", periodo.edificio_id)
      .neq("estado", "borrador")
      .order("mes", { ascending: false })
      .limit(1),
  ]);
  if (edificio.error) throw new Error(edificio.error.message);
  if (emitidos.error) throw new Error(emitidos.error.message);

  const ultimo = emitidos.data[0] as { mes: string; emitido_en: string | null } | undefined;
  const hoy = hoyChile();
  const totalGastos = gastosPeriodo.reduce((s, g) => s + g.monto, 0);
  const unidades = cuentas.unidades.map((u) => {
    // Si una emisión anterior quedó a medias, sus cobros no cuentan: se van a reemplazar.
    const cobros = (cuentas.cobros.get(u.id) ?? []).filter((c) => c.periodo_id !== periodo.id);
    const pagos = cuentas.pagos.get(u.id) ?? [];
    return {
      id: u.id,
      numero: u.numero,
      alicuota: Number(u.alicuota),
      saldo: estadoCuenta(cobros, pagos, hoy).saldo,
      interes: interesPorAtraso(cobros, pagos, {
        pctMensual: Number(edificio.data.interes_mora_pct),
        desde: ultimo?.emitido_en ? fechaChile(ultimo.emitido_en) : null,
        hasta: hoy,
      }),
    };
  });
  const numero = new Map(unidades.map((u) => [u.id, u.numero]));
  const calcular = (conInteres: boolean): FilaEmision[] =>
    calcularCobros(
      unidades.map((u) => (conInteres ? u : { ...u, interes: 0 })),
      totalGastos,
      Number(edificio.data.fondo_reserva_pct),
    ).map((l) => ({ ...l, numero: numero.get(l.unidad_id)! }));

  return {
    calcular,
    totalGastos,
    sumaAlicuotas: sumaAlicuotas(unidades),
    /** Mes ya emitido que es posterior a este: impide emitir hacia atrás. */
    mesPosterior: ultimo && ultimo.mes > periodo.mes ? ultimo.mes : null,
  };
}

export const totalEmision = (filas: { total_mes: number }[]) => filas.reduce((s, f) => s + f.total_mes, 0);
