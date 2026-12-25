/** Textos que reciben los residentes. Funciones puras: lo que se ve en la vista previa es lo que se envía. */
import { fechaHoraLarga } from "./fechas";
import { clp, fecha, nombreMes } from "./formato";

export type Mensaje = { asunto: string; texto: string; whatsapp: string };

type Comun = { edificio: string; unidad: string; persona: string; datosTransferencia: string | null; firma: string };

const parrafos = (...p: (string | false | null | undefined)[]) => p.filter(Boolean).join("\n\n");
// Los cuadros de texto del navegador guardan los saltos de línea como \r\n.
const transferencia = (datos: string | null) => datos?.trim() && `Datos para transferir:\n${datos.trim().replace(/\r\n?/g, "\n")}`;
const enUnaLinea = (s: string) => s.replace(/\s+/g, " ").trim();

export function mensajeCobro(d: Comun & { mes: string; vencimiento: string; totalMes: number; saldoAnterior: number }): Mensaje {
  const aPagar = d.saldoAnterior + d.totalMes;
  const detalle = [
    `Gasto común de ${nombreMes(d.mes)}: ${clp(d.totalMes)}`,
    d.saldoAnterior > 0 && `Deuda anterior: ${clp(d.saldoAnterior)}`,
    d.saldoAnterior < 0 && `Saldo a su favor: ${clp(-d.saldoAnterior)}`,
    aPagar > 0 ? `Total a pagar: ${clp(aPagar)}, hasta el ${fecha(d.vencimiento)}` : "Total a pagar: $0. Su saldo a favor cubre este mes.",
  ]
    .filter(Boolean)
    .join("\n");
  const cuerpo = (cierre: string | false) =>
    parrafos(
      `Hola ${d.persona}:`,
      `Le escribe la administración de ${d.edificio} por los gastos comunes de la unidad ${d.unidad}.`,
      detalle,
      aPagar > 0 && transferencia(d.datosTransferencia),
      cierre,
      aPagar > 0 && "Si ya pagó, no considere este mensaje.",
      d.firma,
    );
  return {
    asunto: enUnaLinea(`Gastos comunes de ${nombreMes(d.mes)} - Unidad ${d.unidad} - ${d.edificio}`),
    texto: cuerpo("Adjuntamos el detalle en PDF."),
    whatsapp: cuerpo(false),
  };
}

export function mensajeCobranza(d: Comun & { vencida: number; diasAtraso: number; hoy: string }): Mensaje {
  const dias = `${d.diasAtraso} ${d.diasAtraso === 1 ? "día" : "días"}`;
  const cuerpo = (cierre: string | false) =>
    parrafos(
      `Hola ${d.persona}:`,
      `Le escribe la administración de ${d.edificio}. Al ${fecha(d.hoy)}, la unidad ${d.unidad} tiene gastos comunes vencidos por ${clp(d.vencida)}, con ${dias} de atraso.`,
      "Le pedimos regularizar el pago a la brevedad. Si necesita acordar una forma de pago, responda este mensaje y lo conversamos.",
      transferencia(d.datosTransferencia),
      cierre,
      "Si ya pagó, por favor envíenos el comprobante.",
      d.firma,
    );
  return {
    asunto: enUnaLinea(`Gastos comunes pendientes - Unidad ${d.unidad} - ${d.edificio}`),
    texto: cuerpo("Adjuntamos la carta con el detalle de la deuda."),
    whatsapp: cuerpo(false),
  };
}

export function mensajeConvocatoria(
  d: Pick<Comun, "edificio" | "unidad" | "persona" | "firma"> & { tipo: string; fecha: string; lugar: string | null; tabla: string | null },
): Mensaje {
  const cuerpo = (cierre: string | false) =>
    parrafos(
      `Hola ${d.persona}:`,
      `La administración de ${d.edificio} cita a asamblea ${d.tipo} de copropietarios.`,
      [`Fecha: ${fechaHoraLarga(d.fecha)}`, d.lugar && `Lugar: ${d.lugar}`].filter(Boolean).join("\n"),
      d.tabla && `Tabla:\n${d.tabla}`,
      cierre,
      "Si no puede asistir, puede enviar a un representante.",
      d.firma,
    );
  return {
    asunto: enUnaLinea(`Citación a asamblea ${d.tipo} - ${d.edificio}`),
    texto: cuerpo("Adjuntamos la citación en PDF."),
    whatsapp: cuerpo(false),
  };
}

export function mensajeReclamo(d: Pick<Comun, "edificio" | "unidad" | "persona" | "firma"> & { titulo: string; respuesta: string }): Mensaje {
  const texto = parrafos(`Hola ${d.persona}:`, `Le escribe la administración de ${d.edificio} por su reclamo “${enUnaLinea(d.titulo)}” (unidad ${d.unidad}).`, d.respuesta, d.firma);
  return { asunto: enUnaLinea(`Respuesta a su reclamo: ${d.titulo} - ${d.edificio}`), texto, whatsapp: texto };
}

export function mensajeAviso(d: Pick<Comun, "edificio" | "persona" | "firma"> & { asunto: string; texto: string }): Mensaje {
  const texto = parrafos(`Hola ${d.persona}:`, d.texto, d.firma);
  return { asunto: enUnaLinea(`${d.asunto} - ${d.edificio}`), texto, whatsapp: texto };
}

const escapar = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// Recibe texto ya escapado, así que la dirección no puede cerrar el atributo.
const enlazar = (s: string) => s.replace(/https?:\/\/[^\s<]*[^\s<.,;:)]/g, (u) => `<a href="${u}">${u}</a>`);

export const textoAHtml = (texto: string) =>
  `<div style="font-family:Arial,sans-serif;font-size:16px;line-height:1.5;color:#1d2a30;max-width:600px">${texto
    .split("\n\n")
    .map((p) => `<p>${enlazar(escapar(p)).replace(/\n/g, "<br>")}</p>`)
    .join("")}</div>`;
