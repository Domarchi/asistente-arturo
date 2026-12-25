/** Lectura de planillas de unidades y residentes (funciones puras, sin navegador ni servidor). */
import { leerDecimal } from "./formato";

export type FilaImportacion = {
  numero: string;
  tipo?: string;
  alicuota: number;
  nombre?: string;
  rol?: string;
  email?: string;
  telefono?: string;
  rut?: string;
};

/** Reconoce los encabezados más comunes en planillas de administración. */
const COLUMNAS: Record<keyof FilaImportacion, RegExp> = {
  numero: /^(n[°ºo.]?\s*)?(unidad|depto|dpto|departamento|numero|número|n°|nº|nro)/i,
  tipo: /^tipo/i,
  alicuota: /(al[ií]cuota|prorrateo|porcentaje|%|coef)/i,
  // Antes que "nombre": así "Correo propietario" o "RUT residente" no se toman como el nombre.
  email: /(e-?mail|correo)/i,
  telefono: /(tel[eé]fono|celular|fono|m[oó]vil|whatsapp)/i,
  rut: /^r\.?u\.?t/i,
  rol: /^(rol|calidad|relaci)/i,
  nombre: /(nombre|propietario|residente|arrendatario)/i,
};

/**
 * Junta las filas de una misma unidad (ej: una para el propietario y otra para el arrendatario)
 * y se queda con su primera alícuota mayor que 0.
 */
export function unidadesUnicas<T extends { numero: string; alicuota: number }>(filas: T[]) {
  const mapa = new Map<string, T>();
  const conflictos = new Set<string>();
  for (const f of filas) {
    const previa = mapa.get(f.numero);
    if (!previa) mapa.set(f.numero, f);
    else if (previa.alicuota === 0 && f.alicuota > 0) mapa.set(f.numero, { ...previa, alicuota: f.alicuota });
    else if (f.alicuota > 0 && f.alicuota !== previa.alicuota) conflictos.add(f.numero);
  }
  return { unidades: [...mapa.values()], conflictos: [...conflictos] };
}

export function filasDesdeTabla(tabla: unknown[][]): { filas: FilaImportacion[]; faltan: string[] } {
  const tiene = (r: unknown[], k: keyof FilaImportacion) => r.some((c) => typeof c === "string" && COLUMNAS[k].test(c.trim()));
  // Se prefiere la fila con ambos títulos, para saltarse encabezados como "Departamentos Edificio X".
  let iEncabezado = tabla.findIndex((r) => r.filter((c) => c != null && c !== "").length > 1 && tiene(r, "numero") && tiene(r, "alicuota"));
  if (iEncabezado < 0) iEncabezado = tabla.findIndex((r) => tiene(r, "numero"));
  if (iEncabezado < 0) return { filas: [], faltan: ["una columna de número de unidad (ej. “Depto”)"] };

  const enc = Array.from(tabla[iEncabezado], (c) => String(c ?? "").trim());
  const idx = {} as Record<keyof FilaImportacion, number>;
  for (const k of Object.keys(COLUMNAS) as (keyof FilaImportacion)[]) {
    idx[k] = enc.findIndex((h, i) => COLUMNAS[k].test(h) && !Object.values(idx).includes(i));
  }
  // Sin alícuotas no se importa: guardarlas en 0 pisaría las que ya estén cargadas.
  if (idx.alicuota < 0) return { filas: [], faltan: ["una columna de alícuota o prorrateo (%)"] };

  const celda = (r: unknown[], k: keyof FilaImportacion) => (idx[k] >= 0 ? r[idx[k]] : undefined);
  const filas = tabla
    .slice(iEncabezado + 1)
    .filter((r) => {
      const n = String(celda(r, "numero") ?? "").trim();
      return n !== "" && !/^(sub)?total/i.test(n); // la fila "Total" no es una unidad
    })
    .map((r) => {
      const a = celda(r, "alicuota");
      const alicuota = typeof a === "number" ? a : leerDecimal(String(a ?? ""));
      const s = (k: keyof FilaImportacion) => (celda(r, k) == null ? undefined : String(celda(r, k)).trim() || undefined);
      return { numero: String(celda(r, "numero")).trim(), alicuota, tipo: s("tipo"), nombre: s("nombre"), rol: s("rol"), email: s("email"), telefono: s("telefono"), rut: s("rut") };
    });
  // Excel guarda las celdas con formato "%" como fracción (1,25% → 0,0125): si todo suma ~1, se pasa a porcentaje.
  const suma = unidadesUnicas(filas).unidades.reduce((t, f) => t + f.alicuota, 0);
  const factor = suma > 0.95 && suma < 1.05 ? 100 : 1;
  filas.forEach((f) => (f.alicuota = Math.round(f.alicuota * factor * 10000) / 10000));
  return { filas, faltan: [] };
}

/** Los CSV de Excel en español suelen venir en Windows-1252, no en UTF-8. */
export function decodificarCsv(bytes: ArrayBuffer | Uint8Array): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

/** Separa un CSV con ";" o "," respetando los campos entre comillas ("1,25"). */
export function leerCsv(texto: string): string[][] {
  const muestra = texto.split("\n").slice(0, 10).join("\n");
  const sep = muestra.includes(";") ? ";" : ",";
  const filas: string[][] = [];
  let fila: string[] = [];
  let campo = "";
  let comillas = false;
  const cerrarFila = () => {
    fila.push(campo.trim());
    if (fila.some((c) => c !== "")) filas.push(fila);
    fila = [];
    campo = "";
  };
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (comillas) {
      if (c !== '"') campo += c;
      else if (texto[i + 1] === '"') campo += texto[++i];
      else comillas = false;
    } else if (c === '"') comillas = true;
    else if (c === sep) {
      fila.push(campo.trim());
      campo = "";
    } else if (c === "\n") cerrarFila();
    else campo += c;
  }
  cerrarFila();
  return filas;
}
