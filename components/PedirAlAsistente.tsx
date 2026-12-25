"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { TAREAS } from "@/lib/atajos";

/** Entrada al asistente desde la pantalla "Hoy". El texto pasa por la sesión del navegador, no por la dirección de la página. */
export default function PedirAlAsistente() {
  const router = useRouter();
  const [texto, setTexto] = useState("");
  const abrir = (clave: "pregunta-para-chat" | "texto-para-chat", valor: string) => {
    sessionStorage.setItem(clave, valor);
    router.push("/asistente");
  };

  return (
    <section className="tarjeta">
      <h2 className="titulo-edificio">💬 ¿En qué le ayudo?</h2>
      <form
        className="pedir"
        onSubmit={(e) => {
          e.preventDefault();
          if (texto.trim()) abrir("pregunta-para-chat", texto.trim());
        }}
      >
        <input value={texto} onChange={(e) => setTexto(e.target.value)} aria-label="Escriba lo que necesita" placeholder="Ej: el 504 pagó 85.000 hoy por transferencia" />
        <button className="primario" disabled={!texto.trim()}>Pedir</button>
      </form>
      <div className="tareas">
        {TAREAS.map((t) => (
          <button key={t.titulo} onClick={() => abrir(t.texto.includes("[") ? "texto-para-chat" : "pregunta-para-chat", t.texto)}><b>{t.titulo}</b><span className="ayuda">{t.ayuda}</span></button>
        ))}
      </div>
    </section>
  );
}
