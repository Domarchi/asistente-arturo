/** Cálculos con fechas. Los días son texto "YYYY-MM-DD"; las horas se escriben y se muestran en hora de Chile. */
const ZONA = "America/Santiago";

/** Suma meses sin pasarse de fin de mes: 31-01 más 1 mes es 28-02 (o 29-02). */
export function sumarMeses(dia: string, meses: number): string {
  const [a, m, d] = dia.split("-").map(Number);
  const ultimoDia = new Date(Date.UTC(a, m + meses, 0)).getUTCDate();
  return new Date(Date.UTC(a, m - 1 + meses, Math.min(d, ultimoDia))).toISOString().slice(0, 10);
}

export const sumarDias = (dia: string, dias: number) => new Date(Date.parse(dia) + dias * 86_400_000).toISOString().slice(0, 10);

/** Instante guardado en la base → "YYYY-MM-DDTHH:MM" en Chile, como lo usa <input type="datetime-local">. */
export const aHoraLocal = (iso: string) => new Date(iso).toLocaleString("sv-SE", { timeZone: ZONA }).slice(0, 16).replace(" ", "T");

/** "YYYY-MM-DDTHH:MM" escrito en hora de Chile → instante para guardar. Considera el cambio de hora de verano. */
export function aInstante(local: string): string {
  const comoUtc = Date.parse(local.slice(0, 16) + ":00Z");
  const desfase = (t: number) => Date.parse(aHoraLocal(new Date(t).toISOString()) + ":00Z") - t;
  const primero = comoUtc - desfase(comoUtc);
  return new Date(comoUtc - desfase(primero)).toISOString();
}

/** "viernes, 15 de enero de 2027, a las 19:30 horas" */
export function fechaHoraLarga(iso: string): string {
  const dia = new Date(iso).toLocaleDateString("es-CL", { timeZone: ZONA, weekday: "long", day: "numeric", month: "long", year: "numeric" });
  return `${dia}, a las ${aHoraLocal(iso).slice(11)} horas`;
}
