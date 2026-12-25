/** Lo que viaja entre la pantalla del chat y el servidor. */
import type { Borrador } from "@/lib/borradores";

/** `data` va en base64. El `id` le permite a la IA decir qué foto corresponde a cada borrador. */
export type Adjunto = { id: string; name: string; mediaType: string; data: string };
/** Archivo guardado en la página sobre el que se pregunta. */
export type DocumentoElegido = { id: string; nombre: string; edificio: string };

/** El servidor responde una línea JSON por evento. */
export type EventoChat =
  | { t: "texto"; v: string }
  /** Qué está haciendo; reemplaza al anterior. */
  | { t: "estado"; v: string }
  | { t: "borrador"; v: Borrador }
  /** Recorta el texto a ese largo: una parte se va a repetir. */
  | { t: "volver"; v: number };
