"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requerirUsuario } from "@/lib/supabase/server";
import { todas } from "@/lib/supabase/todas";
import { leerDecimal } from "@/lib/formato";
import { unidadesUnicas, type FilaImportacion } from "@/lib/planilla";
import type { Resultado } from "@/lib/resultado";
import { ROLES_PERSONA, TIPOS_UNIDAD } from "@/lib/tipos";

const porcentaje = (campo: string) =>
  z.number().min(0, `${campo} no puede ser negativo`).max(100, `${campo} no puede superar 100%`);

const texto = (v: FormDataEntryValue | null) => {
  const s = String(v ?? "").trim();
  return s === "" ? null : s;
};

const esquemaEdificio = z.object({
  nombre: z.string().min(1, "Falta el nombre del edificio"),
  direccion: z.string().nullable(),
  comuna: z.string().nullable(),
  rut: z.string().nullable(),
  datos_transferencia: z.string().nullable(),
  fondo_reserva_pct: porcentaje("El fondo de reserva"),
  interes_mora_pct: porcentaje("El interés por atraso"),
  dia_vencimiento: z.number().int().min(1, "El día de vencimiento debe estar entre 1 y 28").max(28, "El día de vencimiento debe estar entre 1 y 28"),
  recordar_morosos: z.boolean(),
  notas: z.string().nullable(),
});

function leerEdificio(f: FormData) {
  return esquemaEdificio.safeParse({
    nombre: texto(f.get("nombre")) ?? "",
    direccion: texto(f.get("direccion")),
    comuna: texto(f.get("comuna")),
    rut: texto(f.get("rut")),
    datos_transferencia: texto(f.get("datos_transferencia")),
    fondo_reserva_pct: leerDecimal(String(f.get("fondo_reserva_pct") ?? "5")),
    interes_mora_pct: leerDecimal(String(f.get("interes_mora_pct") ?? "0")),
    dia_vencimiento: Number(f.get("dia_vencimiento") ?? 10),
    recordar_morosos: f.get("recordar_morosos") === "on",
    notas: texto(f.get("notas")),
  });
}

const primerError = (e: z.ZodError) => e.issues[0]?.message ?? "Datos inválidos";

export async function crearEdificio(f: FormData): Promise<Resultado> {
  const { supabase } = await requerirUsuario();
  const datos = leerEdificio(f);
  if (!datos.success) return { error: primerError(datos.error) };
  const { data, error } = await supabase.from("edificios").insert(datos.data).select("id").single();
  if (error) return { error: "No se pudo guardar: " + error.message };
  revalidatePath("/", "layout");
  redirect(`/edificios/${data.id}`);
}

export async function actualizarEdificio(id: string, f: FormData): Promise<Resultado> {
  const { supabase } = await requerirUsuario();
  const datos = leerEdificio(f);
  if (!datos.success) return { error: primerError(datos.error) };
  const { error } = await supabase.from("edificios").update(datos.data).eq("id", id);
  if (error) return { error: "No se pudo guardar: " + error.message };
  revalidatePath("/", "layout");
  return { ok: true, mensaje: "Cambios guardados" };
}

export async function eliminarEdificio(id: string) {
  const { supabase } = await requerirUsuario();
  // Los archivos no se borran solos junto con el edificio: hay que quitarlos de la carpeta privada.
  const archivos = await todas<{ storage_path: string }>((d, h) =>
    supabase.from("documentos").select("storage_path").eq("edificio_id", id).order("id").range(d, h),
  );
  const { error } = await supabase.from("edificios").delete().eq("id", id);
  if (error) throw new Error(error.message);
  for (let i = 0; i < archivos.length; i += 100) {
    await supabase.storage.from("documentos").remove(archivos.slice(i, i + 100).map((a) => a.storage_path));
  }
  revalidatePath("/", "layout");
  redirect("/edificios");
}

// ───────────── Unidades ─────────────
const esquemaUnidad = z.object({
  numero: z.string().min(1, "Falta el número de la unidad"),
  tipo: z.enum(TIPOS_UNIDAD),
  alicuota: z.number().min(0, "La alícuota no puede ser negativa").max(100, "La alícuota no puede superar 100%"),
  notas: z.string().nullable(),
});

export async function guardarUnidad(edificioId: string, unidadId: string | null, f: FormData): Promise<Resultado> {
  const { supabase } = await requerirUsuario();
  const datos = esquemaUnidad.safeParse({
    numero: texto(f.get("numero")) ?? "",
    tipo: String(f.get("tipo") ?? "departamento"),
    alicuota: leerDecimal(String(f.get("alicuota") ?? "0")),
    notas: texto(f.get("notas")),
  });
  if (!datos.success) return { error: primerError(datos.error) };
  const q = unidadId
    ? supabase.from("unidades").update(datos.data).eq("id", unidadId)
    : supabase.from("unidades").insert({ ...datos.data, edificio_id: edificioId });
  const { error } = await q;
  if (error) {
    if (error.code === "23505") return { error: `Ya existe la unidad ${datos.data.numero} en este edificio` };
    return { error: "No se pudo guardar: " + error.message };
  }
  revalidatePath(`/edificios/${edificioId}`);
  return { ok: true };
}

export async function eliminarUnidad(edificioId: string, unidadId: string) {
  const { supabase } = await requerirUsuario();
  const { error } = await supabase.from("unidades").delete().eq("id", unidadId);
  if (error) throw new Error(error.message);
  revalidatePath(`/edificios/${edificioId}`);
}

// ───────────── Personas ─────────────
const esquemaPersona = z.object({
  nombre: z.string().min(1, "Falta el nombre"),
  rol: z.enum(ROLES_PERSONA),
  email: z.email("Correo inválido").nullable(),
  telefono: z.string().nullable(),
  rut: z.string().nullable(),
  recibe_cobro: z.boolean(),
});

export async function guardarPersona(
  edificioId: string,
  unidadId: string,
  personaId: string | null,
  f: FormData,
): Promise<Resultado> {
  const { supabase } = await requerirUsuario();
  const datos = esquemaPersona.safeParse({
    nombre: texto(f.get("nombre")) ?? "",
    rol: String(f.get("rol") ?? "propietario"),
    email: texto(f.get("email"))?.toLowerCase() ?? null,
    telefono: texto(f.get("telefono")),
    rut: texto(f.get("rut")),
    recibe_cobro: f.get("recibe_cobro") === "on",
  });
  if (!datos.success) return { error: primerError(datos.error) };
  const q = personaId
    ? supabase.from("personas").update(datos.data).eq("id", personaId)
    : supabase.from("personas").insert({ ...datos.data, unidad_id: unidadId });
  const { error } = await q;
  if (error) return { error: "No se pudo guardar: " + error.message };
  revalidatePath(`/edificios/${edificioId}`);
  return { ok: true };
}

export async function eliminarPersona(edificioId: string, personaId: string) {
  const { supabase } = await requerirUsuario();
  const { error } = await supabase.from("personas").delete().eq("id", personaId);
  if (error) throw new Error(error.message);
  revalidatePath(`/edificios/${edificioId}`);
}

// ───────────── Importación desde Excel ─────────────
/**
 * Crea o actualiza unidades por número y agrega el residente si no existe uno con el mismo nombre.
 * No borra nada de lo que ya está cargado.
 */
export async function importarUnidades(edificioId: string, filas: FilaImportacion[]): Promise<Resultado> {
  const { supabase } = await requerirUsuario();
  const limpias = filas
    .map((r) => ({ ...r, numero: String(r.numero ?? "").trim() }))
    .filter((r) => r.numero && Number.isFinite(r.alicuota) && r.alicuota >= 0);
  if (!limpias.length) return { error: "No se encontraron filas válidas (se necesita al menos número de unidad y alícuota)." };
  if (limpias.length > 2000) return { error: "Demasiadas filas (máximo 2000)." };

  const tipoValido = (t?: string) => {
    const x = (t ?? "").toLowerCase().trim().replace(/^depto?\.?$/, "departamento");
    return (TIPOS_UNIDAD as readonly string[]).includes(x) ? (x as (typeof TIPOS_UNIDAD)[number]) : "departamento";
  };

  // Una unidad puede venir en varias filas (propietario y arrendatario); la base solo la acepta una vez por carga.
  const { unidades: unicas } = unidadesUnicas(limpias);
  // Si la planilla no trae el tipo, se respeta el que ya tenía la unidad.
  const { data: previas, error: e0 } = await supabase.from("unidades").select("numero, tipo").eq("edificio_id", edificioId);
  if (e0) return { error: "No se pudieron leer las unidades: " + e0.message };
  const tipoPrevio = new Map(previas.map((u) => [u.numero as string, u.tipo as string]));

  const { data: unidades, error: e1 } = await supabase
    .from("unidades")
    .upsert(
      unicas.map((r) => ({ edificio_id: edificioId, numero: r.numero, tipo: r.tipo ? tipoValido(r.tipo) : (tipoPrevio.get(r.numero) ?? "departamento"), alicuota: r.alicuota })),
      { onConflict: "edificio_id,numero" },
    )
    .select("id, numero");
  if (e1) return { error: "No se pudieron guardar las unidades: " + e1.message };

  const idPorNumero = new Map(unidades!.map((u) => [u.numero as string, u.id as string]));
  const existentes = await todas<{ unidad_id: string; nombre: string }>((d, h) =>
    supabase.from("personas").select("unidad_id, nombre, unidades!inner(edificio_id)").eq("unidades.edificio_id", edificioId).order("id").range(d, h),
  );
  const yaEsta = new Set(existentes.map((p) => `${p.unidad_id}|${String(p.nombre).toLowerCase()}`));

  const personas = limpias
    .filter((r) => r.nombre?.trim())
    .map((r) => {
      const rol = (r.rol ?? "").toLowerCase().startsWith("arr") ? "arrendatario" : "propietario";
      const email = r.email?.trim().toLowerCase() || null;
      const emailValido = email && z.email().safeParse(email).success ? email : null;
      return {
        unidad_id: idPorNumero.get(r.numero)!,
        nombre: r.nombre!.trim(),
        rol,
        email: emailValido,
        telefono: r.telefono?.toString().trim() || null,
        rut: r.rut?.trim() || null,
      };
    })
    .filter((p) => {
      const clave = `${p.unidad_id}|${p.nombre.toLowerCase()}`;
      if (!p.unidad_id || yaEsta.has(clave)) return false;
      yaEsta.add(clave); // evita repetir a la misma persona dentro de la planilla
      return true;
    });

  if (personas.length) {
    const { error: e2 } = await supabase.from("personas").insert(personas);
    if (e2) return { error: "Las unidades se guardaron, pero no los residentes: " + e2.message };
  }
  const correosMalos = limpias.filter((r) => r.email?.trim() && !z.email().safeParse(r.email.trim().toLowerCase()).success);
  const avisoCorreos = correosMalos.length ? ` Correos con error, no guardados: ${correosMalos.map((r) => r.numero).join(", ")}.` : "";
  revalidatePath(`/edificios/${edificioId}`);
  return { ok: true, mensaje: `Listo: ${unicas.length} unidades y ${personas.length} residentes nuevos.${avisoCorreos}` };
}
