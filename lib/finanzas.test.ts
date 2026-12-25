import { describe, expect, it } from "vitest";
import { leerPesos } from "./formato";
import { calcularCobros, estadoCuenta, interesPorAtraso, repartir, vencimientoSugerido, type CobroCuenta } from "./finanzas";

const suma = (xs: number[]) => xs.reduce((s, x) => s + x, 0);
const cobro = (id: string, vencimiento: string, gasto: number, interes = 0): CobroCuenta => ({
  id, vencimiento, gasto_comun: gasto, fondo_reserva: 0, interes, total_mes: gasto + interes,
});

describe("repartir", () => {
  it("cuadra al peso y nadie se desvía más de $1", () => {
    for (const total of [0, 1, 100, 999_999, 4_500_001, 987_654_321]) {
      for (const pesos of [[33.3333, 33.3333, 33.3334], [1, 1, 1], Array.from({ length: 137 }, (_, i) => Math.round((0.1234 + i / 97) * 10000) / 10000)]) {
        const r = repartir(total, pesos);
        expect(suma(r)).toBe(total);
        r.forEach((c, i) => expect(Math.abs(c - (total * pesos[i]) / suma(pesos))).toBeLessThan(1.01));
      }
    }
  });
  it("ajusta en proporción si las alícuotas no suman 100", () => {
    expect(repartir(1000, [25, 25])).toEqual([500, 500]);
  });
  it("no cobra a unidades con alícuota 0 ni falla si todas son 0", () => {
    expect(repartir(101, [50, 0, 50])).toEqual([51, 0, 50]);
    expect(repartir(100, [0, 0])).toEqual([0, 0]);
  });
});

describe("estadoCuenta", () => {
  const cobros = [cobro("feb", "2026-02-10", 1000), cobro("ene", "2026-01-10", 1000)];
  it("los pagos parciales cubren primero lo más antiguo", () => {
    const e = estadoCuenta(cobros, [{ fecha: "2026-01-20", monto: 1300 }], "2026-02-20");
    expect(e.saldo).toBe(700);
    expect(e.vencida).toBe(700);
    expect(e.diasAtraso).toBe(10);
    expect(e.pendiente.get("ene")).toBe(0);
  });
  it("el mismo día del vencimiento todavía no hay atraso", () => {
    const e = estadoCuenta([cobros[1]], [], "2026-01-10");
    expect([e.saldo, e.vencida, e.diasAtraso]).toEqual([1000, 0, 0]);
  });
  it("pagar de más deja saldo a favor", () => {
    const e = estadoCuenta([cobros[1]], [{ fecha: "2026-01-01", monto: 1500 }], "2026-03-01");
    expect([e.saldo, e.vencida]).toEqual([-500, 0]);
  });
});

describe("interesPorAtraso", () => {
  const enero = cobro("ene", "2026-01-10", 100_000);
  const p = { pctMensual: 1.5, desde: null, hasta: "2026-02-09" };
  it("un mes completo de atraso cobra la tasa mensual", () => {
    expect(interesPorAtraso([enero], [], p)).toBe(1500);
  });
  it("sin tasa, sin atraso o pagado a tiempo no cobra nada", () => {
    expect(interesPorAtraso([enero], [], { ...p, pctMensual: 0 })).toBe(0);
    expect(interesPorAtraso([enero], [], { ...p, hasta: "2026-01-10" })).toBe(0);
    expect(interesPorAtraso([enero], [{ fecha: "2026-01-10", monto: 100_000 }], p)).toBe(0);
  });
  it("cuenta el pago desde el día en que se hizo", () => {
    expect(interesPorAtraso([enero], [{ fecha: "2026-01-25", monto: 100_000 }], p)).toBe(750);
    expect(interesPorAtraso([enero], [{ fecha: "2026-01-25", monto: 50_000 }], p)).toBe(1125);
  });
  it("no repite los días ya cobrados en la emisión anterior", () => {
    const a = interesPorAtraso([enero], [], { ...p, hasta: "2026-01-25" });
    const b = interesPorAtraso([enero], [], { ...p, desde: "2026-01-25" });
    expect(a + b).toBe(1500);
  });
  it("no cobra interés sobre interés", () => {
    expect(interesPorAtraso([cobro("x", "2026-01-10", 100_000, 9_000)], [], p)).toBe(1500);
  });
});

describe("calcularCobros", () => {
  it("suma gasto, fondo e interés, y el total cuadra", () => {
    const r = calcularCobros(
      [
        { id: "a", alicuota: 33.3333, saldo: 500, interes: 7 },
        { id: "b", alicuota: 66.6667, saldo: -200, interes: 0 },
        { id: "c", alicuota: 0, saldo: 0, interes: 0 },
      ],
      100_001,
      5,
    );
    expect(r).toHaveLength(2);
    expect(suma(r.map((x) => x.gasto_comun))).toBe(100_001);
    expect(suma(r.map((x) => x.fondo_reserva))).toBe(5000);
    expect(r[0].total_mes).toBe(r[0].gasto_comun + r[0].fondo_reserva + 7);
  });
});

describe("fechas y montos", () => {
  it("vence al mes siguiente", () => {
    expect(vencimientoSugerido("2026-12-01", 10)).toBe("2027-01-10");
    expect(vencimientoSugerido("2026-03-01", 5)).toBe("2026-04-05");
  });
  it("lee montos escritos a mano", () => {
    expect(["$ 45.000", "45000", "45.000,50", "45,000", ""].map(leerPesos)).toEqual([45000, 45000, 45000, 45000, 0]);
  });
});
