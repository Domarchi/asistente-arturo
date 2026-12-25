"use client";

import { useEffect, useMemo, useState } from "react";
import { repartir } from "@/lib/finanzas";
import { clp, leerPesos as pesos } from "@/lib/formato";

type Unidad = { nombre: string; porcentaje: string };

const CLAVE = "prorrateo-unidades";
/** Porcentajes: acepta coma o punto decimal ("1,25" o "1.25"). */
const num = (s: string) => Number(s.replace(",", ".").replace(/[^\d.]/g, "")) || 0;

/**
 * Calculadora de gastos comunes: reparte el gasto total según el porcentaje (alícuota)
 * de cada unidad. Las unidades quedan guardadas en el navegador.
 */
export default function Prorrateo({ onEnviarAlChat }: { onEnviarAlChat: (texto: string) => void }) {
  const [total, setTotal] = useState("");
  const [fondoReserva, setFondoReserva] = useState("5");
  const [unidades, setUnidades] = useState<Unidad[]>([]);
  const [pegado, setPegado] = useState("");

  useEffect(() => {
    const guardado = localStorage.getItem(CLAVE);
    if (guardado) setUnidades(JSON.parse(guardado));
    else setUnidades([{ nombre: "Depto 101", porcentaje: "" }]);
  }, []);
  useEffect(() => {
    if (unidades.length) localStorage.setItem(CLAVE, JSON.stringify(unidades));
  }, [unidades]);

  const sumaPct = unidades.reduce((s, u) => s + num(u.porcentaje), 0);
  const gasto = pesos(total);
  const recargo = Math.round(gasto * (num(fondoReserva) / 100));
  const aRepartir = gasto + recargo;

  const filas = useMemo(
    () => {
      const cuotas = repartir(aRepartir, unidades.map((u) => num(u.porcentaje)));
      return unidades.map((u, i) => ({ ...u, pct: num(u.porcentaje), cuota: cuotas[i] }));
    },
    [unidades, aRepartir],
  );

  const actualizar = (i: number, campo: keyof Unidad, valor: string) =>
    setUnidades((us) => us.map((u, j) => (j === i ? { ...u, [campo]: valor } : u)));

  const importar = () => {
    // Acepta líneas "Depto 101; 1,25" o "101 1.25" (pegado desde Excel también funciona).
    const nuevas = pegado
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean)
      .map((l) => {
        const partes = l.split(/[\t;]|\s{2,}|\s(?=[\d.,]+%?$)/).filter(Boolean);
        const porcentaje = (partes.pop() ?? "").replace("%", "");
        return { nombre: partes.join(" ") || "Unidad", porcentaje };
      });
    if (nuevas.length) {
      setUnidades(nuevas);
      setPegado("");
    }
  };

  const tablaTexto = () =>
    [
      `Gasto común del mes: ${clp(gasto)} + fondo de reserva ${fondoReserva}% (${clp(recargo)}) = ${clp(aRepartir)}`,
      "",
      "| Unidad | % prorrateo | Monto a pagar |",
      "|---|---:|---:|",
      ...filas.map((f) => `| ${f.nombre} | ${f.pct.toLocaleString("es-CL")}% | ${clp(f.cuota)} |`),
      `| **Total** | ${sumaPct.toLocaleString("es-CL")}% | **${clp(filas.reduce((s, f) => s + f.cuota, 0))}** |`,
    ].join("\n");

  return (
    <div className="prorrateo">
      <p className="ayuda">
        Escriba el gasto total del mes y el porcentaje (alícuota) de cada departamento según el reglamento de
        copropiedad. La lista de departamentos queda guardada para el próximo mes.
      </p>
      <div className="fila-campos">
        <label>
          Gasto común total del mes
          <input inputMode="numeric" placeholder="Ej: 4.500.000" value={total} onChange={(e) => setTotal(e.target.value)} />
        </label>
        <label>
          Recargo fondo de reserva (%)
          <input inputMode="decimal" value={fondoReserva} onChange={(e) => setFondoReserva(e.target.value)} />
        </label>
      </div>

      <table>
        <thead>
          <tr>
            <th>Unidad</th>
            <th>% prorrateo</th>
            <th>Monto</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {filas.map((f, i) => (
            <tr key={i}>
              <td>
                <input value={f.nombre} onChange={(e) => actualizar(i, "nombre", e.target.value)} />
              </td>
              <td>
                <input inputMode="decimal" value={f.porcentaje} placeholder="0,00" onChange={(e) => actualizar(i, "porcentaje", e.target.value)} />
              </td>
              <td className="monto">{clp(f.cuota)}</td>
              <td>
                <button className="quitar" title="Quitar" onClick={() => setUnidades((us) => us.filter((_, j) => j !== i))}>
                  ✕
                </button>
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td>Total</td>
            <td className={Math.abs(sumaPct - 100) > 0.01 ? "alerta" : ""}>{sumaPct.toLocaleString("es-CL")}%</td>
            <td className="monto">{clp(filas.reduce((s, f) => s + f.cuota, 0))}</td>
            <td></td>
          </tr>
        </tfoot>
      </table>
      {unidades.length > 0 && Math.abs(sumaPct - 100) > 0.01 && (
        <p className="alerta">
          Los porcentajes suman {sumaPct.toLocaleString("es-CL")}%, no 100%. El cálculo los ajusta en proporción, pero
          conviene revisarlos.
        </p>
      )}

      <div className="botones">
        <button onClick={() => setUnidades((us) => [...us, { nombre: `Depto ${us.length + 101}`, porcentaje: "" }])}>
          + Agregar unidad
        </button>
        <button onClick={() => navigator.clipboard.writeText(tablaTexto())}>Copiar tabla</button>
        <button className="primario" onClick={() => onEnviarAlChat(`Revisa este prorrateo de gastos comunes y redacta el aviso de cobro para los residentes:\n\n${tablaTexto()}`)}>
          Llevar al chat
        </button>
      </div>

      <details>
        <summary>Pegar lista de departamentos desde Excel</summary>
        <textarea
          rows={5}
          placeholder={"Depto 101\t1,25\nDepto 102\t1,30\n..."}
          value={pegado}
          onChange={(e) => setPegado(e.target.value)}
        />
        <button onClick={importar}>Reemplazar lista</button>
      </details>
    </div>
  );
}
