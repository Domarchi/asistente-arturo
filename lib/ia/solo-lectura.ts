import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Acceso a los datos que recibe la IA: solo permite leer filas y descargar archivos.
 * Guardar, cambiar o borrar no existe en este objeto, así que ninguna herramienta puede hacerlo ni por error.
 */
export function soloLectura(supabase: SupabaseClient): SupabaseClient {
  return {
    from: (tabla: string) => {
      const t = supabase.from(tabla);
      return { select: t.select.bind(t) };
    },
    storage: {
      from: (bucket: string) => {
        const b = supabase.storage.from(bucket);
        return { download: b.download.bind(b) };
      },
    },
  } as unknown as SupabaseClient;
}
