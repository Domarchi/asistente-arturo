import { describe, expect, it } from "vitest";
import { decodificarCsv, filasDesdeTabla, leerCsv, unidadesUnicas } from "./planilla";

describe("filasDesdeTabla", () => {
  it("se salta el título y la fila Total", () => {
    const { filas } = filasDesdeTabla([
      ["Departamentos Edificio X", null],
      ["Depto", "Prorrateo %", "Correo propietario", "Nombre propietario"],
      [101, 60, "a@b.cl", "Ana"],
      [102, "40,5", null, null],
      ["Total", 100.5, null, null],
    ]);
    expect(filas.map((f) => [f.numero, f.alicuota, f.nombre, f.email])).toEqual([
      ["101", 60, "Ana", "a@b.cl"],
      ["102", 40.5, undefined, undefined],
    ]);
  });
  it("sin columna de alícuota no entrega filas", () => {
    const r = filasDesdeTabla([["Depto", "Nombre"], ["101", "Ana"]]);
    expect(r.filas).toEqual([]);
    expect(r.faltan).toHaveLength(1);
  });
  it("convierte fracciones a porcentaje aunque haya unidades repetidas", () => {
    const { filas } = filasDesdeTabla([["Depto", "Alícuota"], ["101", 0.6], ["101", 0.6], ["102", 0.4]]);
    expect(filas.map((f) => f.alicuota)).toEqual([60, 60, 40]);
  });
});

describe("unidadesUnicas", () => {
  it("junta propietario y arrendatario, y avisa si las alícuotas no coinciden", () => {
    const r = unidadesUnicas([
      { numero: "101", alicuota: 0 },
      { numero: "101", alicuota: 60 },
      { numero: "102", alicuota: 40 },
      { numero: "102", alicuota: 30 },
    ]);
    expect(r.unidades.map((u) => u.alicuota)).toEqual([60, 40]);
    expect(r.conflictos).toEqual(["102"]);
  });
});

describe("CSV", () => {
  it("respeta comillas y comas decimales", () => {
    expect(leerCsv('Depto,Alícuota\r\n101,"1,25"\r\n\r\n')).toEqual([["Depto", "Alícuota"], ["101", "1,25"]]);
    expect(leerCsv("Depto;Alícuota\n101;1,25")).toEqual([["Depto", "Alícuota"], ["101", "1,25"]]);
  });
  it("lee Windows-1252", () => {
    expect(decodificarCsv(Uint8Array.from([0x41, 0x6c, 0xed]))).toBe("Alí");
  });
});
