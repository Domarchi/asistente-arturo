import { sumarMeses } from "./fechas";

export const DIAS_AVISO = 30;
type Programada = { equipo: string; proxima_fecha: string; frecuencia_meses: number };

export function estadoMantencion(proxima: string, hoy: string): "vencida" | "pronto" | "al_dia" {
  if (proxima < hoy) return "vencida";
  return Date.parse(proxima) - Date.parse(hoy) <= DIAS_AVISO * 86_400_000 ? "pronto" : "al_dia";
}

/** Qué toca en cada uno de los próximos meses, repitiendo cada mantención según su frecuencia. Las vencidas se ponen hoy. */
export function calendario<T extends Programada>(mantenciones: T[], hoy: string, meses = 12): { mes: string; tareas: { fecha: string; m: T }[] }[] {
  const lista = Array.from({ length: meses }, (_, i) => ({ mes: sumarMeses(hoy.slice(0, 7) + "-01", i), tareas: [] as { fecha: string; m: T }[] }));
  for (const m of mantenciones) {
    const inicio = m.proxima_fecha < hoy ? hoy : m.proxima_fecha;
    for (let k = 0; ; k++) {
      const fecha = sumarMeses(inicio, k * m.frecuencia_meses);
      const mes = lista.find((x) => x.mes.slice(0, 7) === fecha.slice(0, 7));
      if (!mes) break;
      mes.tareas.push({ fecha, m });
    }
  }
  lista.forEach((x) => x.tareas.sort((a, b) => a.fecha.localeCompare(b.fecha)));
  return lista;
}
