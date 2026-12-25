/** Prepara la lista de avisos por enviar. La usan la pantalla (vista previa) y la acción que envía. */
import type { SupabaseClient } from "@supabase/supabase-js";
import { cargarCuentas, cargarUnidades, fechaChile, type UnidadCuenta } from "@/lib/cuentas";
import { diasEntre, estadoCuenta } from "@/lib/finanzas";
import { enlaceWhatsApp, hoyChile } from "@/lib/formato";
import { mensajeAviso, mensajeCobranza, mensajeCobro, mensajeConvocatoria, mensajeReclamo, type Mensaje } from "@/lib/mensajes";
import { todas } from "@/lib/supabase/todas";
import { MES_DEUDA_INICIAL, type Asamblea, type Edificio, type Envio, type Periodo } from "@/lib/tipos";

export type TipoEnvio = "cobro" | "cobranza" | "convocatoria" | "reclamo" | "aviso";
/** No se propone repetir una carta de cobranza antes de este plazo. */
export const DIAS_ENTRE_CARTAS = 15;

export type ItemEnvio = {
  /** Identifica al aviso y a la persona: "<referencia>:<persona>". */
  clave: string;
  referencia_id: string;
  unidad_id: string;
  unidad: string;
  persona_id: string;
  persona: string;
  email: string | null;
  telefono: string | null;
  /** Monto que dice el mensaje, si tiene. */
  monto: number | null;
  asunto: string;
  /** Al enviar se compara con el actual, por si algo cambió desde la vista previa. */
  texto: string;
  enlaceWhatsApp: string | null;
  /** Dirección del PDF adjunto, si lleva. */
  pdf: string | null;
  ultimoCorreo: string | null;
  ultimoWhatsApp: string | null;
  /** Viene marcado para enviar. */
  sugerido: boolean;
  nota: string | null;
};

export type ListaEnvio = { edificioId: string; items: ItemEnvio[]; sinContacto: string[] };

/** Último envío exitoso a cada persona por cada aviso, separado por canal. */
async function ultimosEnvios(supabase: SupabaseClient, edificioId: string, tipo: TipoEnvio) {
  const envios = await todas<Envio>((d, h) =>
    supabase.from("envios").select("*").eq("edificio_id", edificioId).eq("tipo", tipo).neq("estado", "error").order("creado_en").order("id").range(d, h),
  );
  return new Map(envios.map((x) => [`${x.canal}:${x.referencia_id}:${x.persona_id}`, fechaChile(x.creado_en)]));
}

type PersonaCuenta = UnidadCuenta["personas"][number];
const recibenCobro = (u: UnidadCuenta) => ({ ...u, personas: u.personas.filter((p) => p.recibe_cobro) });

function armarItems(
  u: { id: string; numero: string; personas: PersonaCuenta[] },
  previos: Map<string, string>,
  d: { referencia: string; monto: number | null; pdf: string | null; mensaje: (persona: string) => Mensaje; sugerir: (ultimoCorreo: string | null) => boolean; nota: string | null },
): ItemEnvio[] {
  return u.personas
    .filter((p) => p.email || p.telefono)
    .map((p) => {
      const m = d.mensaje(p.nombre);
      const clave = `${d.referencia}:${p.id}`;
      const ultimoCorreo = previos.get(`correo:${clave}`) ?? null;
      return {
        clave,
        referencia_id: d.referencia,
        unidad_id: u.id,
        unidad: u.numero,
        persona_id: p.id,
        persona: p.nombre,
        email: p.email,
        telefono: p.telefono,
        monto: d.monto,
        asunto: m.asunto,
        texto: m.texto,
        enlaceWhatsApp: enlaceWhatsApp(p.telefono, m.whatsapp),
        pdf: d.pdf,
        ultimoCorreo,
        ultimoWhatsApp: previos.get(`whatsapp:${clave}`) ?? null,
        sugerido: !!p.email && d.sugerir(ultimoCorreo),
        nota: d.nota,
      };
    });
}

async function datosComunes(supabase: SupabaseClient, edificioId: string, tipo: TipoEnvio) {
  const [cuentas, edificio, ajustes, previos] = await Promise.all([
    cargarCuentas(supabase, edificioId),
    supabase.from("edificios").select("*").eq("id", edificioId).single(),
    supabase.from("ajustes").select("firma").single(),
    ultimosEnvios(supabase, edificioId, tipo),
  ]);
  if (edificio.error) throw new Error(edificio.error.message);
  if (ajustes.error) throw new Error(ajustes.error.message);
  const e = edificio.data as Edificio;
  return { cuentas, previos, comun: { edificio: e.nombre, datosTransferencia: e.datos_transferencia, firma: ajustes.data.firma as string } };
}

/** Avisos de cobro de un mes emitido. */
export async function prepararCobros(supabase: SupabaseClient, periodoId: string): Promise<ListaEnvio | null> {
  const { data } = await supabase.from("periodos").select("*").eq("id", periodoId).eq("estado", "emitido").neq("mes", MES_DEUDA_INICIAL).maybeSingle();
  if (!data) return null;
  const periodo = data as Periodo;
  const { cuentas, previos, comun } = await datosComunes(supabase, periodo.edificio_id, "cobro");
  const hoy = hoyChile();
  const items: ItemEnvio[] = [];
  const sinContacto: string[] = [];
  for (const u of cuentas.unidades) {
    const cobros = cuentas.cobros.get(u.id) ?? [];
    const c = cobros.find((x) => x.periodo_id === periodo.id);
    if (!c) continue;
    const pagado = estadoCuenta(cobros, cuentas.pagos.get(u.id) ?? [], hoy).pendiente.get(c.id) === 0;
    const nuevos = armarItems(recibenCobro(u), previos, {
      referencia: c.id,
      monto: c.saldo_anterior + c.total_mes,
      pdf: `/api/pdf/cobro?id=${c.id}`,
      mensaje: (persona) =>
        mensajeCobro({ ...comun, unidad: u.numero, persona, mes: periodo.mes, vencimiento: c.vencimiento, totalMes: c.total_mes, saldoAnterior: c.saldo_anterior }),
      sugerir: (ultimo) => !ultimo && !pagado,
      nota: pagado ? "Ya está pagado" : null,
    });
    if (nuevos.length) items.push(...nuevos);
    else sinContacto.push(u.numero);
  }
  return { edificioId: periodo.edificio_id, items, sinContacto };
}

/** Cartas de cobranza para las unidades con deuda vencida a hoy. La referencia es la unidad. */
export async function prepararCobranza(supabase: SupabaseClient, edificioId: string): Promise<ListaEnvio> {
  const { cuentas, previos, comun } = await datosComunes(supabase, edificioId, "cobranza");
  const hoy = hoyChile();
  const items: ItemEnvio[] = [];
  const sinContacto: string[] = [];
  for (const u of cuentas.unidades) {
    const { vencida, diasAtraso } = estadoCuenta(cuentas.cobros.get(u.id) ?? [], cuentas.pagos.get(u.id) ?? [], hoy);
    if (vencida <= 0) continue;
    const nuevos = armarItems(recibenCobro(u), previos, {
      referencia: u.id,
      monto: vencida,
      pdf: `/api/pdf/cobranza?id=${u.id}`,
      mensaje: (persona) => mensajeCobranza({ ...comun, unidad: u.numero, persona, vencida, diasAtraso, hoy }),
      sugerir: (ultimo) => !ultimo || diasEntre(ultimo, hoy) >= DIAS_ENTRE_CARTAS,
      nota: `${diasAtraso} ${diasAtraso === 1 ? "día" : "días"} de atraso`,
    });
    if (nuevos.length) items.push(...nuevos);
    else sinContacto.push(u.numero);
  }
  return { edificioId, items, sinContacto };
}

export type Convocado = { id: string; numero: string; propietario: boolean; persona: PersonaCuenta };

/** Une las unidades de una misma persona (departamento, bodega, estacionamiento…) para citarla una sola vez. */
export function agruparConvocados(unidades: UnidadCuenta[]): Convocado[] {
  const grupos = new Map<string, Convocado & { numeros: string[] }>();
  for (const u of unidades) {
    for (const p of u.personas) {
      if (!p.email && !p.telefono) continue;
      const contacto = p.email?.toLowerCase() ?? p.telefono!.replace(/\D/g, "").slice(-8);
      const g = grupos.get(contacto);
      if (!g) grupos.set(contacto, { id: u.id, numero: u.numero, numeros: [u.numero], propietario: p.rol === "propietario", persona: p });
      else {
        if (!g.numeros.includes(u.numero)) g.numeros.push(u.numero);
        g.propietario ||= p.rol === "propietario";
        g.persona = { ...g.persona, telefono: g.persona.telefono ?? p.telefono };
      }
    }
  }
  return [...grupos.values()].map(({ numeros, ...g }) => ({ ...g, numero: numeros.join(", ") }));
}

/** Citación a una asamblea programada que todavía no ocurre. */
export async function prepararConvocatoria(supabase: SupabaseClient, asambleaId: string): Promise<ListaEnvio | null> {
  const { data } = await supabase.from("asambleas").select("*, edificios(nombre)").eq("id", asambleaId).eq("estado", "programada").maybeSingle();
  if (!data || new Date(data.fecha) <= new Date()) return null;
  const a = data as Asamblea & { edificios: { nombre: string } };
  const [unidades, ajustes, previos] = await Promise.all([
    cargarUnidades(supabase, a.edificio_id),
    supabase.from("ajustes").select("firma").single(),
    ultimosEnvios(supabase, a.edificio_id, "convocatoria"),
  ]);
  if (ajustes.error) throw new Error(ajustes.error.message);
  return {
    edificioId: a.edificio_id,
    sinContacto: unidades.filter((u) => !u.personas.some((p) => p.rol === "propietario" && (p.email || p.telefono))).map((u) => u.numero),
    items: agruparConvocados(unidades).flatMap((c) =>
      armarItems({ id: c.id, numero: c.numero, personas: [c.persona] }, previos, {
        referencia: a.id,
        monto: null,
        pdf: `/api/pdf/convocatoria?id=${a.id}`,
        mensaje: (persona) => mensajeConvocatoria({ edificio: a.edificios.nombre, unidad: c.numero, persona, firma: ajustes.data.firma, tipo: a.tipo, fecha: a.fecha, lugar: a.lugar, tabla: a.tabla }),
        sugerir: (ultimo) => !ultimo && c.propietario,
        nota: c.propietario ? null : `No es propietario (${c.persona.rol})`,
      }),
    ),
  };
}

/** Respuesta de un reclamo a los residentes de la unidad. */
export async function prepararReclamo(supabase: SupabaseClient, reclamoId: string): Promise<ListaEnvio | null> {
  const { data } = await supabase
    .from("reclamos")
    .select("edificio_id, titulo, respuesta, edificios(nombre), unidades(id, numero, personas(id, nombre, rol, email, telefono, recibe_cobro))")
    .eq("id", reclamoId)
    .maybeSingle();
  const r = data as unknown as { edificio_id: string; titulo: string; respuesta: string | null; edificios: { nombre: string }; unidades: UnidadCuenta | null } | null;
  if (!r?.respuesta || !r.unidades) return null;
  const { respuesta, unidades: u } = r;
  const [ajustes, previos] = await Promise.all([supabase.from("ajustes").select("firma").single(), ultimosEnvios(supabase, r.edificio_id, "reclamo")]);
  if (ajustes.error) throw new Error(ajustes.error.message);
  const items = armarItems(u, previos, {
    referencia: reclamoId,
    monto: null,
    pdf: null,
    mensaje: (persona) => mensajeReclamo({ edificio: r.edificios.nombre, unidad: u.numero, persona, firma: ajustes.data.firma, titulo: r.titulo, respuesta }),
    sugerir: (ultimo) => !ultimo,
    nota: null,
  });
  return { edificioId: r.edificio_id, items, sinContacto: items.length ? [] : [u.numero] };
}

/** Un aviso escrito por Arturo. No se guarda en la base: viaja con cada pedido y el servidor arma los mensajes. */
export type Aviso = {
  /** Identifica al aviso en el historial, para saber quién ya lo recibió. */
  id: string;
  asunto: string;
  texto: string;
  /** Números de unidad; vacío = todo el edificio. */
  unidades: string[];
};

const igual = (s: string) => s.trim().toLowerCase();

/** Aviso a los residentes de todo el edificio o de algunas unidades. A cada persona le llega una sola vez. */
export async function prepararAviso(supabase: SupabaseClient, edificioId: string, aviso: Aviso): Promise<ListaEnvio & { desconocidas: string[] }> {
  const [todasLasUnidades, edificio, ajustes, previos] = await Promise.all([
    cargarUnidades(supabase, edificioId),
    supabase.from("edificios").select("nombre").eq("id", edificioId).single(),
    supabase.from("ajustes").select("firma").single(),
    ultimosEnvios(supabase, edificioId, "aviso"),
  ]);
  if (edificio.error) throw new Error(edificio.error.message);
  if (ajustes.error) throw new Error(ajustes.error.message);
  const pedidas = new Set(aviso.unidades.map(igual));
  const unidades = pedidas.size ? todasLasUnidades.filter((u) => pedidas.has(igual(u.numero))) : todasLasUnidades;
  const existentes = new Set(todasLasUnidades.map((u) => igual(u.numero)));
  return {
    edificioId,
    desconocidas: aviso.unidades.filter((n) => !existentes.has(igual(n))),
    sinContacto: unidades.filter((u) => !u.personas.some((p) => p.email || p.telefono)).map((u) => u.numero),
    items: agruparConvocados(unidades).flatMap((c) =>
      armarItems({ id: c.id, numero: c.numero, personas: [c.persona] }, previos, {
        referencia: aviso.id,
        monto: null,
        pdf: null,
        mensaje: (persona) => mensajeAviso({ edificio: edificio.data.nombre, persona, firma: ajustes.data.firma, asunto: aviso.asunto, texto: aviso.texto }),
        sugerir: (ultimo) => !ultimo,
        nota: c.persona.rol,
      }),
    ),
  };
}
