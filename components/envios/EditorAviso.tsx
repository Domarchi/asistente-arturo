"use client";

import { useRef, useState } from "react";
import { verAviso } from "@/app/(app)/edificios/[id]/envios/actions";
import PanelEnvio from "@/components/envios/PanelEnvio";
import RellenarBorrador from "@/components/RellenarBorrador";
import type { ConfigCorreo } from "@/lib/correo";
import type { Aviso, ListaEnvio } from "@/lib/envios";
import type { Resultado } from "@/lib/resultado";
import { useFormulario } from "@/lib/usar-formulario";

/** Primero se escribe el aviso y después se elige a quién va. */
export default function EditorAviso({ edificioId, correo }: { edificioId: string; correo: ConfigCorreo }) {
  const [listo, setListo] = useState<{ aviso: Aviso; lista: ListaEnvio } | null>(null);
  const [editando, setEditando] = useState(true);
  const anterior = useRef<Aviso | null>(null);

  const continuar = async (f: FormData): Promise<Resultado> => {
    const datos = {
      asunto: String(f.get("asunto")).trim(),
      texto: String(f.get("texto")).replace(/\r\n?/g, "\n").trim(),
      unidades: [...new Set(String(f.get("unidades")).split(/[,;\n]/).map((x) => x.trim()).filter(Boolean))],
    };
    // Si el mensaje no cambió, sigue siendo el mismo aviso y se recuerda quién ya lo recibió.
    const mismo = anterior.current?.asunto === datos.asunto && anterior.current.texto === datos.texto;
    const r = await verAviso(edificioId, { id: mismo ? anterior.current!.id : crypto.randomUUID(), ...datos });
    if ("error" in r) return { error: r.error };
    anterior.current = r.aviso;
    setListo(r);
    setEditando(false);
    return { ok: true };
  };
  const { estado, pendiente, onSubmit } = useFormulario(continuar);

  return (
    <>
      <form onSubmit={onSubmit} className="tarjeta formulario" hidden={!editando}>
        <RellenarBorrador tipo="aviso" />
        <div className="campos">
          <label className="ancho">
            Asunto
            <input name="asunto" required maxLength={150} placeholder="Ej: Corte de agua el lunes 11 de enero" />
          </label>
          <label className="ancho">
            Mensaje
            <textarea name="texto" rows={10} required maxLength={5000} />
          </label>
          <label className="ancho">
            Unidades (déjelo vacío para avisar a todo el edificio)
            <input name="unidades" placeholder="Ej: 101, 102, 504" />
          </label>
        </div>
        <p className="ayuda">El saludo con el nombre y su firma se agregan solos.</p>
        {estado.error && <p className="alerta">{estado.error}</p>}
        <div className="botones"><button className="primario" disabled={pendiente}>{pendiente ? "Preparando…" : "Elegir a quién enviar"}</button></div>
      </form>
      {listo && !editando && (
        <>
          <div className="tarjeta">
            <h3>{listo.aviso.asunto}</h3>
            <p className="texto-usuario">{listo.aviso.texto}</p>
            <div className="botones"><button onClick={() => setEditando(true)}>Cambiar el mensaje</button></div>
          </div>
          <PanelEnvio
            key={listo.aviso.id + listo.aviso.unidades.join()}
            tipo="aviso"
            origenId={edificioId}
            edificioId={edificioId}
            items={listo.lista.items}
            sinContacto={listo.lista.sinContacto}
            correo={correo}
            aviso={listo.aviso}
            alTerminar={async () => {
              const r = await verAviso(edificioId, listo.aviso);
              if (!("error" in r)) setListo(r);
            }}
          />
        </>
      )}
    </>
  );
}
