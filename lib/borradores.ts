/** Borradores que prepara la IA. Viven solo en el navegador hasta que Arturo los revisa y confirma. */
import { CATEGORIAS_GASTO, MEDIOS_PAGO, NOMBRE_CATEGORIA, PRIORIDADES } from "@/lib/tipos";

/** Se abren en el formulario de su pantalla, ya relleno. */
export type TipoConPantalla = "aviso" | "respuesta" | "asamblea" | "acta";
/** Se revisan, corrigen y guardan en la misma tarjeta del chat. */
export type TipoDirecto = "pago" | "gasto" | "reclamo" | "mantencion" | "realizada";
export type TipoBorrador = TipoConPantalla | TipoDirecto | "whatsapp";

export type Borrador = {
  tipo: TipoBorrador;
  /** A qué corresponde: "Los Aromos · unidad 504". */
  detalle: string;
  /** Pantalla donde se ve o se completa. Vacía si no tiene. */
  ruta: string;
  /** Nombre del campo del formulario → valor. */
  campos: Record<string, string>;
  /** Foto o PDF del chat que se guarda junto con esto. */
  adjunto?: string;
  /** Algo que Arturo debe mirar antes de confirmar. */
  advertencia?: string;
  /** Lo que respondió la página cuando Arturo lo guardó. */
  listo?: string;
};

export const BORRADORES: Record<TipoConPantalla, { titulo: string; boton: string; vista: Record<string, string> }> = {
  aviso: { titulo: "Aviso a residentes", boton: "Revisar y elegir a quién enviar", vista: { asunto: "Asunto", texto: "Mensaje", unidades: "Solo para las unidades" } },
  respuesta: { titulo: "Respuesta a un reclamo", boton: "Revisar y guardar", vista: { respuesta: "Respuesta" } },
  asamblea: { titulo: "Asamblea", boton: "Revisar y guardar", vista: { tipo: "Tipo", fecha: "Fecha y hora", lugar: "Lugar", tabla: "Tabla" } },
  acta: { titulo: "Acta de asamblea", boton: "Revisar y guardar", vista: { asistencia_pct: "Asistencia (%)", acta: "Acta", acuerdos: "Acuerdos" } },
};

export type CampoDirecto = {
  nombre: string;
  titulo: string;
  clase?: "pesos" | "fecha" | "mes" | "numero" | "largo" | "casilla";
  opciones?: Record<string, string>;
  opcional?: boolean;
};
const opciones = (valores: readonly string[]) => Object.fromEntries(valores.map((v) => [v, v === "deposito" ? "depósito" : v]));

export const DIRECTOS: Record<TipoDirecto, { titulo: string; boton: string; archivo: string; ver: string; campos: CampoDirecto[] }> = {
  pago: {
    titulo: "Pago recibido", boton: "Registrar pago", archivo: "Comprobante", ver: "Ver pagos",
    campos: [
      { nombre: "monto", titulo: "Monto", clase: "pesos" },
      { nombre: "fecha", titulo: "Fecha del pago", clase: "fecha" },
      { nombre: "medio", titulo: "Medio", opciones: opciones(MEDIOS_PAGO) },
      { nombre: "nota", titulo: "Nota", opcional: true },
    ],
  },
  gasto: {
    titulo: "Gasto del edificio", boton: "Guardar gasto", archivo: "Boleta", ver: "Ver gastos",
    campos: [
      { nombre: "descripcion", titulo: "Descripción" },
      { nombre: "monto", titulo: "Monto", clase: "pesos" },
      { nombre: "categoria", titulo: "Categoría", opciones: NOMBRE_CATEGORIA satisfies Record<(typeof CATEGORIAS_GASTO)[number], string> },
      { nombre: "mes", titulo: "Mes en que se cobra", clase: "mes" },
    ],
  },
  reclamo: {
    titulo: "Reclamo nuevo", boton: "Registrar reclamo", archivo: "Foto", ver: "Ver reclamos",
    campos: [
      { nombre: "titulo", titulo: "De qué se trata" },
      { nombre: "prioridad", titulo: "Prioridad", opciones: opciones(PRIORIDADES) },
      { nombre: "descripcion", titulo: "Descripción", clase: "largo", opcional: true },
    ],
  },
  mantencion: {
    titulo: "Mantención nueva", boton: "Guardar mantención", archivo: "", ver: "Ver mantenciones",
    campos: [
      { nombre: "equipo", titulo: "Equipo o servicio" },
      { nombre: "frecuencia_meses", titulo: "Cada cuántos meses", clase: "numero" },
      { nombre: "ultima_fecha", titulo: "Última vez", clase: "fecha", opcional: true },
      { nombre: "proxima_fecha", titulo: "Próxima vez", clase: "fecha", opcional: true },
      { nombre: "obligatoria", titulo: "Es obligatoria por ley", clase: "casilla" },
      { nombre: "notas", titulo: "Notas", opcional: true },
    ],
  },
  realizada: {
    titulo: "Mantención realizada", boton: "Anotar como hecha", archivo: "Certificado", ver: "Ver mantenciones",
    campos: [{ nombre: "fecha", titulo: "Cuándo se hizo", clase: "fecha" }],
  },
};

export const esDirecto = (tipo: TipoBorrador): tipo is TipoDirecto => Object.hasOwn(DIRECTOS, tipo);
