"use client";

import { supabaseNavegador } from "@/lib/supabase/client";
import type { Resultado } from "@/lib/resultado";

const MAXIMO_MB = 10;
const MAXIMO_ARCHIVOS = 10;
export const TIPOS_ARCHIVO: Record<string, string> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/heic": "heic",
};
export const ACEPTA_ARCHIVOS = Object.keys(TIPOS_ARCHIVO).join(",");

/**
 * Sube los archivos del campo "archivo" directo a la carpeta privada y luego llama a la acción con sus rutas.
 * Si la acción falla, borra los archivos para no dejarlos sueltos.
 */
export function conArchivo(edificioId: string, accion: (f: FormData) => Promise<Resultado>) {
  return async (f: FormData): Promise<Resultado> => {
    const archivos = f.getAll("archivo").filter((a): a is File => a instanceof File && a.size > 0);
    f.delete("archivo");
    if (!archivos.length) return accion(f);
    if (archivos.length > MAXIMO_ARCHIVOS) return { error: `Elija como máximo ${MAXIMO_ARCHIVOS} archivos por vez.` };
    for (const a of archivos) {
      if (!TIPOS_ARCHIVO[a.type]) return { error: "El archivo debe ser un PDF o una foto (JPG, PNG, WEBP o HEIC)." };
      if (a.size > MAXIMO_MB * 1024 * 1024) return { error: `${a.name} pesa demasiado (máximo ${MAXIMO_MB} MB).` };
    }

    const bucket = supabaseNavegador().storage.from("documentos");
    const rutas: string[] = [];
    for (const a of archivos) {
      const ruta = `${edificioId}/${crypto.randomUUID()}.${TIPOS_ARCHIVO[a.type]}`;
      const { error } = await bucket.upload(ruta, a, { contentType: a.type });
      if (error) {
        if (rutas.length) await bucket.remove(rutas);
        return { error: "No se pudo subir el archivo: " + error.message };
      }
      rutas.push(ruta);
      f.append("archivo_ruta", ruta);
      f.append("archivo_nombre", a.name);
      f.append("archivo_tipo", a.type);
    }
    const r = await accion(f);
    if (r?.error) await bucket.remove(rutas);
    return r;
  };
}
