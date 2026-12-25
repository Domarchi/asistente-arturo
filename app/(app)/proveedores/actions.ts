"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { campo, primerError } from "@/lib/formulario";
import type { Resultado } from "@/lib/resultado";
import { requerirUsuario } from "@/lib/supabase/server";

const esquema = z.object({
  nombre: z.string("Falta el nombre del proveedor").max(200, "El nombre es demasiado largo"),
  rubro: z.string().max(200).nullable(),
  contacto: z.string().max(200).nullable(),
  email: z.email("El correo no es válido").nullable(),
  telefono: z.string().max(50).nullable(),
  notas: z.string().max(1000, "Las notas son demasiado largas").nullable(),
});

export async function guardarProveedor(id: string | null, f: FormData): Promise<Resultado> {
  const { supabase } = await requerirUsuario();
  const datos = esquema.safeParse({
    nombre: campo(f, "nombre"),
    rubro: campo(f, "rubro"),
    contacto: campo(f, "contacto"),
    email: campo(f, "email")?.toLowerCase() ?? null,
    telefono: campo(f, "telefono"),
    notas: campo(f, "notas"),
  });
  if (!datos.success) return { error: primerError(datos.error) };
  const { error } = id ? await supabase.from("proveedores").update(datos.data).eq("id", id) : await supabase.from("proveedores").insert(datos.data);
  if (error) return { error: "No se pudo guardar: " + error.message };
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function eliminarProveedor(id: string): Promise<Resultado> {
  const { supabase } = await requerirUsuario();
  const { error } = await supabase.from("proveedores").delete().eq("id", id);
  if (error) return { error: "No se pudo eliminar: " + error.message };
  revalidatePath("/", "layout");
  return { ok: true };
}
