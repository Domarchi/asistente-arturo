import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { enviarCorreo, type ConfigCorreo } from "./correo";
import { mensajeCobranza, mensajeCobro, textoAHtml } from "./mensajes";

const comun = { edificio: "Los Aromos", unidad: "101", persona: "Ana", datosTransferencia: "Banco X", firma: "Arturo" };

describe("mensajes", () => {
  const cobro = { ...comun, mes: "2026-11-01", vencimiento: "2027-01-10", totalMes: 1000 };
  it("suma la deuda anterior y la muestra", () => {
    const m = mensajeCobro({ ...cobro, saldoAnterior: 500 });
    expect(m.texto).toContain("Deuda anterior: $500");
    expect(m.texto).toContain("Total a pagar: $1.500, hasta el 10-01-2027");
    expect(m.whatsapp).not.toContain("Adjuntamos");
  });
  it("si el saldo a favor alcanza, no pide pagar", () => {
    const m = mensajeCobro({ ...cobro, saldoAnterior: -5000 });
    expect(m.texto).toContain("Total a pagar: $0");
    expect(m.texto).not.toContain("Banco X");
  });
  it("la cobranza dice el monto y el atraso", () => {
    const m = mensajeCobranza({ ...comun, vencida: 2000, diasAtraso: 1, hoy: "2026-12-22" });
    expect(m.texto).toContain("vencidos por $2.000, con 1 día de atraso");
  });
  it("no arrastra saltos de línea de Windows en los datos bancarios", () => {
    expect(mensajeCobro({ ...cobro, saldoAnterior: 0, datosTransferencia: "Banco X\r\nCuenta 1" }).texto).toContain("Banco X\nCuenta 1");
  });
  it("los nombres no pueden meter código ni saltos en el asunto", () => {
    expect(textoAHtml("<b>&\nx")).toContain("<p>&lt;b&gt;&amp;<br>x</p>");
    expect(mensajeCobro({ ...cobro, saldoAnterior: 0, edificio: "A\r\nBcc: x@y.cl" }).asunto).not.toMatch(/[\r\n]/);
  });
});

describe("enviarCorreo", () => {
  const correo = { para: "ana@example.com", asunto: "Hola", texto: "x", clave: "k" };
  const prueba: ConfigCorreo = { activo: true, modoPrueba: true, emailAdmin: "arturo@example.com", problema: null };
  const responder = (...rs: [number, object][]) => {
    const f = vi.fn();
    rs.forEach(([status, cuerpo]) => f.mockResolvedValueOnce(new Response(JSON.stringify(cuerpo), { status, headers: { "content-type": "application/json" } })));
    vi.stubGlobal("fetch", f);
    return f;
  };
  const cuerpo = (f: ReturnType<typeof vi.fn>, i = 0) => JSON.parse(f.mock.calls[i][1].body);

  beforeEach(() => {
    vi.stubEnv("RESEND_API_KEY", "re_prueba");
    vi.stubEnv("CORREO_REMITENTE", "Adm <a@edificio.cl>");
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("en modo prueba nunca escribe al residente", async () => {
    const f = responder([200, { id: "1" }]);
    const r = await enviarCorreo(prueba, correo);
    expect(cuerpo(f).to).toBe("arturo@example.com");
    expect(cuerpo(f).subject).toContain("ana@example.com");
    expect(r).toMatchObject({ id: "1", destinatario: "arturo@example.com" });
  });
  it("si falta configurar algo, no intenta enviar", async () => {
    const f = responder();
    expect((await enviarCorreo({ ...prueba, problema: "Falta algo" }, correo)).detener).toBe(true);
    expect(f).not.toHaveBeenCalled();
  });
  it("reintenta los errores pasajeros con la misma clave", async () => {
    const f = responder([429, { name: "rate_limit_exceeded", message: "" }], [200, { id: "2" }]);
    expect((await enviarCorreo({ ...prueba, modoPrueba: false }, correo)).id).toBe("2");
    expect(cuerpo(f, 1).to).toBe("ana@example.com");
    expect(new Headers(f.mock.calls[0][1].headers).get("idempotency-key")).toBe(new Headers(f.mock.calls[1][1].headers).get("idempotency-key"));
  });
  it("se detiene al llegar al máximo diario y no reintenta", async () => {
    const f = responder([429, { name: "daily_quota_exceeded", message: "" }]);
    expect(await enviarCorreo(prueba, correo)).toMatchObject({ detener: true });
    expect(f).toHaveBeenCalledTimes(1);
  });
});
