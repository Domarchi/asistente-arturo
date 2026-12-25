"use client";

import Link from "next/link";
import { useState } from "react";
import { anotarWhatsApp, enviarLote, refrescarEnvios } from "@/app/(app)/edificios/[id]/envios/actions";
import type { ConfigCorreo } from "@/lib/correo";
import type { Aviso, ItemEnvio, TipoEnvio } from "@/lib/envios";
import { clp, fecha } from "@/lib/formato";

const POR_LOTE = 5;
const MAXIMO_PRUEBA = 5;

const SIN_COBRO = "Sin nadie a quien avisar (falta un residente que reciba el cobro con correo o teléfono)";
const FALTA: Record<TipoEnvio, string> = {
  cobro: SIN_COBRO,
  cobranza: SIN_COBRO,
  convocatoria: "Unidades sin un propietario con correo o teléfono",
  reclamo: "Nadie en esta unidad tiene correo ni teléfono",
  aviso: "Unidades sin nadie con correo o teléfono",
};

type Props = {
  tipo: TipoEnvio; origenId: string; edificioId: string; items: ItemEnvio[]; sinContacto: string[]; correo: ConfigCorreo;
  /** Solo para tipo "aviso". */
  aviso?: Aviso;
  /** Se llama después de enviar, para volver a cargar la lista. */
  alTerminar?: () => Promise<void>;
};
type Final = { enviados: number; errores: { item: ItemEnvio; error: string }[]; detenido?: string; faltaron: number };

export default function PanelEnvio({ tipo, origenId, edificioId, items, sinContacto, correo, aviso, alTerminar }: Props) {
  const [marcados, setMarcados] = useState(() => new Set(items.filter((i) => i.sugerido).map((i) => i.clave)));
  const [revisando, setRevisando] = useState(false);
  const [avance, setAvance] = useState<{ hechos: number; total: number } | null>(null);
  const [final, setFinal] = useState<Final | null>(null);
  const [whatsApp, setWhatsApp] = useState<Record<string, string>>({});

  const conMonto = items.some((i) => i.monto !== null);
  const conCorreo = items.filter((i) => i.email);
  const seleccion = conCorreo.filter((i) => marcados.has(i.clave));
  const aEnviar = correo.modoPrueba ? seleccion.slice(0, MAXIMO_PRUEBA) : seleccion;
  const repetidos = aEnviar.filter((i) => i.ultimoCorreo);
  const correos = (n: number) => `${n} ${n === 1 ? "correo" : "correos"}`;

  const marcar = (clave: string, si: boolean) =>
    setMarcados((m) => {
      const nuevo = new Set(m);
      if (si) nuevo.add(clave);
      else nuevo.delete(clave);
      return nuevo;
    });

  const enviar = async () => {
    const lote = crypto.randomUUID();
    const fin: Final = { enviados: 0, errores: [], faltaron: 0 };
    // Los que con seguridad no salieron: quedan marcados para intentarlo de nuevo.
    const pendientes = new Set(aEnviar.map((x) => x.clave));
    let hechos = 0;
    setAvance({ hechos, total: aEnviar.length });
    for (let i = 0; i < aEnviar.length && !fin.detenido; i += POR_LOTE) {
      const parte = aEnviar.slice(i, i + POR_LOTE);
      const entrada = {
        tipo, origenId, aviso, lote, modoPrueba: correo.modoPrueba,
        elegidos: parte.map((x) => ({ clave: x.clave, email: x.email!, texto: x.texto })),
      };
      try {
        const r = await enviarLote(entrada);
        for (const { clave, error } of r.resultados) {
          hechos++;
          if (error) fin.errores.push({ item: parte.find((x) => x.clave === clave)!, error });
          else {
            fin.enviados++;
            pendientes.delete(clave);
          }
        }
        fin.detenido = r.detener;
      } catch {
        parte.forEach((x) => pendientes.delete(x.clave));
        fin.detenido = "Se cortó la conexión. Los últimos correos pueden haber salido: revise el historial antes de volver a enviar.";
      }
      setAvance({ hechos, total: aEnviar.length });
    }
    fin.errores = fin.errores.filter((e) => e.error !== fin.detenido);
    fin.faltaron = pendientes.size - fin.errores.length;
    setFinal(fin);
    setAvance(null);
    setRevisando(false);
    setMarcados(pendientes);
    await refrescarEnvios(edificioId).catch(() => {});
    await alTerminar?.().catch(() => {});
  };

  const abrirWhatsApp = (i: ItemEnvio) => {
    setWhatsApp((w) => ({ ...w, [i.clave]: "WhatsApp abierto" }));
    anotarWhatsApp({ tipo, origenId, aviso, clave: i.clave })
      .then((r) => r.error && setWhatsApp((w) => ({ ...w, [i.clave]: r.error! })))
      .catch(() => setWhatsApp((w) => ({ ...w, [i.clave]: "No se pudo anotar en el historial" })));
  };

  const avisoModo = !correo.activo ? null : correo.problema ? (
    <p className="alerta">
      No se pueden enviar correos todavía: {correo.problema} <Link href="/ajustes">Ir a Ajustes</Link>. WhatsApp sí funciona.
    </p>
  ) : correo.modoPrueba ? (
    <p className="aviso-prueba">
      🧪 <b>Modo prueba:</b> los correos llegan solo a {correo.emailAdmin}, no a los residentes. Se envían como máximo {MAXIMO_PRUEBA} por vez.
    </p>
  ) : (
    <p className="alerta">Los correos se envían de verdad a los residentes.</p>
  );

  if (revisando) {
    return (
      <div className="tarjeta">
        <h3>Revise antes de enviar</h3>
        {avisoModo}
        {repetidos.length > 0 && (
          <p className="alerta">Ojo: {repetidos.map((i) => `${i.persona} (${i.unidad})`).join(", ")} ya {repetidos.length === 1 ? "recibió" : "recibieron"} este aviso.</p>
        )}
        <p className="ayuda">Toque cada nombre para ver el correo completo.{aEnviar.some((i) => i.pdf) && " Todos llevan su PDF adjunto."}</p>
        {aEnviar.map((i, n) => (
          <details key={i.clave} className="vista-correo" open={n === 0}>
            <summary>{i.unidad} · {i.persona} · {i.email}{i.monto !== null && ` · ${clp(i.monto)}`}</summary>
            <p><b>Asunto:</b> {i.asunto}</p>
            <p className="texto-usuario">{i.texto}</p>
            {i.pdf && <a href={i.pdf} target="_blank">📄 Ver el PDF adjunto</a>}
          </details>
        ))}
        <div className="botones">
          <button className="primario" disabled={!!avance || aEnviar.length === 0} onClick={enviar}>
            {avance ? `Enviando… ${avance.hechos} de ${avance.total}` : correo.modoPrueba ? `Enviar ${correos(aEnviar.length)} de prueba` : `Enviar ${correos(aEnviar.length)} ahora`}
          </button>
          <button disabled={!!avance} onClick={() => setRevisando(false)}>Volver</button>
        </div>
        {avance && <p className="ayuda">No cierre esta página hasta que termine.</p>}
      </div>
    );
  }

  return (
    <div className="tarjeta">
      {avisoModo}
      {final && (
        <div role="status">
          {final.enviados > 0 && <p className="exito">✓ {final.enviados === 1 ? "Se envió 1 correo" : `Se enviaron ${final.enviados} correos`}{correo.modoPrueba && " de prueba"}.</p>}
          {final.detenido && <p className="alerta">{final.detenido}</p>}
          {final.errores.map((e) => (
            <p key={e.item.clave} className="alerta">{e.item.unidad} · {e.item.persona}: {e.error}</p>
          ))}
          {final.faltaron > 0 && <p className="alerta">{final.faltaron === 1 ? "Quedó" : "Quedaron"} {correos(final.faltaron)} sin enviar.</p>}
        </div>
      )}
      {sinContacto.length > 0 && (
        <p className="alerta">{FALTA[tipo]}: {sinContacto.join(", ")}.</p>
      )}
      {items.length === 0 ? (
        <p className="ayuda">No hay a quién enviar.</p>
      ) : (
        <>
          <div className="tabla-scroll">
            <table className="tabla">
              <thead>
                <tr>
                  {correo.activo && (
                    <th>
                      <input
                        type="checkbox"
                        aria-label="Marcar todos"
                        checked={conCorreo.length > 0 && seleccion.length === conCorreo.length}
                        onChange={(e) => setMarcados(new Set(e.target.checked ? conCorreo.map((i) => i.clave) : []))}
                      />
                    </th>
                  )}
                  <th>Unidad</th><th>Residente</th>{conMonto && <th className="monto">Monto</th>}<th>Estado</th>
                </tr>
              </thead>
              <tbody>
                {items.map((i) => (
                  <tr key={i.clave}>
                    {correo.activo && (
                      <td>
                        <input type="checkbox" aria-label={`Enviar correo a ${i.persona}`} disabled={!i.email} checked={marcados.has(i.clave)} onChange={(e) => marcar(i.clave, e.target.checked)} />
                      </td>
                    )}
                    <td><b>{i.unidad}</b></td>
                    <td>
                      {i.persona}{correo.activo && <div className="ayuda">{i.email ?? "sin correo"}</div>}
                      {i.enlaceWhatsApp ? (
                        <div><a className="boton chico" href={i.enlaceWhatsApp} target="_blank" rel="noreferrer" onClick={() => abrirWhatsApp(i)}>Abrir WhatsApp</a></div>
                      ) : (
                        !correo.activo && <div className="ayuda">sin celular</div>
                      )}
                      {!correo.activo && i.pdf && <div><a href={i.pdf} target="_blank">📄 PDF</a></div>}
                    </td>
                    {conMonto && <td className="monto">{clp(i.monto)}</td>}
                    <td className="ayuda">
                      {[
                        i.ultimoCorreo && `✓ Correo enviado el ${fecha(i.ultimoCorreo)}`,
                        whatsApp[i.clave] ?? (i.ultimoWhatsApp && `WhatsApp abierto el ${fecha(i.ultimoWhatsApp)}`),
                        i.nota,
                      ].filter(Boolean).map((t) => <div key={t as string}>{t}</div>)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="ayuda">WhatsApp se abre con el mensaje escrito; usted aprieta enviar.{items.some((i) => i.pdf) && " No puede llevar el PDF adjunto."}</p>
          {correo.activo && (
            <button className="primario" disabled={!!correo.problema || seleccion.length === 0} onClick={() => { setFinal(null); setRevisando(true); }}>
              Revisar {correos(aEnviar.length)}
            </button>
          )}
        </>
      )}
    </div>
  );
}
