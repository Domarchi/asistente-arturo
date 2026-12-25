/** Tipos de las filas de la base (reflejan supabase/migrations/0001_inicial.sql). */

export type Edificio = {
  id: string;
  nombre: string;
  direccion: string | null;
  comuna: string | null;
  rut: string | null;
  datos_transferencia: string | null;
  fondo_reserva_pct: number;
  interes_mora_pct: number;
  dia_vencimiento: number;
  recordar_morosos: boolean;
  notas: string | null;
  creado_en: string;
};

export const TIPOS_UNIDAD = ["departamento", "local", "oficina", "estacionamiento", "bodega", "otro"] as const;
export type TipoUnidad = (typeof TIPOS_UNIDAD)[number];

export type Unidad = {
  id: string;
  edificio_id: string;
  numero: string;
  tipo: TipoUnidad;
  alicuota: number;
  notas: string | null;
};

export const ROLES_PERSONA = ["propietario", "arrendatario", "otro"] as const;
export type RolPersona = (typeof ROLES_PERSONA)[number];

export type Persona = {
  id: string;
  unidad_id: string;
  nombre: string;
  rol: RolPersona;
  email: string | null;
  telefono: string | null;
  rut: string | null;
  recibe_cobro: boolean;
};

export type UnidadConPersonas = Unidad & { personas: Persona[] };

export type Proveedor = {
  id: string;
  nombre: string;
  rubro: string | null;
  contacto: string | null;
  email: string | null;
  telefono: string | null;
  notas: string | null;
};

export const TIPOS_DOCUMENTO = ["reglamento", "acta", "boleta", "cotizacion", "contrato", "comprobante", "certificado", "foto", "otro"] as const;
export type TipoDocumento = (typeof TIPOS_DOCUMENTO)[number];
export const NOMBRE_DOCUMENTO: Record<TipoDocumento, string> = {
  reglamento: "Reglamento",
  acta: "Acta",
  boleta: "Boleta o factura",
  cotizacion: "Cotización",
  contrato: "Contrato",
  comprobante: "Comprobante de pago",
  certificado: "Certificado",
  foto: "Foto",
  otro: "Otro",
};

export type Documento = {
  id: string;
  edificio_id: string | null;
  tipo: TipoDocumento;
  nombre: string;
  mime_type: string | null;
  fecha: string;
  creado_en: string;
};

export const PRIORIDADES = ["baja", "normal", "alta", "urgente"] as const;
export const NOMBRE_ESTADO_RECLAMO = { abierto: "Abierto", en_curso: "En curso", resuelto: "Resuelto" } as const;
export const ESTADOS_RECLAMO = ["abierto", "en_curso", "resuelto"] as const;

export type Reclamo = {
  id: string;
  edificio_id: string;
  unidad_id: string | null;
  titulo: string;
  descripcion: string | null;
  estado: (typeof ESTADOS_RECLAMO)[number];
  prioridad: (typeof PRIORIDADES)[number];
  respuesta: string | null;
  resuelto_en: string | null;
  creado_en: string;
};

export type Mantencion = {
  id: string;
  edificio_id: string;
  equipo: string;
  proveedor_id: string | null;
  frecuencia_meses: number;
  ultima_fecha: string | null;
  proxima_fecha: string;
  obligatoria: boolean;
  notas: string | null;
};

export type Asamblea = {
  id: string;
  edificio_id: string;
  tipo: "ordinaria" | "extraordinaria";
  fecha: string; // instante
  lugar: string | null;
  tabla: string | null;
  estado: "programada" | "realizada" | "cancelada";
  asistencia_pct: number | null;
  acta: string | null;
  acuerdos: string | null;
};

export type Periodo = {
  id: string;
  edificio_id: string;
  mes: string; // YYYY-MM-01
  estado: "borrador" | "emitido" | "cerrado";
  vencimiento: string | null;
  emitido_en: string | null;
};

/**
 * "Mes" reservado para las deudas anteriores al uso de la página: un período cerrado, con un cobro por unidad que debía.
 * Así entran en saldos, morosos e intereses como cualquier cobro. No se muestra en la lista de meses.
 */
export const MES_DEUDA_INICIAL = "2000-01-01";

export const CATEGORIAS_GASTO = [
  "remuneraciones",
  "consumos",
  "mantencion",
  "reparaciones",
  "aseo",
  "seguros",
  "administracion",
  "otros",
] as const;
export type CategoriaGasto = (typeof CATEGORIAS_GASTO)[number];
export const NOMBRE_CATEGORIA: Record<CategoriaGasto, string> = {
  remuneraciones: "Remuneraciones",
  consumos: "Consumos (luz, agua, gas)",
  mantencion: "Mantención",
  reparaciones: "Reparaciones",
  aseo: "Aseo",
  seguros: "Seguros",
  administracion: "Administración",
  otros: "Otros",
};

export type Gasto = {
  id: string;
  periodo_id: string;
  categoria: CategoriaGasto;
  descripcion: string;
  monto: number;
  proveedor_id: string | null;
  documento_id: string | null;
};

export type Cobro = {
  id: string;
  periodo_id: string;
  unidad_id: string;
  gasto_comun: number;
  fondo_reserva: number;
  saldo_anterior: number;
  interes: number;
  total_mes: number;
  vencimiento: string;
};

export const MEDIOS_PAGO = ["transferencia", "efectivo", "cheque", "deposito", "otro"] as const;

export type Pago = {
  id: string;
  unidad_id: string;
  fecha: string;
  monto: number;
  medio: (typeof MEDIOS_PAGO)[number];
  comprobante_id: string | null;
  nota: string | null;
  creado_en: string;
};

export type Envio = {
  id: string;
  canal: "correo" | "whatsapp";
  tipo: string; // cobro, cobranza, prueba…
  edificio_id: string | null;
  unidad_id: string | null;
  persona_id: string | null;
  destinatario: string;
  asunto: string | null;
  estado: "enviado" | "error" | "abierto_whatsapp";
  error: string | null;
  referencia_id: string | null;
  creado_en: string;
};

export type SaldoUnidad = {
  unidad_id: string;
  edificio_id: string;
  numero: string;
  alicuota: number;
  total_cobrado: number;
  total_pagado: number;
  saldo: number;
};

export type Ajustes = {
  nombre_administrador: string;
  firma: string;
  email_administrador: string | null;
  telefono_administrador: string | null;
  correo_modo_prueba: boolean;
};
