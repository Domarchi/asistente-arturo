import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";
import type { Borrador } from "@/lib/borradores";
import { BORRADORES, DIRECTOS } from "@/lib/borradores";
import { ejecutarHerramienta, HERRAMIENTAS_API, sinTildes } from "./herramientas";
import { soloLectura } from "./solo-lectura";

const EDIFICIO = "11111111-1111-4111-8111-111111111111";
const UNIDAD = "22222222-2222-4222-8222-222222222222";

/** Base de mentira: devuelve las filas de cada tabla sin aplicar filtros y falla si alguien intenta escribir. */
function base(tablas: Record<string, unknown[]>, archivo?: Blob) {
  const escribir = vi.fn(() => { throw new Error("escritura"); });
  const from = (tabla: string) => {
    const filas = tablas[tabla] ?? [];
    const q: Record<string, unknown> = { insert: escribir, update: escribir, upsert: escribir, delete: escribir };
    for (const m of ["select", "eq", "neq", "gte", "lte", "order", "range"]) q[m] = () => q;
    q.maybeSingle = async () => ({ data: filas[0] ?? null, error: null });
    q.then = (ok: (r: unknown) => unknown) => Promise.resolve({ data: filas, error: null }).then(ok);
    return q;
  };
  const storage = { from: () => ({ download: async () => ({ data: archivo, error: null }), remove: escribir, upload: escribir }) };
  return { cliente: soloLectura({ from, storage } as unknown as SupabaseClient), escribir };
}
const usar = async (nombre: string, entrada: unknown, tablas: Record<string, unknown[]>, archivo?: Blob) => {
  const borradores: Borrador[] = [];
  const { cliente } = base(tablas, archivo);
  const r = await ejecutarHerramienta(nombre, entrada, { supabase: cliente, leidos: { bytes: 0 }, adjuntos: ["foto1"], borrador: (b) => borradores.push(b) });
  return { ...r, borradores };
};
const unidades = [{ id: UNIDAD, numero: "504", tipo: "departamento", alicuota: "1.5", personas: [{ id: "p", nombre: "José Núñez", rol: "propietario", email: "jose@example.com", telefono: null, recibe_cobro: true }] }];
const edificios = [{ id: EDIFICIO, nombre: "Los Aromos" }];

describe("soloLectura", () => {
  it("no deja guardar, cambiar, borrar ni subir", () => {
    const { cliente } = base({});
    expect(Object.keys(cliente).sort()).toEqual(["from", "storage"]);
    expect(Object.keys(cliente.from("pagos"))).toEqual(["select"]);
    expect(Object.keys(cliente.storage.from("documentos"))).toEqual(["download"]);
  });
});

describe("herramientas de la IA", () => {
  it("solo hay herramientas de consulta y borradores", () => {
    for (const h of HERRAMIENTAS_API) {
      expect(h.name).toMatch(/^(listar|buscar|leer|preparar)_|^estado_de_cuenta$|^proximas_mantenciones$/);
      expect(h.input_schema).toMatchObject({ type: "object" });
    }
  });
  it("rechaza datos incompletos sin ejecutar nada", async () => {
    const r = await usar("preparar_aviso", { edificio_id: EDIFICIO, asunto: "Corte" }, { edificios });
    expect(r.is_error).toBe(true);
    expect(r.content).toContain("INVALID_JSON");
    expect(r.borradores).toEqual([]);
  });
  it("rechaza herramientas inventadas", async () => {
    for (const n of ["enviar_correo", "constructor", "__proto__"]) expect((await usar(n, {}, {})).is_error).toBe(true);
  });
  it("encuentra a una persona sin importar tildes ni mayúsculas, y no entrega su RUT", async () => {
    const r = await usar("buscar_unidad", { texto: "NUNEZ jose" }, { edificios, unidades });
    expect(JSON.parse(r.content as string)).toMatchObject({ total: 1, filas: [{ unidad_id: UNIDAD, numero: "504", residentes: [{ nombre: "José Núñez" }] }] });
    expect(r.content).not.toContain("rut");
    expect(sinTildes(" Ñuñoa ")).toBe("nunoa");
  });
  it("calcula la deuda igual que la página", async () => {
    const cobro = (id: string, vencimiento: string, total_mes: number) => ({ id, unidad_id: UNIDAD, gasto_comun: total_mes, fondo_reserva: 0, interes: 0, total_mes, vencimiento, periodos: { mes: "2020-01-01" } });
    const r = await usar("estado_de_cuenta", { unidad_id: UNIDAD }, {
      unidades: [{ numero: "504", edificios: { nombre: "Los Aromos" }, personas: [] }],
      cobros: [cobro("a", "2020-02-10", 50_000), cobro("b", "2020-03-10", 60_000)],
      pagos: [{ id: "p", fecha: "2020-02-01", monto: 50_000, medio: "efectivo", nota: null, creado_en: "" }],
    });
    expect(JSON.parse(r.content as string)).toMatchObject({ saldo: 60_000, deuda_vencida: 60_000 });
  });
  it("el aviso queda como borrador y no acepta unidades que no existen", async () => {
    const aviso = { edificio_id: EDIFICIO, asunto: "Corte de agua", texto: "El lunes no habrá agua." };
    const bien = await usar("preparar_aviso", { ...aviso, unidades: ["504"] }, { edificios, unidades });
    expect(bien.borradores).toEqual([{ tipo: "aviso", detalle: "Los Aromos", ruta: `/edificios/${EDIFICIO}/envios/aviso`, campos: { asunto: aviso.asunto, texto: aviso.texto, unidades: "504" } }]);
    const mal = await usar("preparar_aviso", { ...aviso, unidades: ["999"] }, { edificios, unidades });
    expect(mal).toMatchObject({ is_error: true, borradores: [] });
    expect(mal.content).toContain("999");
  });
  const unidad = { id: UNIDAD, numero: "504", edificio_id: EDIFICIO, edificios: { nombre: "Los Aromos" }, personas: [{ nombre: "José Núñez" }] };
  const pago = { unidad_id: UNIDAD, monto: 85_000, fecha: "2026-01-05" };
  it("el pago queda como tarjeta con su foto, sin guardarse", async () => {
    const r = await usar("preparar_pago", { ...pago, adjunto_id: "foto1" }, { unidades: [unidad] });
    expect(r.borradores).toEqual([{
      tipo: "pago", detalle: "Los Aromos · unidad 504 · José Núñez", ruta: `/edificios/${EDIFICIO}/pagos/${UNIDAD}`, adjunto: "foto1",
      campos: { edificio_id: EDIFICIO, unidad_id: UNIDAD, monto: "85000", fecha: "2026-01-05", medio: "transferencia", nota: "" },
    }]);
    expect(r.content).toContain("no está guardado");
  });
  it("advierte si el pago parece repetido", async () => {
    const r = await usar("preparar_pago", pago, { unidades: [unidad], pagos: [{ id: "p", fecha: "2026-01-04", monto: 85_000 }] });
    expect(r.borradores[0].advertencia).toContain("Ya hay un pago de $85.000");
    expect(r.content).toContain("Ya hay un pago");
  });
  it("rechaza pagos con fecha futura, sin monto o con una foto inexistente", async () => {
    for (const malo of [{ fecha: "2999-01-01" }, { monto: 0 }, { monto: 85000.5 }, { adjunto_id: "otra" }])
      expect(await usar("preparar_pago", { ...pago, ...malo }, { unidades: [unidad] })).toMatchObject({ is_error: true, borradores: [] });
  });
  it("el gasto no entra en un mes ya emitido y advierte si se repite el monto", async () => {
    const gasto = { edificio_id: EDIFICIO, descripcion: "Luz", monto: 120_000, categoria: "consumos", mes: "2026-01" };
    const periodo = { id: "x", estado: "borrador", gastos: [{ monto: 120_000, descripcion: "Enel enero" }] };
    expect((await usar("preparar_gasto", gasto, { edificios })).borradores[0]).toMatchObject({ tipo: "gasto", detalle: "Los Aromos", campos: { mes: "2026-01", monto: "120000" } });
    expect((await usar("preparar_gasto", gasto, { edificios, periodos: [periodo] })).borradores[0].advertencia).toContain("Enel enero");
    const emitido = await usar("preparar_gasto", gasto, { edificios, periodos: [{ ...periodo, estado: "emitido" }] });
    expect(emitido).toMatchObject({ is_error: true, borradores: [] });
    expect(emitido.content).toContain("ya se emitieron");
  });
  it("la mantención realizada no puede ser anterior a la última", async () => {
    const m = { id: UNIDAD, edificio_id: EDIFICIO, equipo: "Ascensor", ultima_fecha: "2026-01-10", edificios: { nombre: "Los Aromos" } };
    expect((await usar("preparar_mantencion_realizada", { mantencion_id: UNIDAD, fecha: "2026-01-05" }, { mantenciones: [m] })).is_error).toBe(true);
    const bien = await usar("preparar_mantencion_realizada", { mantencion_id: UNIDAD, fecha: "2026-02-05" }, { mantenciones: [m] });
    expect(bien.borradores[0].campos).toEqual({ edificio_id: EDIFICIO, mantencion_id: UNIDAD, fecha: "2026-02-05" });
    expect((await usar("preparar_mantencion", { edificio_id: EDIFICIO, equipo: "Bomba", frecuencia_meses: 6 }, { edificios })).is_error).toBe(true);
  });
  it("el WhatsApp usa el celular guardado y avisa si no hay", async () => {
    const con = await usar("preparar_whatsapp", { proveedor_id: UNIDAD, mensaje: "Hola" }, { proveedores: [{ nombre: "Ascensores SA", telefono: "9 8765 4321" }] });
    expect(con.borradores[0].campos).toEqual({ telefono: "56987654321", mensaje: "Hola" });
    const sin = await usar("preparar_whatsapp", { proveedor_id: UNIDAD, mensaje: "Hola" }, { proveedores: [{ nombre: "Ascensores SA", telefono: null }] });
    expect(sin.borradores[0].advertencia).toContain("no tiene un celular");
    expect((await usar("preparar_whatsapp", { mensaje: "Hola a todos" }, {})).borradores[0].campos.telefono).toBe("");
  });
  it("cada tarjeta muestra campos que la herramienta rellena", async () => {
    const r = await usar("preparar_reclamo", { edificio_id: EDIFICIO, titulo: "Filtración" }, { edificios });
    for (const c of DIRECTOS.reclamo.campos) expect(r.borradores[0].campos).toHaveProperty(c.nombre);
  });
  it("no prepara el acta de una asamblea que no ha ocurrido o está cancelada", async () => {
    const acta = { asamblea_id: UNIDAD, acta: "Se reunió la asamblea." };
    const fila = { id: UNIDAD, edificio_id: EDIFICIO, estado: "programada", fecha: "2999-01-01T00:00:00Z", edificios: { nombre: "Los Aromos" } };
    expect((await usar("preparar_acta", acta, { asambleas: [fila] })).is_error).toBe(true);
    expect((await usar("preparar_acta", acta, { asambleas: [{ ...fila, estado: "cancelada", fecha: "2020-01-01T00:00:00Z" }] })).is_error).toBe(true);
    const bien = await usar("preparar_acta", { ...acta, asistencia_pct: 62.5 }, { asambleas: [{ ...fila, fecha: "2020-01-01T00:00:00Z" }] });
    expect(bien.borradores[0].campos).toEqual({ acta: acta.acta, acuerdos: "", asistencia_pct: "62,5" });
    expect(Object.keys(BORRADORES.acta.vista)).toEqual(expect.arrayContaining(Object.keys(bien.borradores[0].campos)));
  });
  it("entrega el PDF completo a la IA y explica los formatos que no puede leer", async () => {
    const doc = { nombre: "Reglamento.pdf", mime_type: "application/pdf", storage_path: "x" };
    const r = await usar("leer_documento", { documento_id: UNIDAD }, { documentos: [doc] }, new Blob(["%PDF-prueba"]));
    expect(r.content).toMatchObject([{ type: "text" }, { type: "document", source: { media_type: "application/pdf", data: Buffer.from("%PDF-prueba").toString("base64") } }]);
    expect((await usar("leer_documento", { documento_id: UNIDAD }, { documentos: [{ ...doc, mime_type: "image/heic" }] })).content).toContain("HEIC");
  });
  it("una falla de la base no se muestra ni se inventa una respuesta", async () => {
    const silencio = vi.spyOn(console, "error").mockImplementation(() => {});
    const roto = { from: () => ({ select: () => { throw new Error("clave interna"); } }) } as unknown as SupabaseClient;
    const r = await ejecutarHerramienta("listar_edificios", {}, { supabase: roto, leidos: { bytes: 0 }, adjuntos: [], borrador: () => {} });
    expect(r.is_error).toBe(true);
    expect(r.content).not.toContain("clave interna");
    silencio.mockRestore();
  });
});
