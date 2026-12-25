/** Lo que está pendiente en cada edificio. Lo usan el panel "Hoy" y las herramientas de la IA. */
import type { SupabaseClient } from "@supabase/supabase-js";
import { cargarCuentas } from "@/lib/cuentas";
import { sumarDias } from "@/lib/fechas";
import { estadoCuenta } from "@/lib/finanzas";
import { hoyChile } from "@/lib/formato";
import { DIAS_AVISO } from "@/lib/mantenciones";
import { todas } from "@/lib/supabase/todas";
import { PRIORIDADES, type Asamblea, type Mantencion, type Reclamo } from "@/lib/tipos";

type Cuentas = Pick<Awaited<ReturnType<typeof cargarCuentas>>, "unidades" | "cobros" | "pagos">;
export type Moroso = { unidad_id: string; numero: string; residentes: string[]; vencida: number; diasAtraso: number };

/** Unidades con deuda vencida, de mayor a menor. */
export function morososDe({ unidades, cobros, pagos }: Cuentas, hoy: string): Moroso[] {
  return unidades
    .map((u) => {
      const { vencida, diasAtraso } = estadoCuenta(cobros.get(u.id) ?? [], pagos.get(u.id) ?? [], hoy);
      return { unidad_id: u.id, numero: u.numero, residentes: u.personas.map((p) => p.nombre), vencida, diasAtraso };
    })
    .filter((m) => m.vencida > 0)
    .sort((a, b) => b.vencida - a.vencida);
}

/** Unidades que deben cobros con vencimiento en ese día, y cuánto suman. */
export function vencenEl({ unidades, cobros, pagos }: Cuentas, dia: string) {
  const montos = unidades.map((u) => {
    const propios = cobros.get(u.id) ?? [];
    const { pendiente } = estadoCuenta(propios, pagos.get(u.id) ?? [], dia);
    return propios.filter((c) => c.vencimiento === dia).reduce((s, c) => s + (pendiente.get(c.id) ?? 0), 0);
  });
  return { unidades: montos.filter((m) => m > 0).length, monto: montos.reduce((s, m) => s + m, 0) };
}

/** Primero lo más urgente y, dentro de eso, lo más antiguo. */
export const porUrgencia = (a: Pick<Reclamo, "prioridad" | "creado_en">, b: Pick<Reclamo, "prioridad" | "creado_en">) =>
  PRIORIDADES.indexOf(b.prioridad) - PRIORIDADES.indexOf(a.prioridad) || a.creado_en.localeCompare(b.creado_en);

type ReclamoHoy = Pick<Reclamo, "id" | "edificio_id" | "titulo" | "prioridad" | "estado" | "creado_en"> & { unidades: { numero: string } | null };
type MantencionHoy = Pick<Mantencion, "id" | "edificio_id" | "equipo" | "proxima_fecha" | "obligatoria">;
type AsambleaHoy = Pick<Asamblea, "id" | "edificio_id" | "tipo" | "fecha" | "lugar">;

export type PendientesEdificio = {
  id: string;
  nombre: string;
  /** El edificio pidió recordar la cobranza cada 15 días. */
  recordar_morosos: boolean;
  unidades: number;
  morosos: Moroso[];
  vencida: number;
  /** Lo que falta pagar de los cobros con vencimiento hoy. */
  vencenHoy: { unidades: number; monto: number };
  reclamos: ReclamoHoy[];
  mantenciones: MantencionHoy[];
  /** Programadas que todavía no ocurren. */
  asambleas: AsambleaHoy[];
  /** Ya pasaron y no tienen acta. */
  sinActa: AsambleaHoy[];
};

export async function cargarHoy(supabase: SupabaseClient): Promise<PendientesEdificio[]> {
  const hoy = hoyChile();
  const [edificios, reclamos, mantenciones, asambleas] = await Promise.all([
    todas<{ id: string; nombre: string; recordar_morosos: boolean }>((d, h) => supabase.from("edificios").select("id, nombre, recordar_morosos").order("nombre").order("id").range(d, h)),
    todas<ReclamoHoy>((d, h) =>
      supabase.from("reclamos").select("id, edificio_id, titulo, prioridad, estado, creado_en, unidades(numero)").neq("estado", "resuelto").order("id").range(d, h),
    ),
    todas<MantencionHoy>((d, h) =>
      supabase
        .from("mantenciones")
        .select("id, edificio_id, equipo, proxima_fecha, obligatoria")
        .lte("proxima_fecha", sumarDias(hoy, DIAS_AVISO))
        .order("proxima_fecha")
        .order("id")
        .range(d, h),
    ),
    todas<AsambleaHoy>((d, h) =>
      supabase.from("asambleas").select("id, edificio_id, tipo, fecha, lugar").eq("estado", "programada").order("fecha").order("id").range(d, h),
    ),
  ]);
  const ahora = Date.now();
  return Promise.all(
    edificios.map(async (e) => {
      const cuentas = await cargarCuentas(supabase, e.id);
      const morosos = morososDe(cuentas, hoy);
      const propias = asambleas.filter((a) => a.edificio_id === e.id);
      return {
        ...e,
        unidades: cuentas.unidades.length,
        morosos,
        vencida: morosos.reduce((s, m) => s + m.vencida, 0),
        vencenHoy: vencenEl(cuentas, hoy),
        reclamos: reclamos.filter((r) => r.edificio_id === e.id).sort(porUrgencia),
        mantenciones: mantenciones.filter((m) => m.edificio_id === e.id),
        asambleas: propias.filter((a) => Date.parse(a.fecha) > ahora),
        sinActa: propias.filter((a) => Date.parse(a.fecha) <= ahora),
      };
    }),
  );
}
