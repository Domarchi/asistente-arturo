import type { SupabaseClient } from "@supabase/supabase-js";
import type { TipoDocumento } from "@/lib/tipos";

type Opciones = { nombre?: string | null; fecha?: string };

/** Registra en la base los archivos recién subidos (ver lib/archivos.ts). Devuelve sus ids. */
export async function registrarDocumentos(supabase: SupabaseClient, edificioId: string, tipo: TipoDocumento, f: FormData, { nombre, fecha }: Opciones = {}) {
  const rutas = f.getAll("archivo_ruta").map(String).filter(Boolean);
  if (!rutas.length) return [];
  if (rutas.some((r) => !r.startsWith(`${edificioId}/`) || r.includes(".."))) throw new Error("Archivo inválido");
  const nombres = f.getAll("archivo_nombre").map(String);
  const tipos = f.getAll("archivo_tipo").map(String);
  const { data, error } = await supabase
    .from("documentos")
    .insert(
      rutas.map((ruta, i) => ({
        edificio_id: edificioId,
        tipo,
        nombre: (nombre || nombres[i] || "archivo").slice(0, 200),
        mime_type: tipos[i] || null,
        storage_path: ruta,
        ...(fecha ? { fecha } : {}),
      })),
    )
    .select("id");
  if (error) throw new Error(error.message);
  return data.map((d) => d.id as string);
}

/** Igual que registrarDocumentos, para formularios de un solo archivo. Null si no venía ninguno. */
export async function registrarDocumento(supabase: SupabaseClient, edificioId: string, tipo: TipoDocumento, f: FormData, opciones?: Opciones) {
  return (await registrarDocumentos(supabase, edificioId, tipo, f, opciones))[0] ?? null;
}

/** Borra documentos de la base y sus archivos. */
export async function borrarDocumentos(supabase: SupabaseClient, ids: (string | null)[]) {
  const reales = ids.filter((x): x is string => !!x);
  for (let i = 0; i < reales.length; i += 100) {
    const { data } = await supabase.from("documentos").delete().in("id", reales.slice(i, i + 100)).select("storage_path");
    if (data?.length) await supabase.storage.from("documentos").remove(data.map((d) => d.storage_path as string));
  }
}
