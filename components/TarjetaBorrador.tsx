"use client";

import Link from "next/link";
import { useState } from "react";
import { guardarGastoDelMes } from "@/app/(app)/edificios/[id]/gastos/actions";
import { guardarMantencion, marcarRealizada } from "@/app/(app)/edificios/[id]/mantenciones/actions";
import { registrarPago } from "@/app/(app)/edificios/[id]/pagos/actions";
import { guardarReclamo } from "@/app/(app)/edificios/[id]/reclamos/actions";
import { pasarBorrador } from "@/components/RellenarBorrador";
import { ACEPTA_ARCHIVOS, conArchivo } from "@/lib/archivos";
import { BORRADORES, DIRECTOS, esDirecto, type Borrador, type CampoDirecto, type TipoDirecto } from "@/lib/borradores";
import type { Adjunto } from "@/lib/chat";
import { hoyChile } from "@/lib/formato";
import type { Resultado } from "@/lib/resultado";
import { useFormulario } from "@/lib/usar-formulario";

type Props = {
  borrador: Borrador;
  /** La foto que la IA asoció a este borrador, si sigue en el chat. */
  adjunto?: Adjunto;
  /** La respuesta todavía se está escribiendo. */
  espera: boolean;
  alListo: (mensaje: string) => void;
};

/** Lo que preparó la IA dentro del chat. Nada se guarda ni se envía hasta que Arturo aprieta el botón. */
export default function TarjetaBorrador(p: Props) {
  if (p.borrador.tipo === "whatsapp") return <TarjetaWhatsApp {...p} />;
  if (esDirecto(p.borrador.tipo)) return <TarjetaDirecta {...p} tipo={p.borrador.tipo} />;
  const b = p.borrador;
  const { titulo, boton, vista } = BORRADORES[b.tipo as keyof typeof BORRADORES];
  return (
    <div className="recuadro borrador">
      <b>✨ {titulo}</b> <span className="ayuda">{b.detalle}</span>
      <dl>
        {Object.entries(vista).map(([campo, nombre]) =>
          b.campos[campo] ? (
            <div key={campo}>
              <dt>{nombre}</dt>
              <dd className="texto-usuario">{campo === "fecha" ? b.campos[campo].replace("T", " a las ") : b.campos[campo]}</dd>
            </div>
          ) : null,
        )}
      </dl>
      <Link className="boton primario" href={b.ruta} onClick={() => pasarBorrador(b)}>{boton}</Link>
      <span className="ayuda"> Todavía no se guardó ni se envió.</span>
    </div>
  );
}

const GUARDAR: Record<TipoDirecto, (c: Record<string, string>, f: FormData) => Promise<Resultado>> = {
  pago: (c, f) => registrarPago(c.edificio_id, f),
  gasto: (c, f) => guardarGastoDelMes(c.edificio_id, f),
  reclamo: (c, f) => guardarReclamo(c.edificio_id, null, f),
  mantencion: (c, f) => guardarMantencion(c.edificio_id, null, f),
  realizada: (c, f) => marcarRealizada(c.edificio_id, c.mantencion_id, f),
};

function comoArchivo({ name, mediaType, data }: Adjunto): File {
  const bytes = Uint8Array.from(atob(data), (x) => x.charCodeAt(0));
  // Las fotos se convierten a JPG al adjuntarlas: el nombre debe calzar.
  return new File([bytes], mediaType === "image/jpeg" ? name.replace(/\.[^.]+$/, "") + ".jpg" : name, { type: mediaType });
}

/** Formulario corto y ya relleno: se corrige ahí mismo y se guarda con un botón. */
function TarjetaDirecta({ borrador: b, tipo, adjunto, espera, alListo }: Props & { tipo: TipoDirecto }) {
  const d = DIRECTOS[tipo];
  const [conFoto, setConFoto] = useState(true);
  const usarFoto = !!adjunto && conFoto;
  const guardar = conArchivo(b.campos.edificio_id, (f) => GUARDAR[tipo](b.campos, f));
  const { estado, pendiente, onSubmit } = useFormulario(async (f) => {
    // Los datos que no se muestran (qué unidad, qué proveedor) van tal como los preparó la IA.
    for (const [k, v] of Object.entries(b.campos)) if (!d.campos.some((c) => c.nombre === k)) f.set(k, v);
    if (usarFoto) f.set("archivo", comoArchivo(adjunto));
    const r = await guardar(f);
    if (r.ok) alListo(r.mensaje ?? `Guardado: ${d.titulo.toLowerCase()}`);
    return r;
  });

  if (b.listo)
    return (
      <div className="recuadro borrador">
        <p className="exito">✓ {b.listo}</p>
        <span className="ayuda">{b.detalle}</span> <Link className="boton chico" href={b.ruta}>{d.ver}</Link>
      </div>
    );
  return (
    <form className="recuadro borrador formulario" onSubmit={onSubmit}>
      <b>✨ {d.titulo}</b> <span className="ayuda">{b.detalle}</span>
      {b.advertencia && <p className="aviso-prueba">⚠️ {b.advertencia}</p>}
      <div className="campos">
        {d.campos.map((c) => <Campo key={c.nombre} campo={c} valor={b.campos[c.nombre] ?? ""} />)}
        {d.archivo &&
          (usarFoto ? (
            <div className="ancho ayuda">📎 Se guarda con “{adjunto.name}” <button type="button" className="chico" onClick={() => setConFoto(false)}>Quitar</button></div>
          ) : (
            <label className="ancho">
              {d.archivo} (opcional){b.adjunto && !adjunto && ". La foto ya no está en esta pantalla: elíjala de nuevo si quiere guardarla"}
              <input type="file" name="archivo" accept={ACEPTA_ARCHIVOS} />
            </label>
          ))}
      </div>
      {estado.error && <p className="alerta">{estado.error}</p>}
      <div className="botones">
        <button className="primario" disabled={pendiente || espera}>{pendiente ? "Guardando…" : d.boton}</button>
        <span className="ayuda">Todavía no está guardado.</span>
      </div>
    </form>
  );
}

function Campo({ campo: c, valor }: { campo: CampoDirecto; valor: string }) {
  if (c.clase === "casilla")
    return <label className="ancho check"><input type="checkbox" name={c.nombre} defaultChecked={!!valor} /> {c.titulo}</label>;
  const comun = { name: c.nombre, required: !c.opcional };
  return (
    <label className={c.clase === "largo" ? "ancho" : undefined}>
      {c.titulo}{c.opcional && " (opcional)"}
      {c.opciones ? (
        <select {...comun} defaultValue={valor}>
          {Object.entries(c.opciones).map(([v, texto]) => <option key={v} value={v}>{texto}</option>)}
        </select>
      ) : c.clase === "largo" ? (
        <textarea {...comun} rows={4} defaultValue={valor} />
      ) : c.clase === "pesos" ? (
        <input {...comun} inputMode="numeric" defaultValue={Number(valor).toLocaleString("es-CL")} />
      ) : (
        <input
          {...comun}
          type={c.clase === "fecha" ? "date" : c.clase === "mes" ? "month" : c.clase === "numero" ? "number" : "text"}
          max={c.clase === "fecha" && c.nombre !== "proxima_fecha" ? hoyChile() : undefined}
          defaultValue={valor}
        />
      )}
    </label>
  );
}

function TarjetaWhatsApp({ borrador: b }: Props) {
  const [mensaje, setMensaje] = useState(b.campos.mensaje);
  return (
    <div className="recuadro borrador formulario">
      <b>✨ Mensaje de WhatsApp</b> <span className="ayuda">{b.detalle}</span>
      {b.advertencia && <p className="aviso-prueba">⚠️ {b.advertencia}</p>}
      <textarea aria-label="Mensaje" className="separado" rows={Math.min(14, mensaje.split("\n").length + 3)} value={mensaje} onChange={(e) => setMensaje(e.target.value)} />
      <div className="botones">
        <a className="boton primario" href={`https://wa.me/${b.campos.telefono}?text=${encodeURIComponent(mensaje)}`} target="_blank" rel="noreferrer">Abrir WhatsApp</a>
        <span className="ayuda">Se abre con el mensaje escrito; usted aprieta enviar.</span>
      </div>
    </div>
  );
}
