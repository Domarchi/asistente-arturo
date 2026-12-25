import { describe, expect, it } from "vitest";
import type { UnidadCuenta } from "./cuentas";
import { agruparConvocados } from "./envios";
import { mensajeConvocatoria } from "./mensajes";

const persona = (id: string, extra: Partial<UnidadCuenta["personas"][number]>) => ({ id, nombre: id, rol: "propietario" as const, email: null, telefono: null, recibe_cobro: false, ...extra });
const unidad = (numero: string, ...personas: UnidadCuenta["personas"]): UnidadCuenta => ({ id: "u" + numero, numero, tipo: "departamento", alicuota: 1, personas });

describe("agruparConvocados", () => {
  it("cita una sola vez a quien tiene varias unidades y no distingue mayúsculas en el correo", () => {
    const r = agruparConvocados([
      unidad("101", persona("a", { email: "Ana@example.com" })),
      unidad("B12", persona("b", { email: "ana@example.com", telefono: "900000001" })),
    ]);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ id: "u101", numero: "101, B12", propietario: true, persona: { id: "a", telefono: "900000001" } });
  });
  it("une por teléfono aunque esté escrito distinto", () => {
    expect(agruparConvocados([unidad("1", persona("a", { telefono: "9 0000 0001" })), unidad("2", persona("b", { telefono: "+56 9 0000 0001" }))])).toHaveLength(1);
  });
  it("separa arrendatarios, marca propietario si lo es en alguna unidad y omite a quien no tiene contacto", () => {
    const r = agruparConvocados([
      unidad("1", persona("a", { email: "a@example.com", rol: "arrendatario" }), persona("x", {})),
      unidad("2", persona("b", { email: "b@example.com", rol: "arrendatario" })),
      unidad("3", persona("a2", { email: "a@example.com" })),
    ]);
    expect(r.map((c) => [c.numero, c.propietario])).toEqual([["1, 3", true], ["2", false]]);
  });
});

it("la citación lleva fecha en hora de Chile, lugar y tabla", () => {
  const m = mensajeConvocatoria({ edificio: "Los Aromos", unidad: "1", persona: "Ana", firma: "Arturo", tipo: "ordinaria", fecha: "2027-01-15T22:30:00Z", lugar: "Sala 1", tabla: "1. Cuentas" });
  expect(m.texto).toContain("viernes, 15 de enero de 2027, a las 19:30 horas\nLugar: Sala 1");
  expect(m.texto).toContain("Tabla:\n1. Cuentas");
  expect(m.whatsapp).not.toContain("Adjuntamos");
});
