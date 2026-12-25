import type { ZodError } from "zod";

/** Texto de un campo sin espacios sobrantes, o null si quedó vacío. */
export const campo = (f: FormData, nombre: string): string | null => {
  const s = String(f.get(nombre) ?? "").replace(/\r\n?/g, "\n").trim();
  return s === "" ? null : s;
};

export const primerError = (e: ZodError) => e.issues[0]?.message ?? "Datos inválidos";
