const TAMANO = 1000; // Supabase devuelve como máximo 1000 filas por consulta, sin avisar que faltan.

/** Trae todas las filas de una consulta, página por página. La consulta debe tener un orden fijo (ej: por id). */
export async function todas<T>(
  pagina: (desde: number, hasta: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>,
): Promise<T[]> {
  const filas: T[] = [];
  for (let desde = 0; ; desde += TAMANO) {
    const { data, error } = await pagina(desde, desde + TAMANO - 1);
    if (error) throw new Error(error.message);
    const lote = (data ?? []) as T[];
    filas.push(...lote);
    if (lote.length < TAMANO) return filas;
  }
}
