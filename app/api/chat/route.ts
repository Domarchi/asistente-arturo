import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import type { Borrador } from "@/lib/borradores";
import type { EventoChat } from "@/lib/chat";
import { ejecutarHerramienta, HERRAMIENTAS, HERRAMIENTAS_API, type Contexto } from "@/lib/ia/herramientas";
import { soloLectura } from "@/lib/ia/solo-lectura";
import { systemPrompt } from "@/lib/prompt";
import { requerirUsuario } from "@/lib/supabase/server";

export const maxDuration = 300; // segundos (respuestas largas + búsqueda web)

const client = new Anthropic(); // lee ANTHROPIC_API_KEY del entorno

const MAX_MENSAJES = 40; // las conversaciones muy largas se recortan a los últimos
const MAX_VUELTAS = 15; // consultas seguidas a los datos dentro de una respuesta
const MAX_REINTENTOS = 2;
const IMAGENES = ["image/jpeg", "image/png", "image/gif", "image/webp"] as const;

const esquemaMensaje = z.object({
  role: z.enum(["user", "assistant"]),
  text: z.string(),
  attachments: z.array(z.object({ id: z.string().max(40), name: z.string().max(300), mediaType: z.enum(["application/pdf", ...IMAGENES]), data: z.string() })).optional(),
  documento: z.object({ id: z.uuid(), nombre: z.string().max(200) }).optional(),
  borradores: z.array(z.object({ tipo: z.string(), detalle: z.string(), campos: z.record(z.string(), z.string()), listo: z.string().optional() })).optional(),
});
type MensajeCliente = z.infer<typeof esquemaMensaje>;

/** `previo` es el mensaje anterior de la IA: sus borradores se le recuerdan aquí, para que pueda corregirlos. */
function contenidoUsuario(m: MensajeCliente, previo: MensajeCliente | undefined): Anthropic.Beta.BetaContentBlockParam[] {
  const bloques: Anthropic.Beta.BetaContentBlockParam[] = (m.attachments ?? []).flatMap((a): Anthropic.Beta.BetaContentBlockParam[] => [
    { type: "text", text: `(Dato de la página: archivo adjunto ${JSON.stringify(a.name)}, adjunto_id ${JSON.stringify(a.id)})` },
    a.mediaType === "application/pdf"
      ? { type: "document", title: a.name, source: { type: "base64", media_type: a.mediaType, data: a.data } }
      : { type: "image", source: { type: "base64", media_type: a.mediaType, data: a.data } },
  ]);
  if (previo?.borradores?.length) bloques.push({ type: "text", text: `(Dato de la página: estos son los borradores que dejaste en tu respuesta anterior; los que tienen "listo" ya los guardó el usuario, los demás no: ${JSON.stringify(previo.borradores)})` });
  if (m.documento) bloques.push({ type: "text", text: `(Dato de la página: la pregunta es sobre el documento guardado "${m.documento.nombre}", documento_id ${m.documento.id}. Ábrelo con leer_documento.)` });
  bloques.push({ type: "text", text: m.text || "(ver adjunto)" });
  return bloques;
}

/** Un corte o datos ilegibles a mitad de respuesta: vale la pena repetir esa parte. Los demás errores de la API no. */
function seRepite(err: unknown, empezo: boolean): boolean {
  if (err instanceof Anthropic.APIUserAbortError || (err instanceof Error && err.name === "CredentialsError")) return false;
  if (err instanceof Anthropic.APIConnectionError) return empezo; // si no alcanzó a empezar, la librería ya reintentó
  return !(err instanceof Anthropic.APIError);
}

function mensajeDeError(err: unknown): string {
  if (err instanceof Error && err.name === "CredentialsError") return "Falta configurar la clave de la API (ANTHROPIC_API_KEY). Avise a quien instaló la página.";
  if (err instanceof Anthropic.RateLimitError) return "Hay demasiadas consultas seguidas. Espere un minuto e intente de nuevo.";
  if (err instanceof Anthropic.AuthenticationError) return "La clave de la API no es válida. Avise a quien instaló la página.";
  if (err instanceof Anthropic.BadRequestError && /credit/i.test(err.message)) return "Se acabó el saldo de la cuenta de IA. Avise a quien instaló la página.";
  if (err instanceof Anthropic.BadRequestError) return "La consulta no se pudo procesar (¿adjunto muy grande o dañado?).";
  return "Ocurrió un error al contactar a la IA. Intente de nuevo en un momento.";
}

export async function POST(request: Request) {
  const sesion = await requerirUsuario().catch(() => null);
  if (!sesion) return Response.json({ error: "No autorizado" }, { status: 401 });
  const body = z.object({ messages: z.array(esquemaMensaje).min(1) }).safeParse(await request.json().catch(() => null));
  if (!body.success || body.data.messages.at(-1)!.role !== "user") return Response.json({ error: "Mensajes inválidos" }, { status: 400 });

  const supabase = soloLectura(sesion.supabase);
  const [ajustes, edificios] = await Promise.all([
    supabase.from("ajustes").select("nombre_administrador, firma").single(),
    supabase.from("edificios").select("nombre, comuna").order("nombre"),
  ]);
  if (ajustes.error || edificios.error) return Response.json({ error: "No se pudieron leer los datos" }, { status: 500 });
  const system = systemPrompt({ nombre: ajustes.data.nombre_administrador, firma: ajustes.data.firma, edificios: edificios.data });

  const entrada = body.data.messages.slice(-MAX_MENSAJES);
  // La API exige que la conversación empiece con el usuario.
  while (entrada[0].role !== "user") entrada.shift();
  const messages: Anthropic.Beta.BetaMessageParam[] = entrada.map((m, i) =>
    m.role === "user" ? { role: "user", content: contenidoUsuario(m, entrada[i - 1]) } : { role: "assistant", content: m.text.trim() || "(Dejé un borrador en la pantalla.)" },
  );

  const cancelar = new AbortController();
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const emitir = (e: EventoChat) => {
        if (!cancelar.signal.aborted) controller.enqueue(encoder.encode(JSON.stringify(e) + "\n"));
      };
      let texto = "";
      const escribir = (v: string) => {
        texto += v;
        emitir({ t: "texto", v });
      };
      const aparte = (v: string) => escribir((texto ? "\n\n" : "") + v);
      const contexto: Omit<Contexto, "borrador"> = { supabase, leidos: { bytes: 0 }, adjuntos: entrada.flatMap((m) => m.attachments?.map((a) => a.id) ?? []) };
      let contenedor: string | undefined;
      let reintentos = 0;

      try {
        for (let vuelta = 0; ; vuelta++) {
          if (vuelta === MAX_VUELTAS) {
            aparte("_(Me detuve porque la consulta necesitó demasiados pasos. Pídame una parte a la vez.)_");
            break;
          }
          const largoPrevio = texto.length;
          let final: Anthropic.Beta.BetaMessage;
          let empezo = false;
          try {
            const s = client.beta.messages.stream(
              {
                model: "claude-opus-5-5",
                max_tokens: 32000,
                system,
                messages,
                output_config: { effort: "medium" },
                cache_control: { type: "ephemeral" },
                ...(contenedor ? { container: contenedor } : {}),
                tools: [
                  ...HERRAMIENTAS_API,
                  {
                    type: "web_search_20260318",
                    name: "web_search",
                    max_uses: 5,
                    user_location: { type: "approximate", country: "CL", timezone: "America/Santiago" },
                  },
                ],
                // Si el modelo declina por un filtro de seguridad, la API reintenta con otro modelo.
                betas: ["server-side-fallback-2026-07-01"],
                fallbacks: "default",
              },
              { signal: cancelar.signal },
            );
            let separar = texto.length > 0;
            for await (const event of s) {
              empezo = true;
              if (event.type === "content_block_start") {
                const b = event.content_block;
                if (b.type === "server_tool_use") emitir({ t: "estado", v: "🔎 Buscando en internet…" });
                if (b.type === "tool_use") emitir({ t: "estado", v: HERRAMIENTAS[b.name]?.estado ?? "Consultando…" });
                if (b.type === "tool_use" || b.type === "server_tool_use") separar = texto.length > 0;
              }
              if (event.type === "content_block_delta" && event.delta.type === "text_delta" && event.delta.text) {
                escribir((separar ? "\n\n" : "") + event.delta.text);
                separar = false;
              }
            }
            final = await s.finalMessage();
            reintentos = 0;
          } catch (err) {
            if (cancelar.signal.aborted || !seRepite(err, empezo) || reintentos++ >= MAX_REINTENTOS) throw err;
            console.error("Respuesta cortada, se repite:", err);
            texto = texto.slice(0, largoPrevio);
            emitir({ t: "volver", v: largoPrevio });
            continue;
          }
          contenedor = final.container?.id ?? contenedor;

          if (final.stop_reason === "pause_turn") {
            messages.push({ role: "assistant", content: final.content });
            continue;
          }
          if (final.stop_reason === "tool_use") {
            const pedidos = final.content.filter((b) => b.type === "tool_use");
            const borradores: Borrador[][] = pedidos.map(() => []); // se ejecutan a la vez, pero se muestran en el orden pedido
            const resultados = await Promise.all(
              pedidos.map(async (b, i) => ({
                type: "tool_result" as const,
                tool_use_id: b.id,
                ...(await ejecutarHerramienta(b.name, b.input, { ...contexto, borrador: (v) => borradores[i].push(v) })),
              })),
            );
            for (const v of borradores.flat()) emitir({ t: "borrador", v });
            messages.push({ role: "assistant", content: final.content }, { role: "user", content: resultados });
            emitir({ t: "estado", v: "Pensando…" });
            continue;
          }
          if (final.stop_reason === "refusal") aparte("_(No pude responder esta consulta. Intente reformularla.)_");
          else if (final.stop_reason === "max_tokens") aparte("_(La respuesta quedó cortada por ser muy larga. Escriba “continúa”.)_");
          break;
        }
      } catch (err) {
        if (!cancelar.signal.aborted) {
          console.error(err);
          aparte(`⚠️ ${mensajeDeError(err)}`);
        }
      } finally {
        if (!cancelar.signal.aborted) controller.close();
      }
    },
    // Arturo cerró la página: no se sigue gastando.
    cancel: () => cancelar.abort(),
  });

  return new Response(stream, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" },
  });
}
