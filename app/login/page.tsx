"use client";

import { useState } from "react";
import { supabaseNavegador } from "@/lib/supabase/client";

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [cargando, setCargando] = useState(false);

  const entrar = async (e: React.FormEvent) => {
    e.preventDefault();
    setCargando(true);
    setError("");
    const { error } = await supabaseNavegador().auth.signInWithPassword({ email: email.trim(), password });
    if (error) {
      setError("Correo o contraseña incorrectos. Intente de nuevo.");
      setCargando(false);
    } else {
      window.location.href = "/";
    }
  };

  return (
    <div className="login">
      <form onSubmit={entrar}>
        <div className="logo">🏢</div>
        <h1>Asistente de Administración</h1>
        <label>
          Correo
          <input type="email" autoComplete="username" autoFocus value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label>
          Contraseña
          <input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        {error && <p className="alerta">{error}</p>}
        <button className="primario" disabled={cargando || !email || !password}>
          {cargando ? "Entrando…" : "Entrar"}
        </button>
      </form>
    </div>
  );
}
