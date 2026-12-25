"use client";

import { useState } from "react";
import BotonAccion from "@/components/BotonAccion";
import { enlaceWhatsApp } from "@/lib/formato";
import type { Proveedor } from "@/lib/tipos";
import { useFormulario } from "@/lib/usar-formulario";
import { eliminarProveedor, guardarProveedor } from "./actions";

export default function ListaProveedores({ proveedores }: { proveedores: Proveedor[] }) {
  const [filtro, setFiltro] = useState("");
  const [abierto, setAbierto] = useState<string | null>(null); // id en edición, o "nuevo"
  const f = filtro.toLowerCase().trim();
  const visibles = proveedores.filter((p) => !f || [p.nombre, p.rubro, p.contacto].some((x) => x?.toLowerCase().includes(f)));
  const cerrar = () => setAbierto(null);

  return (
    <div className="tarjeta">
      <div className="fila-herramientas">
        <input className="buscador" placeholder="Buscar por nombre o rubro…" value={filtro} onChange={(e) => setFiltro(e.target.value)} />
        <button className="primario" onClick={() => setAbierto("nuevo")}>+ Agregar proveedor</button>
      </div>
      {abierto === "nuevo" && <FormProveedor onListo={cerrar} />}
      {proveedores.length === 0 && abierto !== "nuevo" && <p className="ayuda">Todavía no hay proveedores.</p>}
      {proveedores.length > 0 && visibles.length === 0 && <p className="ayuda">Ninguno coincide con la búsqueda.</p>}
      <div className="lista-unidades">
        {visibles.map((p) => {
          if (abierto === p.id) return <FormProveedor key={p.id} proveedor={p} onListo={cerrar} />;
          const wa = enlaceWhatsApp(p.telefono, `Hola${p.contacto ? ` ${p.contacto}` : ""}, le escribe la administración.`);
          return (
            <div key={p.id} className="unidad">
              <div className="unidad-cabecera">
                <strong>{p.nombre}</strong>
                {p.rubro && <span className="etiqueta">{p.rubro}</span>}
                <span className="acciones">
                  <button onClick={() => setAbierto(p.id)}>Editar</button>
                  <BotonAccion
                    className="peligro"
                    etiqueta={`Eliminar a ${p.nombre}`}
                    confirmar={`¿Eliminar a ${p.nombre}? Sus gastos y mantenciones se conservan, sin proveedor.`}
                    accion={eliminarProveedor.bind(null, p.id)}
                  >
                    ✕
                  </BotonAccion>
                </span>
              </div>
              <div className="persona">
                {p.contacto && <span>{p.contacto}</span>}
                <span className="contacto">
                  {p.email && <a href={`mailto:${p.email}`}>{p.email}</a>}
                  {p.telefono && (wa ? <a href={wa} target="_blank" rel="noreferrer">📱 {p.telefono}</a> : <span>{p.telefono}</span>)}
                </span>
                {p.notas && <span className="ayuda texto-usuario">{p.notas}</span>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function FormProveedor({ proveedor: p, onListo }: { proveedor?: Proveedor; onListo: () => void }) {
  const { estado, pendiente, onSubmit } = useFormulario(guardarProveedor.bind(null, p?.id ?? null), { alListo: onListo });
  return (
    <form onSubmit={onSubmit} className="form-linea">
      <input name="nombre" placeholder="Nombre o empresa" defaultValue={p?.nombre} required autoFocus className="doble" />
      <input name="rubro" placeholder="Rubro (ej: Ascensores)" defaultValue={p?.rubro ?? ""} />
      <input name="contacto" placeholder="Persona de contacto" defaultValue={p?.contacto ?? ""} />
      <input name="telefono" type="tel" placeholder="Teléfono (9 1234 5678)" defaultValue={p?.telefono ?? ""} />
      <input name="email" type="email" placeholder="Correo" defaultValue={p?.email ?? ""} />
      <input name="notas" placeholder="Notas" defaultValue={p?.notas ?? ""} className="doble" />
      <button className="primario" disabled={pendiente}>{pendiente ? "Guardando…" : "Guardar"}</button>
      <button type="button" onClick={onListo}>Cancelar</button>
      {estado.error && <span className="alerta">{estado.error}</span>}
    </form>
  );
}
