"use client";

import Link from "next/link";
import { useState } from "react";
import { editarDocumento, eliminarDocumento, subirDocumentos } from "@/app/(app)/edificios/[id]/documentos/actions";
import BotonAccion from "@/components/BotonAccion";
import { ACEPTA_ARCHIVOS, conArchivo } from "@/lib/archivos";
import { fecha } from "@/lib/formato";
import { NOMBRE_DOCUMENTO, TIPOS_DOCUMENTO, type Documento, type TipoDocumento } from "@/lib/tipos";
import { useFormulario } from "@/lib/usar-formulario";

export type DocumentoLista = Documento & { adjuntoA: { texto: string; ruta: string } | null };

// Los formatos que la IA puede leer (HEIC de iPhone no).
const LEGIBLES = ["application/pdf", "image/jpeg", "image/png", "image/webp"];

const OpcionesTipo = () => TIPOS_DOCUMENTO.map((t) => <option key={t} value={t}>{NOMBRE_DOCUMENTO[t]}</option>);

export default function ListaDocumentos({ edificioId, documentos, hoy }: { edificioId: string; documentos: DocumentoLista[]; hoy: string }) {
  const [tipo, setTipo] = useState<TipoDocumento | "">("");
  const [filtro, setFiltro] = useState("");
  const [editando, setEditando] = useState<string | null>(null);
  const subir = useFormulario(conArchivo(edificioId, subirDocumentos.bind(null, edificioId)), { limpiar: true });
  const f = filtro.toLowerCase().trim();
  const visibles = documentos.filter((d) => (!tipo || d.tipo === tipo) && (!f || d.nombre.toLowerCase().includes(f)));

  return (
    <>
      <div className="tarjeta">
        <h3>Subir documentos</h3>
        <form onSubmit={subir.onSubmit} className="formulario">
          <div className="campos">
            <label>
              Archivo (PDF o fotos)
              <input type="file" name="archivo" accept={ACEPTA_ARCHIVOS} multiple required />
            </label>
            <label>
              Tipo
              <select name="tipo" defaultValue="" required>
                <option value="" disabled>Elija el tipo…</option>
                <OpcionesTipo />
              </select>
            </label>
            <label>
              Nombre (opcional)
              <input name="nombre" placeholder="Si lo deja vacío, se usa el del archivo" />
            </label>
            <label>
              Fecha del documento
              <input type="date" name="fecha" defaultValue={hoy} required />
            </label>
          </div>
          {subir.estado.error && <p className="alerta">{subir.estado.error}</p>}
          {subir.estado.mensaje && <p className="exito">✓ {subir.estado.mensaje}</p>}
          <div className="botones"><button className="primario" disabled={subir.pendiente}>{subir.pendiente ? "Subiendo…" : "Subir"}</button></div>
        </form>
      </div>

      <div className="tarjeta">
        <h3>Documentos del edificio</h3>
        {documentos.length === 0 ? (
          <p className="ayuda">Todavía no hay documentos. Aquí también aparecen las boletas, comprobantes y fotos que adjunte en otras pantallas.</p>
        ) : (
          <>
            <div className="fila-herramientas">
              <input className="buscador" placeholder="Buscar por nombre…" value={filtro} onChange={(e) => setFiltro(e.target.value)} />
              <select value={tipo} onChange={(e) => setTipo(e.target.value as TipoDocumento | "")} aria-label="Filtrar por tipo">
                <option value="">Todos los tipos</option>
                <OpcionesTipo />
              </select>
            </div>
            {visibles.length === 0 && <p className="ayuda">Ninguno coincide con la búsqueda.</p>}
            <div className="lista-unidades">
              {visibles.map((d) =>
                editando === d.id ? (
                  <FormDocumento key={d.id} edificioId={edificioId} documento={d} onListo={() => setEditando(null)} />
                ) : (
                  <div key={d.id} className="unidad">
                    <div className="unidad-cabecera">
                      <a href={`/api/documentos/${d.id}`} target="_blank">📄 {d.nombre}</a>
                      <span className="etiqueta">{NOMBRE_DOCUMENTO[d.tipo]}</span>
                      <span className="ayuda">{fecha(d.fecha)}</span>
                      <span className="acciones">
                        {LEGIBLES.includes(d.mime_type ?? "") && <Link href={`/asistente?documento=${d.id}`} className="boton chico">💬 Preguntar a la IA</Link>}
                        {d.adjuntoA ? (
                          <Link href={d.adjuntoA.ruta} className="ayuda">Adjunto a {d.adjuntoA.texto}</Link>
                        ) : (
                          <>
                            <button onClick={() => setEditando(d.id)}>Editar</button>
                            <BotonAccion
                              className="peligro"
                              etiqueta={`Eliminar ${d.nombre}`}
                              confirmar={`¿Eliminar "${d.nombre}"? No se puede recuperar.`}
                              accion={eliminarDocumento.bind(null, edificioId, d.id)}
                            >
                              ✕
                            </BotonAccion>
                          </>
                        )}
                      </span>
                    </div>
                  </div>
                ),
              )}
            </div>
          </>
        )}
      </div>
    </>
  );
}

function FormDocumento({ edificioId, documento: d, onListo }: { edificioId: string; documento: Documento; onListo: () => void }) {
  const { estado, pendiente, onSubmit } = useFormulario(editarDocumento.bind(null, edificioId, d.id), { alListo: onListo });
  return (
    <form onSubmit={onSubmit} className="form-linea">
      <input name="nombre" defaultValue={d.nombre} required className="doble" aria-label="Nombre" />
      <select name="tipo" defaultValue={d.tipo} aria-label="Tipo"><OpcionesTipo /></select>
      <input type="date" name="fecha" defaultValue={d.fecha} required aria-label="Fecha" />
      <button className="primario" disabled={pendiente}>{pendiente ? "Guardando…" : "Guardar"}</button>
      <button type="button" onClick={onListo}>Cancelar</button>
      {estado.error && <span className="alerta">{estado.error}</span>}
    </form>
  );
}
