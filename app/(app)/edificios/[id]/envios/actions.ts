"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { configCorreo, enviarCorreo } from "@/lib/correo";
import { prepararAviso, prepararCobranza, prepararCobros, prepararConvocatoria, prepararReclamo, type Aviso, type ListaEnvio, type TipoEnvio } from "@/lib/envios";
import { crearAvisoCobro, crearCartaCobranza, crearPdfAsamblea, type ArchivoPdf } from "@/lib/pdf/datos";
import { requerirUsuario } from "@/lib/supabase/server";

type Cliente = Awaited<ReturnType<typeof requerirUsuario>>["supabase"];

const TIPOS = ["cobro", "cobranza", "convocatoria", "reclamo", "aviso"] as const satisfies TipoEnvio[];
const PREPARAR: Record<TipoEnvio, (supabase: Cliente, origenId: string, aviso?: Aviso) => Promise<ListaEnvio | null>> = {
  cobro: prepararCobros,
  cobranza: prepararCobranza,
  convocatoria: prepararConvocatoria,
  reclamo: prepararReclamo,
  aviso: async (s, edificioId, aviso) => (aviso ? prepararAviso(s, edificioId, aviso) : null),
};
const PDF: Record<TipoEnvio, (supabase: Cliente, referencia: string) => Promise<ArchivoPdf | null>> = {
  cobro: (s, id) => crearAvisoCobro(s, "cobro", id),
  cobranza: crearCartaCobranza,
  convocatoria: (s, id) => crearPdfAsamblea(s, "convocatoria", id),
  reclamo: async () => null, // no lleva adjunto
  aviso: async () => null,
};

const esquemaAviso = z.object({
  id: z.uuid(),
  asunto: z.string().trim().min(1, "Escriba el asunto").max(150, "El asunto es demasiado largo"),
  texto: z.string().trim().min(1, "Escriba el mensaje").max(5000, "El mensaje es demasiado largo"),
  unidades: z.array(z.string().max(30)).max(300),
});

const esquemaLote = z.object({
  tipo: z.enum(TIPOS),
  /** El mes (cobro), el edificio (cobranza y aviso), la asamblea o el reclamo. */
  origenId: z.uuid(),
  /** Solo para tipo "aviso". */
  aviso: esquemaAviso.optional(),
  /** Identifica el clic de "Enviar": si la conexión se corta y se repite, Resend no duplica. */
  lote: z.uuid(),
  /** El modo que Arturo vio al confirmar. */
  modoPrueba: z.boolean(),
  /** Lo que Arturo vio de cada uno al confirmar. */
  elegidos: z.array(z.object({ clave: z.string().max(80), email: z.string(), texto: z.string().max(20_000) })).min(1).max(5),
});
export type LoteEnvio = z.infer<typeof esquemaLote>;
export type RespuestaEnvio = { resultados: { clave: string; error?: string }[]; detener?: string };

/** Envía hasta 5 correos ya confirmados en pantalla. El navegador llama varias veces para mostrar el avance. */
export async function enviarLote(entrada: LoteEnvio): Promise<RespuestaEnvio> {
  const { supabase } = await requerirUsuario();
  const validada = esquemaLote.safeParse(entrada);
  if (!validada.success) return { resultados: [], detener: "La selección no es válida. Vuelva a cargar la página." };
  const { tipo, origenId, aviso, lote, modoPrueba, elegidos } = validada.data;

  const [config, lista] = await Promise.all([configCorreo(supabase), PREPARAR[tipo](supabase, origenId, aviso)]);
  if (config.problema) return { resultados: [], detener: config.problema };
  if (config.modoPrueba !== modoPrueba) return { resultados: [], detener: "El modo prueba cambió mientras revisaba. Vuelva a cargar la página." };
  if (!lista) return { resultados: [], detener: "Esto cambió y ya no se puede enviar. Vuelva a cargar la página." };

  const porClave = new Map(lista.items.map((i) => [i.clave, i]));
  const pdfs = new Map<string, ArchivoPdf | null>();
  const resultados: RespuestaEnvio["resultados"] = [];
  let detener: string | undefined;

  for (const { clave, email, texto } of elegidos) {
    const item = porClave.get(clave);
    if (!item || item.email !== email || item.texto !== texto) {
      resultados.push({ clave, error: "Los datos cambiaron desde la vista previa. Vuelva a revisarlo." });
      continue;
    }
    if (!pdfs.has(item.referencia_id)) {
      pdfs.set(item.referencia_id, await PDF[tipo](supabase, item.referencia_id));
    }
    const adjunto = pdfs.get(item.referencia_id) ?? undefined;
    if (item.pdf && !adjunto) {
      resultados.push({ clave, error: "No se pudo crear el PDF." });
      continue;
    }
    const r = await enviarCorreo(config, { para: email, asunto: item.asunto, texto: item.texto, adjunto, clave: `${lote}-${clave}` });
    const { error: errorHistorial } = await supabase.from("envios").insert({
      canal: "correo",
      tipo: modoPrueba ? "prueba" : tipo, // una prueba no cuenta como aviso enviado al residente
      edificio_id: lista.edificioId,
      unidad_id: item.unidad_id,
      persona_id: item.persona_id,
      destinatario: r.destinatario,
      asunto: r.asunto,
      estado: r.error ? "error" : "enviado",
      proveedor_id_mensaje: r.id ?? null,
      error: r.error ?? null,
      referencia_id: item.referencia_id,
    });
    resultados.push({ clave, error: r.error });
    if (r.detener) detener = r.error;
    else if (errorHistorial) detener = "El último correo salió, pero no se pudo anotar en el historial. Se detuvo el envío para no perder el registro.";
    if (detener) break;
  }
  return { resultados, detener };
}

const esquemaWhatsApp = z.object({ tipo: z.enum(TIPOS), origenId: z.uuid(), aviso: esquemaAviso.optional(), clave: z.string().max(80) });

/** Anota que Arturo abrió WhatsApp con el mensaje listo. No confirma que lo haya enviado. */
export async function anotarWhatsApp(entrada: z.infer<typeof esquemaWhatsApp>): Promise<{ error?: string }> {
  const { supabase } = await requerirUsuario();
  const validada = esquemaWhatsApp.safeParse(entrada);
  if (!validada.success) return { error: "Datos inválidos" };
  const lista = await PREPARAR[validada.data.tipo](supabase, validada.data.origenId, validada.data.aviso);
  const item = lista?.items.find((i) => i.clave === validada.data.clave);
  if (!lista || !item?.telefono) return { error: "No se encontró a la persona" };
  const { error } = await supabase.from("envios").insert({
    canal: "whatsapp",
    tipo: validada.data.tipo,
    edificio_id: lista.edificioId,
    unidad_id: item.unidad_id,
    persona_id: item.persona_id,
    destinatario: item.telefono,
    asunto: item.asunto,
    estado: "abierto_whatsapp",
    referencia_id: item.referencia_id,
  });
  return error ? { error: "No se pudo anotar en el historial: " + error.message } : {};
}

/** Arma los mensajes de un aviso para revisarlos. No envía nada. */
export async function verAviso(edificioId: string, entrada: Aviso): Promise<{ aviso: Aviso; lista: ListaEnvio } | { error: string }> {
  const { supabase } = await requerirUsuario();
  const aviso = esquemaAviso.safeParse(entrada);
  if (!aviso.success || !z.uuid().safeParse(edificioId).success) return { error: aviso.error?.issues[0]?.message ?? "Datos inválidos" };
  const { desconocidas, ...lista } = await prepararAviso(supabase, edificioId, aviso.data);
  if (desconocidas.length) return { error: `No existen estas unidades en el edificio: ${desconocidas.join(", ")}` };
  return { aviso: aviso.data, lista };
}

export async function refrescarEnvios(edificioId: string) {
  await requerirUsuario();
  revalidatePath(`/edificios/${edificioId}`, "layout");
}
