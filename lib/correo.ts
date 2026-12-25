/** Envío de correos con Resend. Solo se usa en el servidor y siempre después de que Arturo confirma. */
import type { SupabaseClient } from "@supabase/supabase-js";
import { Resend } from "resend";
import { textoAHtml } from "./mensajes";

const REMITENTE_PRUEBA = "Administración <onboarding@resend.dev>";

/** Remitente con dominio propio, o null si todavía no está configurado. */
export function remitentePropio(): string | null {
  const r = process.env.CORREO_REMITENTE?.trim();
  return r && r.includes("@") && !/tudominio|resend\.dev/i.test(r) ? r : null;
}

export type ConfigCorreo = {
  /** Hay una clave de Resend. Sin ella la página funciona solo con WhatsApp y no muestra las opciones de correo. */
  activo: boolean;
  modoPrueba: boolean;
  /** Correo de Arturo: recibe las pruebas y las respuestas de los residentes. */
  emailAdmin: string | null;
  /** Qué falta para poder enviar, o null si está todo listo. */
  problema: string | null;
};

export async function configCorreo(supabase: SupabaseClient): Promise<ConfigCorreo> {
  const { data, error } = await supabase.from("ajustes").select("email_administrador, correo_modo_prueba").single();
  if (error) throw new Error(error.message);
  const modoPrueba = data.correo_modo_prueba !== false;
  const emailAdmin = data.email_administrador as string | null;
  let problema: string | null = null;
  const activo = !!process.env.RESEND_API_KEY?.trim();
  if (!activo) problema = "Falta la clave de Resend (RESEND_API_KEY) en la configuración de la página.";
  else if (modoPrueba && !emailAdmin) problema = "Escriba su correo en Ajustes: en modo prueba todos los correos le llegan a usted.";
  else if (!modoPrueba && !remitentePropio()) problema = "Falta el remitente con dominio propio (CORREO_REMITENTE). Active el modo prueba en Ajustes mientras tanto.";
  return { activo, modoPrueba, emailAdmin, problema };
}

export type ResultadoCorreo = {
  id?: string;
  /** Dirección que realmente recibió el correo (en modo prueba, la de Arturo). */
  destinatario: string;
  asunto: string;
  error?: string;
  /** El problema afecta a todos los correos: no tiene sentido seguir con los demás. */
  detener?: boolean;
};

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));

function traducirError(e: { name: string; message: string }): { error: string; detener: boolean } {
  if (e.name === "daily_quota_exceeded") return { error: "Se alcanzó el máximo de correos por día de Resend. Siga mañana con los que faltan.", detener: true };
  if (e.name === "monthly_quota_exceeded") return { error: "Se alcanzó el máximo de correos por mes de Resend.", detener: true };
  if (["missing_api_key", "invalid_api_key", "restricted_api_key"].includes(e.name)) return { error: "La clave de Resend no es válida.", detener: true };
  if (/testing emails/i.test(e.message))
    return { error: "Sin dominio propio, Resend solo deja escribir al correo con que se creó su cuenta. Ponga ese mismo correo en Ajustes.", detener: true };
  if (/domain is not verified/i.test(e.message) || e.name === "invalid_from_address")
    return { error: "El dominio del remitente no está verificado en Resend.", detener: true };
  if (e.name === "rate_limit_exceeded") return { error: "Resend está recibiendo demasiados envíos. Intente de nuevo en un minuto.", detener: true };
  return { error: "No se pudo enviar: " + e.message, detener: false };
}

export async function enviarCorreo(
  config: ConfigCorreo,
  correo: { para: string; asunto: string; texto: string; adjunto?: { nombre: string; contenido: Buffer }; clave: string },
): Promise<ResultadoCorreo> {
  const destinatario = config.modoPrueba ? (config.emailAdmin ?? "") : correo.para;
  const asunto = config.modoPrueba ? `[PRUEBA, iba para ${correo.para}] ${correo.asunto}` : correo.asunto;
  if (config.problema) return { destinatario, asunto, error: config.problema, detener: true };

  const resend = new Resend(process.env.RESEND_API_KEY);
  // El mismo contenido con la misma clave: aunque se reintente, Resend lo entrega una sola vez.
  for (let intento = 1; ; intento++) {
    const { data, error } = await resend.emails.send(
      {
        from: remitentePropio() ?? REMITENTE_PRUEBA,
        to: destinatario,
        replyTo: config.emailAdmin ?? undefined,
        subject: asunto,
        text: correo.texto,
        html: textoAHtml(correo.texto),
        attachments: correo.adjunto && [{ filename: correo.adjunto.nombre, content: correo.adjunto.contenido }],
      },
      { idempotencyKey: correo.clave },
    );
    if (data) return { id: data.id, destinatario, asunto };
    // La clave ya se usó: este correo había salido en un intento anterior cuya respuesta se perdió.
    if (error.name === "invalid_idempotent_request") return { destinatario, asunto };
    const pasajero = ["rate_limit_exceeded", "application_error", "internal_server_error", "concurrent_idempotent_requests"].includes(error.name);
    if (!pasajero || intento === 3) return { destinatario, asunto, ...traducirError(error) };
    await esperar(1000 * intento);
  }
}
