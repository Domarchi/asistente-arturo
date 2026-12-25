"use client";

import { useState, useTransition } from "react";
import { readSheet } from "read-excel-file/browser";
import { importarUnidades } from "@/app/(app)/edificios/actions";
import { pct } from "@/lib/formato";
import { decodificarCsv, filasDesdeTabla, leerCsv, unidadesUnicas, type FilaImportacion } from "@/lib/planilla";

export default function ImportarExcel({ edificioId }: { edificioId: string }) {
  const [filas, setFilas] = useState<FilaImportacion[]>([]);
  const [aviso, setAviso] = useState("");
  const [resultado, setResultado] = useState("");
  const [pendiente, iniciar] = useTransition();

  const elegir = async (archivo: File | undefined) => {
    setAviso("");
    setResultado("");
    setFilas([]);
    if (!archivo) return;
    try {
      const tabla: unknown[][] = /\.csv$/i.test(archivo.name)
        ? leerCsv(decodificarCsv(await archivo.arrayBuffer()))
        : ((await readSheet(archivo)) as unknown[][]);
      const { filas, faltan } = filasDesdeTabla(tabla);
      if (faltan.length) setAviso(`No encontré ${faltan.join(" ni ")}. Revise los títulos de las columnas.`);
      else if (!filas.length) setAviso("La planilla no tiene unidades debajo de los títulos.");
      setFilas(filas);
    } catch {
      setAviso("No se pudo leer el archivo. Use un Excel (.xlsx) o CSV.");
    }
  };

  const { unidades, conflictos } = unidadesUnicas(filas);
  const suma = unidades.reduce((s, u) => s + u.alicuota, 0);

  return (
    <details className="tarjeta importar">
      <summary>📥 Importar unidades y residentes desde Excel</summary>
      <p className="ayuda">
        La planilla debe tener una fila de títulos con al menos <b>Depto</b> y <b>Alícuota</b> (o “Prorrateo %”). Opcionales:
        Tipo, Nombre, Rol (propietario/arrendatario), Correo, Teléfono, RUT. Si una unidad ya existe se actualiza su alícuota; no se
        borra nada.
      </p>
      <input type="file" accept=".xlsx,.csv" onChange={(e) => elegir(e.target.files?.[0])} />
      {aviso && <p className="alerta">{aviso}</p>}
      {filas.length > 0 && (
        <>
          <p>
            Se leyeron <b>{filas.length}</b> filas con <b>{unidades.length}</b> unidades. Las alícuotas suman <b className={Math.abs(suma - 100) > 0.01 ? "alerta" : ""}>{pct(suma)}</b>
            {Math.abs(suma - 100) > 0.01 && " (deberían sumar 100%; revise antes de cobrar)"}.
          </p>
          {conflictos.length > 0 && (
            <p className="alerta">Estas unidades aparecen con alícuotas distintas y se usará la primera: {conflictos.join(", ")}.</p>
          )}
          <div className="tabla-scroll">
            <table className="tabla">
              <thead>
                <tr><th>Unidad</th><th>Alícuota</th><th>Nombre</th><th>Correo</th><th>Teléfono</th></tr>
              </thead>
              <tbody>
                {filas.slice(0, 8).map((f, i) => (
                  <tr key={i}><td>{f.numero}</td><td>{pct(f.alicuota)}</td><td>{f.nombre}</td><td>{f.email}</td><td>{f.telefono}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
          {filas.length > 8 && <p className="ayuda">… y {filas.length - 8} filas más.</p>}
          <button
            className="primario"
            disabled={pendiente}
            onClick={() =>
              iniciar(async () => {
                const r = await importarUnidades(edificioId, filas);
                setResultado(r.error ?? r.mensaje ?? "");
                if (r.ok) setFilas([]);
              })
            }
          >
            {pendiente ? "Importando…" : `Importar ${unidades.length} unidades`}
          </button>
        </>
      )}
      {resultado && <p className={resultado.startsWith("Listo") ? "exito" : "alerta"}>{resultado}</p>}
    </details>
  );
}
