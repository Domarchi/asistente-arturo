"use client";

import { useState } from "react";
import { registrarPago } from "@/app/(app)/edificios/[id]/pagos/actions";
import { ACEPTA_ARCHIVOS, conArchivo } from "@/lib/archivos";
import { clp } from "@/lib/formato";
import { MEDIOS_PAGO } from "@/lib/tipos";
import { useFormulario } from "@/lib/usar-formulario";

type UnidadPago = { id: string; numero: string; saldo: number; nombres: string };

export default function FormPago({ edificioId, hoy, unidades }: { edificioId: string; hoy: string; unidades: UnidadPago[] }) {
  const [unidadId, setUnidadId] = useState(unidades.length === 1 ? unidades[0].id : "");
  const { estado, pendiente, onSubmit } = useFormulario(conArchivo(edificioId, registrarPago.bind(null, edificioId)), {
    limpiar: true,
    alListo: () => unidades.length > 1 && setUnidadId(""),
  });
  const saldo = unidades.find((u) => u.id === unidadId)?.saldo;

  return (
    <form onSubmit={onSubmit} className="formulario">
      <div className="campos">
        <label>
          Unidad
          <select name="unidad_id" required value={unidadId} onChange={(e) => setUnidadId(e.target.value)}>
            <option value="" disabled>Elija la unidad…</option>
            {unidades.map((u) => <option key={u.id} value={u.id}>{u.numero}{u.nombres && ` — ${u.nombres}`}</option>)}
          </select>
        </label>
        <label>
          Monto {saldo !== undefined && <span>{saldo > 0 ? `(debe ${clp(saldo)})` : saldo < 0 ? `(tiene ${clp(-saldo)} a favor)` : "(está al día)"}</span>}
          <input name="monto" inputMode="numeric" placeholder="$" required />
        </label>
        <label>
          Fecha del pago
          <input name="fecha" type="date" defaultValue={hoy} max={hoy} required />
        </label>
        <label>
          Medio
          <select name="medio" defaultValue="transferencia">
            {MEDIOS_PAGO.map((m) => <option key={m} value={m}>{m === "deposito" ? "depósito" : m}</option>)}
          </select>
        </label>
        <label>
          Comprobante (opcional)
          <input type="file" name="archivo" accept={ACEPTA_ARCHIVOS} />
        </label>
        <label>
          Nota (opcional)
          <input name="nota" />
        </label>
      </div>
      {estado.error && <p className="alerta">{estado.error}</p>}
      {estado.mensaje && <p className="exito">✓ {estado.mensaje}</p>}
      <div className="botones"><button className="primario" disabled={pendiente}>{pendiente ? "Guardando…" : "Registrar pago"}</button></div>
    </form>
  );
}
