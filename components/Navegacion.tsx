"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { supabaseNavegador } from "@/lib/supabase/client";

type EdificioNav = { id: string; nombre: string };

export default function Navegacion({ edificios }: { edificios: EdificioNav[] }) {
  const ruta = usePathname();
  const [abierto, setAbierto] = useState(false);
  const activo = (href: string) => (href === "/" ? ruta === "/" : ruta.startsWith(href)) ? "activo" : "";

  const salir = async () => {
    await supabaseNavegador().auth.signOut();
    // El chat y los borradores tienen datos de residentes: no se dejan en el computador.
    localStorage.removeItem("chat-historial");
    sessionStorage.clear();
    window.location.href = "/login";
  };

  const enlace = (href: string, texto: string) => (
    <Link href={href} className={activo(href)} onClick={() => setAbierto(false)}>
      {texto}
    </Link>
  );

  return (
    <>
      <div className="barra-movil">
        <button onClick={() => setAbierto((v) => !v)} aria-label="Menú">☰</button>
        <span>🏢 Administración</span>
      </div>
      {abierto && <div className="velo" onClick={() => setAbierto(false)} />}
      <nav className={`lateral ${abierto ? "abierto" : ""}`}>
        <div className="marca">🏢 Administración</div>
        {enlace("/", "🗓️ Hoy")}
        {enlace("/asistente", "💬 Asistente")}
        <h3>Edificios</h3>
        {edificios.map((e) => (
          <span key={e.id}>{enlace(`/edificios/${e.id}`, e.nombre)}</span>
        ))}
        <Link href="/edificios" className={ruta === "/edificios" ? "activo secundario" : "secundario"} onClick={() => setAbierto(false)}>
          {edificios.length ? "Ver todos / agregar" : "+ Agregar edificio"}
        </Link>
        <h3>Herramientas</h3>
        {enlace("/proveedores", "🔧 Proveedores")}
        {enlace("/calculadora", "🧮 Calculadora rápida")}
        {enlace("/ajustes", "⚙️ Ajustes")}
        <button className="salir" onClick={salir}>Cerrar sesión</button>
      </nav>
    </>
  );
}
