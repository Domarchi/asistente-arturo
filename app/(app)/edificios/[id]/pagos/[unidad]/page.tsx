import Link from "next/link";
import { notFound } from "next/navigation";
import FormPago from "@/components/pagos/FormPago";
import TablaPagos from "@/components/pagos/TablaPagos";
import { fechaChile } from "@/lib/cuentas";
import { estadoCuenta } from "@/lib/finanzas";
import { clp, fecha, hoyChile, nombreMes } from "@/lib/formato";
import { supabaseServidor } from "@/lib/supabase/server";
import { todas } from "@/lib/supabase/todas";
import { MES_DEUDA_INICIAL, type Cobro, type Pago, type UnidadConPersonas } from "@/lib/tipos";

export default async function CuentaUnidad({ params }: { params: Promise<{ id: string; unidad: string }> }) {
  const { id, unidad: unidadId } = await params;
  const supabase = await supabaseServidor();
  const { data } = await supabase.from("unidades").select("*, personas(*)").eq("id", unidadId).eq("edificio_id", id).maybeSingle();
  if (!data) notFound();
  const unidad = data as UnidadConPersonas;
  const [cobros, pagos] = await Promise.all([
    todas<Cobro & { periodos: { mes: string; emitido_en: string | null } }>((d, h) =>
      supabase.from("cobros").select("*, periodos(mes, emitido_en)").eq("unidad_id", unidadId).order("id").range(d, h),
    ),
    todas<Pago>((d, h) => supabase.from("pagos").select("*").eq("unidad_id", unidadId).order("id").range(d, h)),
  ]);
  const hoy = hoyChile();
  const cuenta = estadoCuenta(cobros, pagos, hoy);

  const movimientos = [
    ...cobros.map((c) => ({
      id: c.id, dia: c.periodos.emitido_en ? fechaChile(c.periodos.emitido_en) : c.vencimiento, orden: c.periodos.mes, monto: c.total_mes,
      texto: `${c.periodos.mes === MES_DEUDA_INICIAL ? "Deuda anterior" : `Gasto común de ${nombreMes(c.periodos.mes)}`}${c.interes ? ` (incluye ${clp(c.interes)} de interés)` : ""}`, pdf: c.periodos.mes !== MES_DEUDA_INICIAL,
    })),
    ...pagos.map((p) => ({ id: p.id, dia: p.fecha, orden: p.creado_en, monto: -p.monto, texto: `Pago por ${p.medio === "deposito" ? "depósito" : p.medio}`, pdf: false })),
  ].sort((a, b) => a.dia.localeCompare(b.dia) || a.orden.localeCompare(b.orden));
  let saldo = 0;
  const conSaldo = movimientos.map((m) => ({ ...m, saldo: (saldo += m.monto) })).reverse();

  return (
    <>
      <p><Link href={`/edificios/${id}/pagos`}>← Pagos y morosos</Link></p>
      <h2>Unidad {unidad.numero}</h2>
      <p className="ayuda">{unidad.personas.map((p) => `${p.nombre} (${p.rol})`).join(", ") || "Sin residentes"}</p>
      <div className="resumen">
        <div>
          <span className="numero-grande">{clp(Math.abs(cuenta.saldo))}</span> {cuenta.saldo > 0 ? "de deuda total" : cuenta.saldo < 0 ? "a favor" : "de deuda: está al día"}
        </div>
        {cuenta.vencida > 0 && (
          <div className="alerta"><span className="numero-grande">{clp(cuenta.vencida)}</span> vencidos hace {cuenta.diasAtraso} {cuenta.diasAtraso === 1 ? "día" : "días"}</div>
        )}
      </div>
      <div className="tarjeta">
        <h3>Registrar un pago</h3>
        <FormPago edificioId={id} hoy={hoy} unidades={[{ id: unidad.id, numero: unidad.numero, saldo: cuenta.saldo, nombres: "" }]} />
      </div>
      <div className="tarjeta">
        <h3>Estado de cuenta</h3>
        {conSaldo.length === 0 ? (
          <p className="ayuda">Todavía no tiene cobros ni pagos.</p>
        ) : (
          <div className="tabla-scroll">
            <table className="tabla">
              <thead><tr><th>Fecha</th><th>Detalle</th><th className="monto">Cobro</th><th className="monto">Pago</th><th className="monto">Saldo</th></tr></thead>
              <tbody>
                {conSaldo.map((m) => (
                  <tr key={m.id}>
                    <td className="fecha">{fecha(m.dia)}</td>
                    <td>{m.texto} {m.pdf && <a href={`/api/pdf/cobro?id=${m.id}`} target="_blank">PDF</a>}</td>
                    <td className="monto">{m.monto > 0 && clp(m.monto)}</td>
                    <td className="monto">{m.monto < 0 && clp(-m.monto)}</td>
                    <td className="monto"><b>{clp(m.saldo)}</b></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      <div className="tarjeta">
        <h3>Pagos registrados</h3>
        <TablaPagos edificioId={id} pagos={[...pagos].sort((a, b) => b.fecha.localeCompare(a.fecha)).map((p) => ({ ...p, numero: unidad.numero }))} />
      </div>
    </>
  );
}
