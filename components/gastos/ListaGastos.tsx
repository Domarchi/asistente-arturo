"use client";

import { useState, useTransition } from "react";
import { eliminarGasto, eliminarPeriodo, guardarGasto } from "@/app/(app)/edificios/[id]/gastos/actions";
import { ACEPTA_ARCHIVOS, conArchivo } from "@/lib/archivos";
import { clp } from "@/lib/formato";
import { CATEGORIAS_GASTO, NOMBRE_CATEGORIA, type Gasto } from "@/lib/tipos";
import { useFormulario } from "@/lib/usar-formulario";

type Opcion = { id: string; nombre: string };
type Props = { edificioId: string; periodoId: string; gastos: Gasto[]; proveedores: Opcion[]; editable: boolean };

export default function ListaGastos({ edificioId, periodoId, gastos, proveedores, editable }: Props) {
  const [editando, setEditando] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [pendiente, iniciar] = useTransition();
  const total = gastos.reduce((s, g) => s + g.monto, 0);

  return (
    <div className="tarjeta">
      <h3>Gastos del mes</h3>
      {editable && <FormGasto edificioId={edificioId} periodoId={periodoId} proveedores={proveedores} />}
      {error && <p className="alerta">{error}</p>}
      {gastos.length === 0 ? (
        <p className="ayuda">Todavía no hay gastos en este mes.</p>
      ) : (
        <div className="tabla-scroll">
          <table className="tabla">
            <thead><tr><th>Descripción</th><th>Categoría</th><th className="monto">Monto</th><th></th></tr></thead>
            <tbody>
              {gastos.map((g) =>
                editando === g.id ? (
                  <tr key={g.id}>
                    <td colSpan={4}><FormGasto edificioId={edificioId} periodoId={periodoId} proveedores={proveedores} gasto={g} onListo={() => setEditando(null)} /></td>
                  </tr>
                ) : (
                  <tr key={g.id}>
                    <td>
                      {g.descripcion}
                      {g.documento_id && <> <a href={`/api/documentos/${g.documento_id}`} target="_blank">📎 boleta</a></>}
                      {g.proveedor_id && <div className="ayuda">{proveedores.find((p) => p.id === g.proveedor_id)?.nombre}</div>}
                    </td>
                    <td>{NOMBRE_CATEGORIA[g.categoria]}</td>
                    <td className="monto">{clp(g.monto)}</td>
                    <td>
                      {editable && (
                        <span className="acciones">
                          <button onClick={() => setEditando(g.id)}>Editar</button>
                          <button
                            className="peligro"
                            aria-label={`Eliminar ${g.descripcion}`}
                            disabled={pendiente}
                            onClick={() =>
                              confirm(`¿Eliminar el gasto "${g.descripcion}" por ${clp(g.monto)}?`) &&
                              iniciar(async () => setError((await eliminarGasto(periodoId, g.id)).error ?? ""))
                            }
                          >
                            ✕
                          </button>
                        </span>
                      )}
                    </td>
                  </tr>
                ),
              )}
            </tbody>
            <tfoot><tr><td colSpan={2}>Total</td><td className="monto">{clp(total)}</td><td></td></tr></tfoot>
          </table>
        </div>
      )}
      {editable && (
        <button
          className="peligro"
          disabled={pendiente}
          onClick={() =>
            confirm("¿Eliminar este mes con todos sus gastos y boletas? No se puede deshacer.") &&
            iniciar(async () => setError((await eliminarPeriodo(periodoId))?.error ?? ""))
          }
        >
          Eliminar este mes
        </button>
      )}
    </div>
  );
}

type PropsForm = { edificioId: string; periodoId: string; proveedores: Opcion[]; gasto?: Gasto; onListo?: () => void };

function FormGasto({ edificioId, periodoId, proveedores, gasto, onListo }: PropsForm) {
  const { estado, pendiente, onSubmit } = useFormulario(
    conArchivo(edificioId, (f) => guardarGasto(periodoId, gasto?.id ?? null, f)),
    { alListo: onListo, limpiar: !gasto },
  );
  return (
    <form onSubmit={onSubmit} className="form-linea">
      <input name="descripcion" placeholder="Descripción (ej: Sueldo conserje)" defaultValue={gasto?.descripcion} required className="doble" />
      <select name="categoria" defaultValue={gasto?.categoria ?? "otros"} aria-label="Categoría">
        {CATEGORIAS_GASTO.map((c) => <option key={c} value={c}>{NOMBRE_CATEGORIA[c]}</option>)}
      </select>
      <input name="monto" inputMode="numeric" placeholder="Monto $" defaultValue={gasto ? gasto.monto.toLocaleString("es-CL") : ""} required />
      {proveedores.length > 0 && (
        <select name="proveedor_id" defaultValue={gasto?.proveedor_id ?? ""} aria-label="Proveedor">
          <option value="">Sin proveedor</option>
          {proveedores.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
        </select>
      )}
      <label className="archivo">
        {gasto?.documento_id ? "Cambiar boleta" : "Boleta (opcional)"}
        <input type="file" name="archivo" accept={ACEPTA_ARCHIVOS} />
      </label>
      <button className="primario" disabled={pendiente}>{pendiente ? "Guardando…" : gasto ? "Guardar" : "+ Agregar gasto"}</button>
      {onListo && <button type="button" onClick={onListo}>Cancelar</button>}
      {estado.error && <span className="alerta">{estado.error}</span>}
    </form>
  );
}
