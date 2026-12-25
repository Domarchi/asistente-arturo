"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { z } from "zod";
import { configCorreo, enviarCorreo, remitentePropio } from "@/lib/correo";
import { enviarResumen, urlPagina } from "@/lib/resumen";
import { requerirUsuario } from "@/lib/supabase/server";
import type { Resultado } from "@/lib/resultado";

export async function guardarAjustes(f: FormData): Promise<Resultado> {
  const { supabase } = await requerirUsuario();
  const t = (k: string) => String(f.get(k) ?? "").trim() || null;
  const nombre = t("nombre_administrador");
  if (!nombre) return { error: "Falta su nombre" };
  const email = t("email_administrador")?.toLowerCase() ?? null;
  if (email && !z.email().safeParse(email).success) return { error: "Su correo no es válido" };
  const modoPrueba = f.get("correo_modo_prueba") === "on";
  if (!modoPrueba && !remitentePropio()) return { error: "Todavía no se puede quitar el modo prueba: falta configurar el remitente con dominio propio." };
  const { error } = await supabase
    .from("ajustes")
    .update({
      nombre_administrador: nombre,
      firma: t("firma") ?? nombre,
      email_administrador: email,
      telefono_administrador: t("telefono_administrador"),
      correo_modo_prueba: modoPrueba,
    })
    .eq("id", true);
  if (error) return { error: "No se pudo guardar: " + error.message };
  revalidatePath("/", "layout");
  return { ok: true, mensaje: "Ajustes guardados" };
}

/** Escribe solo al correo de Arturo, sin importar el modo. */
export async function probarCorreo(): Promise<Resultado> {
  const { supabase } = await requerirUsuario();
  const config = await configCorreo(supabase);
  if (!config.emailAdmin) return { error: "Primero guarde su correo" };
  const r = await enviarCorreo(config, {
    para: config.emailAdmin,
    asunto: "Correo de prueba",
    texto: "Hola:\n\nSi está leyendo esto, los correos de la página de administración funcionan.",
    clave: `prueba-${crypto.randomUUID()}`,
  });
  await supabase.from("envios").insert({
    canal: "correo", tipo: "prueba", destinatario: r.destinatario, asunto: r.asunto,
    estado: r.error ? "error" : "enviado", proveedor_id_mensaje: r.id ?? null, error: r.error ?? null,
  });
  return r.error ? { error: r.error } : { ok: true, mensaje: `Enviado a ${r.destinatario}. Si no llega en unos minutos, revise la carpeta de spam.` };
}

/** El mismo correo que sale cada mañana, pedido a mano. Escribe solo a Arturo. */
export async function enviarResumenAhora(): Promise<Resultado> {
  const { supabase } = await requerirUsuario();
  const r = await enviarResumen(supabase, { url: urlPagina((await headers()).get("origin") ?? ""), manual: true });
  if (r.estado === "error") return { error: r.error };
  return { ok: true, mensaje: r.estado === "sin_novedades" ? "Hoy no hay nada pendiente, así que no se envió correo." : `Enviado a ${r.destinatario}. Si no llega en unos minutos, revise la carpeta de spam.` };
}
