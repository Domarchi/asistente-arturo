import { describe, expect, it } from "vitest";
import { textoAHtml } from "./mensajes";
import { textoResumen, tocaCobrar, type DatosResumen } from "./resumen";

const hoy = "2027-01-11";
const d = { nombre: "Arturo", hoy, desde: "2027-01-10", url: "https://ejemplo.cl" };
const vacio: DatosResumen = {
  id: "e1", nombre: "Los Aromos", recordar_morosos: false, unidades: 2, morosos: [], vencida: 0, vencenHoy: { unidades: 0, monto: 0 }, reclamos: [], mantenciones: [], asambleas: [], sinActa: [], cobrar: [],
};
const moroso = (numero: string, diasAtraso: number) => ({ unidad_id: numero, numero, residentes: ["Ana"], vencida: 50_000, diasAtraso });
const texto = (e: Partial<DatosResumen>, extra: Partial<typeof d> = {}) => textoResumen([{ ...vacio, ...e }], { ...d, ...extra })?.texto ?? null;

describe("textoResumen", () => {
  it("no hay correo si no hay nada que avisar", () => {
    expect(textoResumen([], d)).toBeNull();
    expect(texto({})).toBeNull();
    // Un moroso antiguo, un reclamo reciente y una mantención lejana no bastan.
    expect(texto({ morosos: [moroso("101", 40)], mantenciones: [{ id: "m", edificio_id: "e1", equipo: "Caldera", proxima_fecha: "2027-01-19", obligatoria: false }] })).toBeNull();
    expect(texto({ reclamos: [{ id: "r", edificio_id: "e1", titulo: "Ruido", prioridad: "normal", estado: "abierto", creado_en: "2027-01-06T15:00:00Z", unidades: null }] })).toBeNull();
  });
  it("avisa cada moroso nuevo una sola vez, aunque se haya saltado un día", () => {
    expect(texto({ morosos: [moroso("101", 1)] })).toContain("• 101 (Ana): $50.000");
    expect(texto({ morosos: [moroso("101", 2)] })).toBeNull();
    expect(texto({ morosos: [moroso("101", 2)] }, { desde: "2027-01-08" })).toContain("101");
  });
  it("incluye vencimientos, mantenciones, reclamos, asambleas y actas", () => {
    const t = texto({
      vencenHoy: { unidades: 2, monto: 120_000 },
      mantenciones: [
        { id: "a", edificio_id: "e1", equipo: "Ascensor", proxima_fecha: "2027-01-05", obligatoria: true },
        { id: "b", edificio_id: "e1", equipo: "Caldera", proxima_fecha: "2027-01-18", obligatoria: false },
      ],
      reclamos: [{ id: "r", edificio_id: "e1", titulo: "Filtración", prioridad: "alta", estado: "en_curso", creado_en: "2027-01-05T15:00:00Z", unidades: { numero: "504" } }],
      asambleas: [{ id: "x", edificio_id: "e1", tipo: "ordinaria", fecha: "2027-01-15T22:30:00Z", lugar: null }],
      sinActa: [{ id: "y", edificio_id: "e1", tipo: "extraordinaria", fecha: "2027-01-03T22:30:00Z", lugar: null }],
    })!;
    for (const parte of ["2 unidades deben $120.000", "Ascensor: venció el", "Caldera: toca el", "Filtración (504, hace 6 días)", "viernes, 15 de enero", "Asamblea extraordinaria del"]) expect(t).toContain(parte);
  });
  it("cuando toca cobrar, enlaza a la pantalla de revisión", () => {
    const t = texto({ cobrar: ["101", "102"] })!;
    expect(t).toContain("2 unidades: 101, 102.\nRevisar y enviar: https://ejemplo.cl/edificios/e1/pagos/cobranza");
    expect(textoAHtml(t)).toContain('<a href="https://ejemplo.cl/edificios/e1/pagos/cobranza">');
  });
});

it("toca cobrar solo si nadie de la unidad recibió carta o WhatsApp en 15 días", () => {
  const i = (unidad: string, ultimoCorreo: string | null, ultimoWhatsApp: string | null = null) => ({ unidad, ultimoCorreo, ultimoWhatsApp });
  expect(tocaCobrar([i("1", null), i("2", "2026-12-27"), i("3", "2026-12-28"), i("4", null), i("4", null, "2027-01-10")], hoy)).toEqual(["1", "2"]);
});

it("un enlace malicioso no puede agregar código al correo", () => {
  expect(textoAHtml('https://x.cl/"onmouseover="a <b>')).not.toMatch(/"onmouseover|<b>/);
});
