import { describe, expect, it } from "vitest";
import { aHoraLocal, aInstante, fechaHoraLarga, sumarMeses } from "./fechas";
import { calendario, estadoMantencion } from "./mantenciones";

describe("fechas", () => {
  it("suma meses sin pasarse de fin de mes", () => {
    expect(sumarMeses("2026-01-31", 1)).toBe("2026-02-28");
    expect(sumarMeses("2028-01-31", 1)).toBe("2028-02-29");
    expect(sumarMeses("2026-11-15", 3)).toBe("2027-02-15");
    expect(sumarMeses("2026-12-31", 12)).toBe("2027-12-31");
  });
  it("convierte la hora de Chile en verano (-3) y en invierno (-4)", () => {
    expect(aInstante("2027-01-15T19:30")).toBe("2027-01-15T22:30:00.000Z");
    expect(aInstante("2027-07-15T19:30")).toBe("2027-07-15T23:30:00.000Z");
    expect(aInstante("2026-12-31T23:30")).toBe("2027-01-01T02:30:00.000Z");
  });
  it("ida y vuelta da lo mismo, también cerca de los cambios de hora", () => {
    for (const l of ["2027-04-03T12:00", "2027-04-04T09:00", "2027-09-04T20:00", "2027-09-05T10:00"]) expect(aHoraLocal(aInstante(l))).toBe(l);
  });
  it("escribe la fecha completa", () => {
    expect(fechaHoraLarga("2027-01-15T22:30:00Z")).toBe("viernes, 15 de enero de 2027, a las 19:30 horas");
  });
});

describe("mantenciones", () => {
  it("clasifica por vencimiento", () => {
    expect(estadoMantencion("2026-12-21", "2026-12-22")).toBe("vencida");
    expect(estadoMantencion("2026-12-22", "2026-12-22")).toBe("pronto");
    expect(estadoMantencion("2027-01-21", "2026-12-22")).toBe("pronto");
    expect(estadoMantencion("2027-01-22", "2026-12-22")).toBe("al_dia");
  });
  it("repite según la frecuencia y pone las vencidas en el mes actual", () => {
    const c = calendario(
      [
        { equipo: "Ascensor", proxima_fecha: "2026-12-31", frecuencia_meses: 1 },
        { equipo: "Extintores", proxima_fecha: "2026-10-01", frecuencia_meses: 12 },
        { equipo: "Lejana", proxima_fecha: "2028-05-01", frecuencia_meses: 12 },
      ],
      "2026-12-22",
    );
    expect(c).toHaveLength(12);
    expect(c.map((x) => x.mes)).toContain("2027-11-01");
    expect(c[0].tareas.map((t) => t.m.equipo)).toEqual(["Extintores", "Ascensor"]);
    expect(c[2].tareas.map((t) => t.fecha)).toEqual(["2027-02-28"]);
    expect(c[3].tareas.map((t) => t.fecha)).toEqual(["2027-03-31"]);
    expect(c.flatMap((x) => x.tareas).some((t) => t.m.equipo === "Lejana")).toBe(false);
  });
});
