import { createServerClient } from "@supabase/ssr";
import { createClient as createAdminClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";

const URL = () => process.env.NEXT_PUBLIC_SUPABASE_URL!;
const PUBLISHABLE = () => process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;

/** Cliente con la sesión de Arturo (respeta RLS). Usar en Server Components, Server Actions y rutas. */
export async function supabaseServidor() {
  const cookieStore = await cookies();
  return createServerClient(URL(), PUBLISHABLE(), {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (lista) => {
        try {
          lista.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Desde un Server Component no se pueden escribir cookies; el proxy refresca la sesión.
        }
      },
    },
  });
}

/** Cliente con permisos totales, SOLO para tareas sin usuario (cron). Nunca exponer al navegador. */
export function supabaseAdmin() {
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!secret || secret.includes("...")) throw new Error("Falta SUPABASE_SECRET_KEY");
  return createAdminClient(URL(), secret, { auth: { persistSession: false } });
}

/** Devuelve el usuario con sesión o lanza error (para Server Actions). */
export async function requerirUsuario() {
  const supabase = await supabaseServidor();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) throw new Error("Sesión expirada. Vuelva a ingresar.");
  return { supabase, user: data.user };
}
