/** Junta los datos de la base y arma los PDF. Lo usan la descarga (/api/pdf) y los adjuntos de los correos. */
import type { SupabaseClient } from "@supabase/supabase-js";
import { porNumero } from "@/lib/cuentas";
import { estadoCuenta } from "@/lib/finanzas";
import { fecha, hoyChile, nombreMes } from "@/lib/formato";
import { pdfActa, pdfConvocatoria } from "@/lib/pdf/asamblea";
import { pdfAvisosCobro } from "@/lib/pdf/aviso-cobro";
import { pdfCartaCobranza } from "@/lib/pdf/carta-cobranza";
import { todas } from "@/lib/supabase/todas";
import { MES_DEUDA_INICIAL, type Asamblea, type CategoriaGasto, type Cobro, type Edificio, type Pago, type Periodo } from "@/lib/tipos";

export type ArchivoPdf = { nombre: string; contenido: Buffer };
type PersonaAviso = { nombre: string; recibe_cobro: boolean };

const destinatarios = (ps: PersonaAviso[]) => ps.filter((p) => p.recibe_cobro).map((p) => p.nombre);
const nombreArchivo = (s: string) => s.replace(/[\\/:*?"<>|\r\n]+/g, "-") + ".pdf";

async function leerFirma(supabase: SupabaseClient): Promise<string> {
  const { data } = await supabase.from("ajustes").select("firma").maybeSingle();
  return data?.firma ?? "";
}

/** Aviso de un cobro, o de todos los de un mes (una hoja por unidad). */
export async function crearAvisoCobro(supabase: SupabaseClient, por: "cobro" | "periodo", id: string): Promise<ArchivoPdf | null> {
  const cobros = await todas<Cobro & { unidades: { numero: string; personas: PersonaAviso[] } }>((d, h) =>
    supabase
      .from("cobros")
      .select("*, unidades(numero, personas(nombre, recibe_cobro))")
      .eq(por === "cobro" ? "id" : "periodo_id", id)
      .order("id")
      .range(d, h),
  );
  if (!cobros.length) return null;
  const { data } = await supabase.from("periodos").select("*, edificios(*)").eq("id", cobros[0].periodo_id).single();
  const periodo = data as (Periodo & { edificios: Edificio }) | null;
  if (!periodo || periodo.mes === MES_DEUDA_INICIAL) return null;
  const [gastos, firma] = await Promise.all([
    todas<{ categoria: CategoriaGasto; monto: number }>((d, h) =>
      supabase.from("gastos").select("categoria, monto").eq("periodo_id", periodo.id).order("categoria").order("id").range(d, h),
    ),
    leerFirma(supabase),
  ]);
  return {
    nombre: nombreArchivo(`Gastos comunes ${nombreMes(periodo.mes)}${por === "cobro" ? ` - ${cobros[0].unidades.numero}` : ""}`),
    contenido: await pdfAvisosCobro({
      edificio: periodo.edificios,
      mes: periodo.mes,
      emitido_en: periodo.emitido_en,
      gastos,
      firma,
      cobros: cobros
        .sort((a, b) => porNumero(a.unidades, b.unidades))
        .map((c) => ({ ...c, unidad: c.unidades.numero, destinatarios: destinatarios(c.unidades.personas) })),
    }),
  };
}

/** Carta de cobranza de una unidad con la deuda vencida a hoy. Null si no debe nada vencido. */
export async function crearCartaCobranza(supabase: SupabaseClient, unidadId: string): Promise<ArchivoPdf | null> {
  const { data } = await supabase.from("unidades").select("numero, personas(nombre, recibe_cobro), edificios(*)").eq("id", unidadId).maybeSingle();
  if (!data) return null;
  const unidad = data as unknown as { numero: string; personas: PersonaAviso[]; edificios: Edificio };
  const [cobros, pagos, firma] = await Promise.all([
    todas<Cobro & { periodos: { mes: string } }>((d, h) =>
      supabase.from("cobros").select("*, periodos(mes)").eq("unidad_id", unidadId).order("id").range(d, h),
    ),
    todas<Pago>((d, h) => supabase.from("pagos").select("*").eq("unidad_id", unidadId).order("id").range(d, h)),
    leerFirma(supabase),
  ]);
  const hoy = hoyChile();
  const cuenta = estadoCuenta(cobros, pagos, hoy);
  if (cuenta.vencida <= 0) return null;
  return {
    nombre: nombreArchivo(`Carta de cobranza - ${unidad.numero}`),
    contenido: await pdfCartaCobranza({
      edificio: unidad.edificios,
      unidad: unidad.numero,
      destinatarios: destinatarios(unidad.personas),
      hoy,
      firma,
      vencida: cuenta.vencida,
      diasAtraso: cuenta.diasAtraso,
      detalle: cobros
        .filter((c) => c.vencimiento < hoy && (cuenta.pendiente.get(c.id) ?? 0) > 0)
        .sort((a, b) => a.vencimiento.localeCompare(b.vencimiento))
        .map((c) => ({
          texto: c.periodos.mes === MES_DEUDA_INICIAL ? `Deuda anterior al ${fecha(c.vencimiento)}` : `Gasto común de ${nombreMes(c.periodos.mes)}`,
          vencimiento: c.vencimiento,
          monto: cuenta.pendiente.get(c.id)!,
        })),
    }),
  };
}

/** Citación o acta de una asamblea. */
export async function crearPdfAsamblea(supabase: SupabaseClient, cual: "convocatoria" | "acta", id: string): Promise<ArchivoPdf | null> {
  const [{ data }, firma] = await Promise.all([supabase.from("asambleas").select("*, edificios(*)").eq("id", id).maybeSingle(), leerFirma(supabase)]);
  if (!data) return null;
  const a = data as Asamblea & { edificios: Edificio };
  if (cual === "acta" && a.estado !== "realizada") return null;
  const datos = { edificio: a.edificios, asamblea: a, firma };
  return {
    nombre: nombreArchivo(`${cual === "acta" ? "Acta" : "Citación"} asamblea ${a.tipo} ${fecha(a.fecha)}`),
    contenido: await (cual === "acta" ? pdfActa(datos) : pdfConvocatoria(datos)),
  };
}
