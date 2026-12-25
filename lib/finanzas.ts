/**
 * Toda la lógica de dinero: funciones puras, en pesos enteros, con pruebas en finanzas.test.ts.
 * Las fechas son textos YYYY-MM-DD (se comparan alfabéticamente).
 */

/**
 * Reparte `total` en proporción a los `pesos` (alícuotas) de modo que la suma cuadre al peso.
 * Los pesos que sobran del redondeo van a quienes tenían la fracción más alta: nadie se desvía más de $1.
 * Si las alícuotas no suman 100 se ajustan en proporción.
 */
export function repartir(total: number, pesos: number[]): number[] {
  const enteros = pesos.map((p) => Math.round(p * 10000)); // las alícuotas tienen hasta 4 decimales
  const suma = enteros.reduce((s, p) => s + p, 0);
  if (suma <= 0) return pesos.map(() => 0);
  const exactas = enteros.map((p) => (total * p) / suma);
  const cuotas = exactas.map(Math.floor);
  const sobra = total - cuotas.reduce((s, c) => s + c, 0);
  exactas
    .map((x, i) => ({ i, resto: x - cuotas[i] }))
    .filter(({ i }) => enteros[i] > 0)
    .sort((a, b) => b.resto - a.resto || a.i - b.i)
    .slice(0, sobra)
    .forEach(({ i }) => cuotas[i]++);
  return cuotas;
}

export const sumaAlicuotas = (us: { alicuota: number }[]) =>
  us.reduce((s, u) => s + Math.round(Number(u.alicuota) * 10000), 0) / 10000;

export const alicuotasCuadran = (suma: number) => Math.abs(suma - 100) <= 0.01;

export function diasEntre(desde: string, hasta: string): number {
  return Math.round((Date.parse(hasta + "T00:00:00Z") - Date.parse(desde + "T00:00:00Z")) / 86_400_000);
}

export type CobroCuenta = { id: string; gasto_comun: number; fondo_reserva: number; interes: number; total_mes: number; vencimiento: string };
export type PagoCuenta = { fecha: string; monto: number };

export type EstadoCuenta = {
  /** Lo cobrado menos lo pagado; negativo = saldo a favor del residente. */
  saldo: number;
  /** Parte de la deuda cuyo plazo ya pasó. */
  vencida: number;
  /** Días desde el vencimiento impago más antiguo (0 si está al día). */
  diasAtraso: number;
  /** Cuánto falta por pagar de cada cobro. */
  pendiente: Map<string, number>;
};

/** Los pagos cubren primero los cobros más antiguos. Un cobro está vencido desde el día siguiente a su vencimiento. */
export function estadoCuenta(cobros: CobroCuenta[], pagos: PagoCuenta[], hoy: string): EstadoCuenta {
  const cobrado = cobros.reduce((s, c) => s + c.total_mes, 0);
  const pagado = pagos.reduce((s, p) => s + p.monto, 0);
  const pendiente = new Map<string, number>();
  let disponible = pagado;
  let vencida = 0;
  let masAntiguo: string | null = null;
  for (const c of [...cobros].sort((a, b) => a.vencimiento.localeCompare(b.vencimiento))) {
    const cubierto = Math.min(disponible, c.total_mes);
    disponible -= cubierto;
    const falta = c.total_mes - cubierto;
    pendiente.set(c.id, falta);
    if (falta > 0 && c.vencimiento < hoy) {
      vencida += falta;
      masAntiguo ??= c.vencimiento;
    }
  }
  return { saldo: cobrado - pagado, vencida, diasAtraso: masAntiguo ? diasEntre(masAntiguo, hoy) : 0, pendiente };
}

/**
 * Interés simple por atraso entre `desde` y `hasta`, proporcional a los días (mes de 30 días).
 * - Se calcula día a día sobre el gasto común y fondo de reserva impagos: nunca se cobra interés sobre interés.
 * - Considera los pagos en la fecha en que se hicieron.
 * - `desde` es la fecha de la emisión anterior, para no cobrar dos veces los mismos días.
 */
export function interesPorAtraso(
  cobros: CobroCuenta[],
  pagos: PagoCuenta[],
  { pctMensual, desde, hasta }: { pctMensual: number; desde: string | null; hasta: string },
): number {
  if (pctMensual <= 0 || !cobros.length) return 0;
  const inicio = desde ?? cobros.reduce((m, c) => (c.vencimiento < m ? c.vencimiento : m), hasta);
  const cortes = [inicio, ...cobros.map((c) => c.vencimiento), ...pagos.map((p) => p.fecha)].filter((f) => f >= inicio && f < hasta);
  const fechas = [...new Set(cortes), hasta].sort();
  let pesosDia = 0;
  for (let i = 0; i < fechas.length - 1; i++) {
    const { pendiente } = estadoCuenta(cobros, pagos.filter((p) => p.fecha <= fechas[i]), hasta);
    const capital = cobros
      .filter((c) => c.vencimiento <= fechas[i])
      // Lo abonado a un cobro cubre primero su interés; por eso el capital impago es, a lo más, gasto común + fondo.
      .reduce((s, c) => s + Math.min(pendiente.get(c.id) ?? 0, c.gasto_comun + c.fondo_reserva), 0);
    pesosDia += capital * diasEntre(fechas[i], fechas[i + 1]);
  }
  return Math.round((pesosDia * pctMensual) / 100 / 30);
}

export type LineaCobro = {
  unidad_id: string;
  gasto_comun: number;
  fondo_reserva: number;
  interes: number;
  saldo_anterior: number;
  total_mes: number;
};

/** Cobro de cada unidad para un mes. Las unidades con alícuota 0 no reciben cobro. */
export function calcularCobros(
  unidades: { id: string; alicuota: number; saldo: number; interes: number }[],
  totalGastos: number,
  fondoReservaPct: number,
): LineaCobro[] {
  const con = unidades.filter((u) => u.alicuota > 0);
  const pesos = con.map((u) => u.alicuota);
  const gastos = repartir(totalGastos, pesos);
  const fondos = repartir(Math.round((totalGastos * fondoReservaPct) / 100), pesos);
  return con.map((u, i) => ({
    unidad_id: u.id,
    gasto_comun: gastos[i],
    fondo_reserva: fondos[i],
    interes: u.interes,
    saldo_anterior: u.saldo,
    total_mes: gastos[i] + fondos[i] + u.interes,
  }));
}

/** Los gastos de un mes se cobran al mes siguiente: "2026-12-01" con día 10 → "2027-01-10". */
export function vencimientoSugerido(mes: string, dia: number): string {
  const [a, m] = mes.split("-").map(Number);
  return `${m === 12 ? a + 1 : a}-${String(m === 12 ? 1 : m + 1).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
}
