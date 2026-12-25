"use client";

import { guardarAjustes } from "./actions";
import type { Ajustes } from "@/lib/tipos";
import { useFormulario } from "@/lib/usar-formulario";

export default function FormAjustes({ ajustes: a, conCorreo }: { ajustes: Ajustes; conCorreo: boolean }) {
  const { estado, pendiente, onSubmit } = useFormulario(guardarAjustes);
  return (
    <form onSubmit={onSubmit} className="formulario tarjeta">
      <div className="campos">
        <label>
          Su nombre
          <input name="nombre_administrador" defaultValue={a?.nombre_administrador} required />
        </label>
        <label>
          Firma de los comunicados
          <input name="firma" defaultValue={a?.firma} />
        </label>
        <label>
          Su correo{conCorreo && " (recibe el resumen diario y las copias)"}
          <input name="email_administrador" type="email" defaultValue={a?.email_administrador ?? ""} />
        </label>
        <label>
          Su teléfono
          <input name="telefono_administrador" type="tel" defaultValue={a?.telefono_administrador ?? ""} />
        </label>
        {conCorreo ? (
          <label className="ancho check">
            <input type="checkbox" name="correo_modo_prueba" defaultChecked={a?.correo_modo_prueba ?? true} />
            Modo prueba: todos los correos le llegan solo a usted (desactívelo cuando el dominio de correo esté listo)
          </label>
        ) : (
          <input type="hidden" name="correo_modo_prueba" value="on" />
        )}
      </div>
      {estado.error && <p className="alerta">{estado.error}</p>}
      {estado.mensaje && <p className="exito">✓ {estado.mensaje}</p>}
      <div className="botones"><button className="primario" disabled={pendiente}>{pendiente ? "Guardando…" : "Guardar"}</button></div>
    </form>
  );
}
