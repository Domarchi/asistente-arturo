"use client";

import { useRef, useState } from "react";
import { guardarActa } from "@/app/(app)/edificios/[id]/asambleas/actions";
import RellenarBorrador from "@/components/RellenarBorrador";
import { pct } from "@/lib/formato";
import type { Asamblea } from "@/lib/tipos";
import { useFormulario } from "@/lib/usar-formulario";

type UnidadVoto = { id: string; numero: string; alicuota: number; nombres: string };
type Props = { edificioId: string; asamblea: Asamblea; unidades: UnidadVoto[]; plantilla: string };
const LINEA_PRESENTES = /^Unidades presentes o representadas: .*$/m;

export default function FormActa({ edificioId, asamblea: a, unidades, plantilla }: Props) {
  const { estado, pendiente, onSubmit } = useFormulario(guardarActa.bind(null, edificioId, a.id));
  const [presentes, setPresentes] = useState(new Set<string>());
  const refPct = useRef<HTMLInputElement>(null);
  const refActa = useRef<HTMLTextAreaElement>(null);
  // Las alícuotas tienen 4 decimales: se suman como enteros para que no aparezcan restos.
  const suma = unidades.filter((u) => presentes.has(u.id)).reduce((s, u) => s + Math.round(u.alicuota * 10_000), 0) / 10_000;

  const usarAsistencia = () => {
    const linea = `Unidades presentes o representadas: ${unidades.filter((u) => presentes.has(u.id)).map((u) => u.numero).join(", ")} (${pct(suma)} de los derechos).`;
    const acta = refActa.current!;
    refPct.current!.value = String(Math.round(suma * 100) / 100).replace(".", ",");
    acta.value = LINEA_PRESENTES.test(acta.value) ? acta.value.replace(LINEA_PRESENTES, () => linea) : [acta.value.trimEnd(), linea].filter(Boolean).join("\n\n");
  };

  return (
    <form onSubmit={onSubmit} className="formulario">
      <RellenarBorrador tipo="acta" />
      <details className="importar">
        <summary>Pasar lista por unidad</summary>
        <p className="ayuda">Marque las unidades presentes o representadas. Se suma su alícuota.</p>
        <div className="lista-asistencia">
          {unidades.map((u) => (
            <label key={u.id} className="check">
              <input
                type="checkbox"
                checked={presentes.has(u.id)}
                onChange={(e) => {
                  const nuevo = new Set(presentes);
                  if (e.target.checked) nuevo.add(u.id);
                  else nuevo.delete(u.id);
                  setPresentes(nuevo);
                }}
              />
              <span><b>{u.numero}</b> {u.nombres} <span className="ayuda">{pct(u.alicuota)}</span></span>
            </label>
          ))}
        </div>
        <button type="button" disabled={presentes.size === 0} onClick={usarAsistencia}>
          Usar esta asistencia: {presentes.size} {presentes.size === 1 ? "unidad" : "unidades"}, {pct(suma)}
        </button>
      </details>
      <div className="campos separado">
        <label>
          Asistencia (% de los derechos)
          <input name="asistencia_pct" inputMode="decimal" ref={refPct} defaultValue={a.asistencia_pct === null ? "" : String(a.asistencia_pct).replace(".", ",")} />
        </label>
        <label className="ancho">
          Acta
          <textarea name="acta" rows={14} ref={refActa} defaultValue={a.acta ?? plantilla} />
        </label>
        <label className="ancho">
          Acuerdos (uno por línea)
          <textarea name="acuerdos" rows={4} defaultValue={a.acuerdos ?? ""} />
        </label>
      </div>
      {estado.error && <p className="alerta">{estado.error}</p>}
      {estado.mensaje && <p className="exito">✓ {estado.mensaje}</p>}
      <div className="botones"><button className="primario" disabled={pendiente}>{pendiente ? "Guardando…" : "Guardar acta"}</button></div>
    </form>
  );
}
