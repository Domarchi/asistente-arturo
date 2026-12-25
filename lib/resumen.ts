/** Correo diario con lo pendiente. Le llega solo a Arturo: nunca escribe a los residentes. */
import type { SupabaseClient } from "@supabase/supabase-js";
import { configCorreo, enviarCorreo } from "@/lib/correo";
import { fechaChile } from "@/lib/cuentas";
import { DIAS_ENTRE_CARTAS, prepararCobranza, type ItemEnvio } from "@/lib/envios";
import { fechaHoraLarga, sumarDias } from "@/lib/fechas";
import { diasEntre } from "@/lib/finanzas";
import { clp, fecha, hoyChile } from "@/lib/formato";
import { cargarHoy, type PendientesEdificio } from "@/lib/hoy";

const DIAS_AVISO = 7; // mantenciones y asambleas próximas
const DIAS_RECLAMO = 5; // reclamos que llevan más de estos días
const MAXIMO = 10; // filas por tema

const cuenta = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;
const lista = (titulo: string, filas: string[]) =>
  filas.length ? [`${titulo}:`, ...filas.slice(0, MAXIMO).map((f) => `• ${f}`), filas.length > MAXIMO && `• y ${filas.length - MAXIMO} más`].filter(Boolean).join("\n") : null;

/** Unidades morosas a las que no se les ha escrito en los últimos 15 días, por ningún medio. */
export function tocaCobrar(items: Pick<ItemEnvio, "unidad" | "ultimoCorreo" | "ultimoWhatsApp">[], hoy: string): string[] {
  const reciente = (dia: string | null) => !!dia && diasEntre(dia, hoy) < DIAS_ENTRE_CARTAS;
  const avisadas = new Set(items.filter((i) => reciente(i.ultimoCorreo) || reciente(i.ultimoWhatsApp)).map((i) => i.unidad));
  return [...new Set(items.map((i) => i.unidad))].filter((u) => !avisadas.has(u));
}

export type DatosResumen = PendientesEdificio & { cobrar: string[] };

/**
 * Arma el correo, o null si no hay nada que avisar.
 * `desde` es el día del resumen anterior: los morosos nuevos son los que se atrasaron después.
 */
export function textoResumen(edificios: DatosResumen[], d: { nombre: string; hoy: string; desde: string; url: string }): { asunto: string; texto: string } | null {
  const limite = sumarDias(d.hoy, DIAS_AVISO);
  const secciones = edificios.flatMap((e) => {
    const nuevos = e.morosos.filter((m) => sumarDias(d.hoy, -m.diasAtraso) >= d.desde);
    const temas = [
      e.vencenHoy.unidades > 0 && `Hoy vence el plazo de pago: ${cuenta(e.vencenHoy.unidades, "unidad debe", "unidades deben")} ${clp(e.vencenHoy.monto)} en total.`,
      lista("Morosos nuevos", nuevos.map((m) => `${m.numero}${m.residentes[0] ? ` (${m.residentes[0]})` : ""}: ${clp(m.vencida)}`)),
      e.cobrar.length > 0 &&
        `Toca enviar carta de cobranza a ${cuenta(e.cobrar.length, "unidad", "unidades")}: ${e.cobrar.slice(0, MAXIMO).join(", ")}${e.cobrar.length > MAXIMO ? "…" : ""}.\nRevisar y enviar: ${d.url}/edificios/${e.id}/pagos/cobranza`,
      lista(
        "Mantenciones",
        e.mantenciones.filter((m) => m.proxima_fecha <= limite).map((m) => `${m.equipo}: ${m.proxima_fecha < d.hoy ? "venció el" : "toca el"} ${fecha(m.proxima_fecha)}`),
      ),
      lista(
        `Reclamos sin resolver hace más de ${DIAS_RECLAMO} días`,
        e.reclamos
          .map((r) => ({ ...r, dias: diasEntre(fechaChile(r.creado_en), d.hoy) }))
          .filter((r) => r.dias > DIAS_RECLAMO)
          .map((r) => `${r.titulo} (${r.unidades?.numero ?? "espacio común"}, hace ${r.dias} días)`),
      ),
      lista("Asambleas próximas", e.asambleas.filter((a) => fechaChile(a.fecha) <= limite).map((a) => `Asamblea ${a.tipo}: ${fechaHoraLarga(a.fecha)}`)),
      lista("Falta el acta", e.sinActa.map((a) => `Asamblea ${a.tipo} del ${fecha(a.fecha)}`)),
    ].filter(Boolean);
    return temas.length ? [`— ${e.nombre} —`, ...temas] : [];
  });
  if (!secciones.length) return null;
  return {
    asunto: `Pendientes del ${fecha(d.hoy)}`,
    texto: [`Hola ${d.nombre}:`, "Esto es lo que tiene pendiente hoy.", ...secciones, `Ver todo: ${d.url}`, "Este correo le llega solo a usted. A los residentes no se les ha enviado nada."].join("\n\n"),
  };
}

export type RespuestaResumen = { estado: "enviado" | "sin_novedades" | "ya_enviado"; destinatario?: string } | { estado: "error"; error: string };

/** Envía el resumen a Arturo. El automático sale una sola vez por día; el pedido a mano se anota como prueba y no lo reemplaza. */
export async function enviarResumen(supabase: SupabaseClient, { url, manual }: { url: string; manual: boolean }): Promise<RespuestaResumen> {
  const hoy = hoyChile();
  const [config, ajustes, anterior] = await Promise.all([
    configCorreo(supabase),
    supabase.from("ajustes").select("nombre_administrador").single(),
    supabase.from("envios").select("creado_en").eq("tipo", "resumen").eq("estado", "enviado").order("creado_en", { ascending: false }).limit(1).maybeSingle(),
  ]);
  if (ajustes.error) throw new Error(ajustes.error.message);
  if (anterior.error) throw new Error(anterior.error.message);
  const ultimo = anterior.data ? fechaChile(anterior.data.creado_en) : null;
  if (!manual && ultimo === hoy) return { estado: "ya_enviado" };
  if (!config.emailAdmin) return { estado: "error", error: "Falta el correo del administrador en Ajustes." };

  const edificios = await cargarHoy(supabase);
  const datos = await Promise.all(
    edificios.map(async (e) => ({ ...e, cobrar: e.recordar_morosos && e.morosos.length ? tocaCobrar((await prepararCobranza(supabase, e.id)).items, hoy) : [] })),
  );
  const ayer = sumarDias(hoy, -1);
  const correo = textoResumen(datos, { nombre: ajustes.data.nombre_administrador, hoy, desde: ultimo && ultimo < ayer ? ultimo : ayer, url });
  if (!correo) return { estado: "sin_novedades" };

  const r = await enviarCorreo(
    { ...config, modoPrueba: false }, // el destinatario ya es Arturo: no hace falta desviarlo ni marcarlo como prueba
    { para: config.emailAdmin, ...correo, clave: manual ? `resumen-${crypto.randomUUID()}` : `resumen-${hoy}` },
  );
  const { error } = await supabase.from("envios").insert({
    canal: "correo",
    tipo: manual ? "prueba" : "resumen",
    destinatario: r.destinatario,
    asunto: r.asunto,
    estado: r.error ? "error" : "enviado",
    proveedor_id_mensaje: r.id ?? null,
    error: r.error ?? null,
  });
  if (error) console.error("El resumen no quedó anotado en el historial:", error.message);
  return r.error ? { estado: "error", error: r.error } : { estado: "enviado", destinatario: r.destinatario };
}

/** Dirección pública de la página, para los enlaces del correo. */
export const urlPagina = (origen: string) => (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : origen);

/** Qué falta para que el resumen salga solo cada mañana. */
export function faltaParaAutomatico(): string[] {
  return [
    !process.env.VERCEL && "publicar la página en internet",
    !claveSecretaLista() && "la clave secreta de Supabase (SUPABASE_SECRET_KEY)",
    !process.env.CRON_SECRET?.trim() && "el secreto del envío diario (CRON_SECRET)",
  ].filter((x) => x !== false);
}
export const claveSecretaLista = () => !!process.env.SUPABASE_SECRET_KEY && !process.env.SUPABASE_SECRET_KEY.includes("...");
