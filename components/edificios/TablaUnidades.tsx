"use client";

import { useState, useTransition } from "react";
import {
  eliminarPersona,
  eliminarUnidad,
  guardarPersona,
  guardarUnidad,
} from "@/app/(app)/edificios/actions";
import { enlaceWhatsApp, pct } from "@/lib/formato";
import { ROLES_PERSONA, TIPOS_UNIDAD, type Persona, type UnidadConPersonas } from "@/lib/tipos";
import { useFormulario } from "@/lib/usar-formulario";

export default function TablaUnidades({ edificioId, unidades }: { edificioId: string; unidades: UnidadConPersonas[] }) {
  const [filtro, setFiltro] = useState("");
  const [nueva, setNueva] = useState(false);
  const f = filtro.toLowerCase().trim();
  const visibles = f
    ? unidades.filter(
        (u) =>
          u.numero.toLowerCase().includes(f) ||
          u.personas.some((p) => p.nombre.toLowerCase().includes(f) || p.email?.includes(f) || p.telefono?.includes(f)),
      )
    : unidades;

  return (
    <div className="tarjeta">
      <div className="fila-herramientas">
        <input className="buscador" placeholder="Buscar depto, nombre, correo o teléfono…" value={filtro} onChange={(e) => setFiltro(e.target.value)} />
        <button className="primario" onClick={() => setNueva(true)}>+ Agregar unidad</button>
      </div>
      {nueva && <FormUnidad edificioId={edificioId} onListo={() => setNueva(false)} />}
      {unidades.length === 0 && !nueva && <p className="ayuda">Todavía no hay unidades. Agregue una o importe la planilla de Excel.</p>}
      <div className="lista-unidades">
        {visibles.map((u) => (
          <FilaUnidad key={u.id} edificioId={edificioId} unidad={u} />
        ))}
      </div>
    </div>
  );
}

function FilaUnidad({ edificioId, unidad }: { edificioId: string; unidad: UnidadConPersonas }) {
  const [editando, setEditando] = useState(false);
  const [agregandoPersona, setAgregandoPersona] = useState(false);
  const [pendiente, iniciar] = useTransition();

  if (editando) return <FormUnidad edificioId={edificioId} unidad={unidad} onListo={() => setEditando(false)} />;

  return (
    <div className="unidad">
      <div className="unidad-cabecera">
        <strong>{unidad.numero}</strong>
        <span className="etiqueta">{unidad.tipo}</span>
        <span className="ayuda">Alícuota {pct(unidad.alicuota)}</span>
        <span className="acciones">
          <button onClick={() => setAgregandoPersona(true)}>+ Residente</button>
          <button onClick={() => setEditando(true)}>Editar</button>
          <button
            className="peligro"
            disabled={pendiente}
            onClick={() => {
              if (confirm(`¿Eliminar la unidad ${unidad.numero} con sus residentes, cobros y pagos?`))
                iniciar(() => eliminarUnidad(edificioId, unidad.id));
            }}
          >
            ✕
          </button>
        </span>
      </div>
      {unidad.personas.map((p) => (
        <FilaPersona key={p.id} edificioId={edificioId} unidadId={unidad.id} persona={p} />
      ))}
      {agregandoPersona && <FormPersona edificioId={edificioId} unidadId={unidad.id} onListo={() => setAgregandoPersona(false)} />}
    </div>
  );
}

function FilaPersona({ edificioId, unidadId, persona: p }: { edificioId: string; unidadId: string; persona: Persona }) {
  const [editando, setEditando] = useState(false);
  const [pendiente, iniciar] = useTransition();
  if (editando) return <FormPersona edificioId={edificioId} unidadId={unidadId} persona={p} onListo={() => setEditando(false)} />;
  const wa = enlaceWhatsApp(p.telefono, `Hola ${p.nombre.split(" ")[0]}, le escribe la administración del edificio.`);
  return (
    <div className="persona">
      <span>
        {p.nombre} <span className="ayuda">({p.rol}{p.recibe_cobro ? ", recibe cobro" : ""})</span>
      </span>
      <span className="contacto">
        {p.email && <a href={`mailto:${p.email}`}>{p.email}</a>}
        {p.telefono && (wa ? <a href={wa} target="_blank" rel="noreferrer">📱 {p.telefono}</a> : <span>{p.telefono}</span>)}
      </span>
      <span className="acciones">
        <button onClick={() => setEditando(true)}>Editar</button>
        <button
          className="peligro"
          disabled={pendiente}
          onClick={() => confirm(`¿Quitar a ${p.nombre}?`) && iniciar(() => eliminarPersona(edificioId, p.id))}
        >
          ✕
        </button>
      </span>
    </div>
  );
}

function FormUnidad({ edificioId, unidad, onListo }: { edificioId: string; unidad?: UnidadConPersonas; onListo: () => void }) {
  const { estado, pendiente, onSubmit } = useFormulario((fd) => guardarUnidad(edificioId, unidad?.id ?? null, fd), { alListo: onListo });
  return (
    <form onSubmit={onSubmit} className="form-linea">
      <input name="numero" placeholder="N° (ej: 101)" defaultValue={unidad?.numero} required autoFocus />
      <select name="tipo" defaultValue={unidad?.tipo ?? "departamento"}>
        {TIPOS_UNIDAD.map((t) => <option key={t}>{t}</option>)}
      </select>
      <input name="alicuota" inputMode="decimal" placeholder="Alícuota %" defaultValue={unidad?.alicuota ?? ""} />
      <button className="primario" disabled={pendiente}>{pendiente ? "…" : "Guardar"}</button>
      <button type="button" onClick={onListo}>Cancelar</button>
      {estado.error && <span className="alerta">{estado.error}</span>}
    </form>
  );
}

function FormPersona({ edificioId, unidadId, persona, onListo }: { edificioId: string; unidadId: string; persona?: Persona; onListo: () => void }) {
  const { estado, pendiente, onSubmit } = useFormulario((fd) => guardarPersona(edificioId, unidadId, persona?.id ?? null, fd), { alListo: onListo });
  return (
    <form onSubmit={onSubmit} className="form-linea persona-form">
      <input name="nombre" placeholder="Nombre completo" defaultValue={persona?.nombre} required autoFocus />
      <select name="rol" defaultValue={persona?.rol ?? "propietario"}>
        {ROLES_PERSONA.map((r) => <option key={r}>{r}</option>)}
      </select>
      <input name="email" type="email" placeholder="Correo" defaultValue={persona?.email ?? ""} />
      <input name="telefono" type="tel" placeholder="Teléfono (9 1234 5678)" defaultValue={persona?.telefono ?? ""} />
      <input name="rut" placeholder="RUT" defaultValue={persona?.rut ?? ""} />
      <label className="check">
        <input type="checkbox" name="recibe_cobro" defaultChecked={persona?.recibe_cobro ?? true} /> Recibe cobro
      </label>
      <button className="primario" disabled={pendiente}>{pendiente ? "…" : "Guardar"}</button>
      <button type="button" onClick={onListo}>Cancelar</button>
      {estado.error && <span className="alerta">{estado.error}</span>}
    </form>
  );
}
