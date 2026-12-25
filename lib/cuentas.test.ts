import { describe, expect, it, vi } from "vitest";
import { calcularEmision, totalEmision } from "./cuentas";
import type { Periodo } from "./tipos";

/** Base de datos de mentira: responde lo mismo a cualquier filtro sobre cada tabla. */
function baseFalsa(tablas: Record<string, unknown>) {
  const consulta = (data: unknown) => {
    const q: Record<string, unknown> = { then: (ok: (r: unknown) => void) => ok({ data, error: null }) };
    for (const m of ["select", "eq", "neq", "order", "range", "limit", "single"]) q[m] = () => q;
    return q;
  };
  return { from: (t: string) => consulta(tablas[t]) } as never;
}

describe("calcularEmision", () => {
  vi.useFakeTimers({ now: new Date("2026-12-10T15:00:00Z"), toFake: ["Date"] });
  const periodo = { id: "nov", edificio_id: "e", mes: "2026-11-01", estado: "borrador" } as Periodo;
  const cobro = (periodo_id: string) => ({
    id: periodo_id, periodo_id, unidad_id: "a", gasto_comun: 100_000, fondo_reserva: 0, interes: 0, total_mes: 100_000, vencimiento: "2026-11-10",
  });
  const tablas = {
    unidades: [{ id: "a", numero: "101", alicuota: 60, personas: [] }, { id: "b", numero: "102", alicuota: 40, personas: [] }],
    cobros: [cobro("oct"), cobro("nov")], // el de "nov" quedó de una emisión a medias
    pagos: [{ unidad_id: "b", fecha: "2026-11-01", monto: 500 }],
    edificios: { fondo_reserva_pct: 5, interes_mora_pct: 3 },
    gastos: [{ monto: 1000 }],
    periodos: [{ mes: "2026-10-01", emitido_en: "2026-11-01T12:00:00Z" }],
  };

  it("arrastra deuda, saldo a favor e intereses, sin contar cobros a medias", async () => {
    const e = await calcularEmision(baseFalsa(tablas), periodo);
    const [a, b] = e.calcular(true);
    expect(a).toMatchObject({ gasto_comun: 600, fondo_reserva: 30, interes: 3000, saldo_anterior: 100_000, total_mes: 3630 });
    expect(b).toMatchObject({ gasto_comun: 400, fondo_reserva: 20, interes: 0, saldo_anterior: -500, total_mes: 420 });
    expect(totalEmision(e.calcular(false))).toBe(1050);
    expect(e.mesPosterior).toBeNull();
  });
  it("la deuda anterior se arrastra y genera interés desde su fecha, sin contar sus propios intereses", async () => {
    const inicial = { ...cobro("ini"), interes: 20_000, total_mes: 120_000 };
    const e = await calcularEmision(
      baseFalsa({ ...tablas, cobros: [inicial], periodos: [{ mes: "2000-01-01", emitido_en: "2026-11-10T15:00:00Z" }] }),
      periodo,
    );
    expect(e.calcular(true)[0]).toMatchObject({ saldo_anterior: 120_000, interes: 3000 });
    expect(e.mesPosterior).toBeNull();
  });
  it("cuenta el interés desde la última emisión y avisa si hay un mes posterior", async () => {
    const e = await calcularEmision(baseFalsa({ ...tablas, periodos: [{ mes: "2026-12-01", emitido_en: "2026-11-25T12:00:00Z" }] }), periodo);
    expect(e.calcular(true)[0].interes).toBe(1500);
    expect(e.mesPosterior).toBe("2026-12-01");
  });
});
