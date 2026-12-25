"use client";

import Link from "next/link";
import { useState } from "react";
import { eliminarMantencion, guardarMantencion, marcarRealizada } from "@/app/(app)/edificios/[id]/mantenciones/actions";
import BotonAccion from "@/components/BotonAccion";
import { ACEPTA_ARCHIVOS, conArchivo } from "@/lib/archivos";
import { enlaceWhatsApp, fecha } from "@/lib/formato";
import { estadoMantencion } from "@/lib/mantenciones";
import type { Mantencion } from "@/lib/tipos";
import { useFormulario } from "@/lib/usar-formulario";

type Prov = { id: string; nombre: string; telefono: string | null };
const EQUIPOS = ["Ascensores", "Bombas de agua", "Caldera", "Cámaras de seguridad", "Citofonía", "Estanques de agua potable", "Extintores", "Grupo electrógeno", "Instalación de gas", "Limpieza de ductos", "Portón eléctrico", "Red húmeda y seca", "Sanitización"];
const ETIQUETA = { vencida: ["moroso", "Vencida"], pronto: ["borrador", "Pronto"], al_dia: ["", "Al día"] } as const;
const cada = (n: number) => (n === 1 ? "cada mes" : n % 12 === 0 ? (n === 12 ? "cada año" : `cada ${n / 12} años`) : `cada ${n} meses`);

export default function ListaMantenciones({ edificioId, hoy, mantenciones, proveedores }: { edificioId: string; hoy: string; mantenciones: Mantencion[]; proveedores: Prov[] }) {
  const [abierto, setAbierto] = useState<{ id: string; que: "editar" | "realizada" } | null>(null);
  const cerrar = () => setAbierto(null);

  return (
    <div className="tarjeta">
      <h3>Mantenciones</h3>
      {abierto?.id === "nueva" ? (
        <FormMantencion edificioId={edificioId} hoy={hoy} proveedores={proveedores} onListo={cerrar} />
      ) : (
        <p><button className="primario" onClick={() => setAbierto({ id: "nueva", que: "editar" })}>+ Agregar mantención</button></p>
      )}
      {mantenciones.length === 0 && <p className="ayuda">Agregue los equipos que se revisan cada cierto tiempo. La página calcula cuándo toca la próxima vez.</p>}
      <div className="lista-unidades">
        {mantenciones.map((m) => {
          if (abierto?.id === m.id && abierto.que === "editar")
            return <FormMantencion key={m.id} edificioId={edificioId} hoy={hoy} proveedores={proveedores} mantencion={m} onListo={cerrar} />;
          const [clase, texto] = ETIQUETA[estadoMantencion(m.proxima_fecha, hoy)];
          const prov = proveedores.find((p) => p.id === m.proveedor_id);
          const wa = enlaceWhatsApp(prov?.telefono, `Hola, le escribe la administración para coordinar la mantención: ${m.equipo}.`);
          return (
            <div key={m.id} className="unidad">
              <div className="unidad-cabecera">
                <strong>{m.equipo}</strong>
                <span className={`etiqueta ${clase}`}>{texto}</span>
                {m.obligatoria && <span className="etiqueta">Obligatoria</span>}
                <span>Toca el <b>{fecha(m.proxima_fecha)}</b></span>
                <span className="acciones">
                  <button onClick={() => setAbierto({ id: m.id, que: "realizada" })}>✓ Se hizo</button>
                  <button onClick={() => setAbierto({ id: m.id, que: "editar" })}>Editar</button>
                  <BotonAccion className="peligro" etiqueta={`Eliminar ${m.equipo}`} confirmar={`¿Eliminar la mantención de ${m.equipo}? Sus certificados se conservan en Documentos.`} accion={eliminarMantencion.bind(null, edificioId, m.id)}>
                    ✕
                  </BotonAccion>
                </span>
              </div>
              <div className="ayuda">
                {cada(m.frecuencia_meses)}{m.ultima_fecha && ` · última vez el ${fecha(m.ultima_fecha)}`}
                {prov && <> · {wa ? <a href={wa} target="_blank" rel="noreferrer">📱 {prov.nombre}</a> : prov.nombre}</>}
                {m.notas && <div className="texto-usuario">{m.notas}</div>}
              </div>
              {abierto?.id === m.id && <FormRealizada edificioId={edificioId} hoy={hoy} id={m.id} onListo={cerrar} />}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function FormRealizada({ edificioId, hoy, id, onListo }: { edificioId: string; hoy: string; id: string; onListo: () => void }) {
  const { estado, pendiente, onSubmit } = useFormulario(conArchivo(edificioId, marcarRealizada.bind(null, edificioId, id)), { alListo: onListo });
  return (
    <form onSubmit={onSubmit} className="form-linea">
      <label className="en-linea">¿Cuándo se hizo? <input type="date" name="fecha" defaultValue={hoy} max={hoy} required /></label>
      <label className="archivo">Certificado (opcional) <input type="file" name="archivo" accept={ACEPTA_ARCHIVOS} /></label>
      <button className="primario" disabled={pendiente}>{pendiente ? "Guardando…" : "Guardar"}</button>
      <button type="button" onClick={onListo}>Cancelar</button>
      {estado.error && <span className="alerta">{estado.error}</span>}
    </form>
  );
}

type PropsForm = { edificioId: string; hoy: string; proveedores: Prov[]; mantencion?: Mantencion; onListo: () => void };

function FormMantencion({ edificioId, hoy, proveedores, mantencion: m, onListo }: PropsForm) {
  const { estado, pendiente, onSubmit } = useFormulario(guardarMantencion.bind(null, edificioId, m?.id ?? null), { alListo: onListo });
  return (
    <form onSubmit={onSubmit} className="formulario recuadro">
      <div className="campos">
        <label>
          Equipo o servicio
          <input name="equipo" list="equipos" defaultValue={m?.equipo} required autoFocus />
          <datalist id="equipos">{EQUIPOS.map((e) => <option key={e} value={e} />)}</datalist>
        </label>
        <label>
          Cada cuántos meses
          <input name="frecuencia_meses" type="number" min={1} max={120} defaultValue={m?.frecuencia_meses ?? 12} required />
        </label>
        <label>
          Última vez (opcional)
          <input name="ultima_fecha" type="date" max={hoy} defaultValue={m?.ultima_fecha ?? ""} />
        </label>
        <label>
          Próxima vez
          <input name="proxima_fecha" type="date" defaultValue={m?.proxima_fecha ?? ""} />
          <span>Si la deja vacía, se calcula desde la última vez.</span>
        </label>
        <label>
          Proveedor
          <select name="proveedor_id" defaultValue={m?.proveedor_id ?? ""}>
            <option value="">Sin proveedor</option>
            {proveedores.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
          </select>
          <Link href="/proveedores">Agregar proveedores</Link>
        </label>
        <label>
          Notas
          <input name="notas" defaultValue={m?.notas ?? ""} />
        </label>
        <label className="check ancho"><input type="checkbox" name="obligatoria" defaultChecked={m?.obligatoria} /> Es obligatoria</label>
      </div>
      {estado.error && <p className="alerta">{estado.error}</p>}
      <div className="botones">
        <button className="primario" disabled={pendiente}>{pendiente ? "Guardando…" : "Guardar"}</button>
        <button type="button" onClick={onListo}>Cancelar</button>
      </div>
    </form>
  );
}
