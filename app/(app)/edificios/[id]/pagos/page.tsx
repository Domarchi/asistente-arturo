import Link from "next/link";
import FormPago from "@/components/pagos/FormPago";
import TablaPagos from "@/components/pagos/TablaPagos";
import { cargarCuentas } from "@/lib/cuentas";
import { estadoCuenta } from "@/lib/finanzas";
import { clp, hoyChile } from "@/lib/formato";
import { supabaseServidor } from "@/lib/supabase/server";

const ULTIMOS = 20;

export default async function PaginaPagos({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { unidades, cobros, pagos, listaPagos } = await cargarCuentas(await supabaseServidor(), id);
  const hoy = hoyChile();
  const cuentas = unidades.map((u) => ({ u, c: estadoCuenta(cobros.get(u.id) ?? [], pagos.get(u.id) ?? [], hoy) }));
  const morosos = cuentas.filter(({ c }) => c.vencida > 0).sort((a, b) => b.c.vencida - a.c.vencida);
  const deuda = cuentas.reduce((s, { c }) => s + Math.max(c.saldo, 0), 0);
  const vencida = morosos.reduce((s, { c }) => s + c.vencida, 0);
  const pagadoMes = listaPagos.filter((p) => p.fecha.startsWith(hoy.slice(0, 7))).reduce((s, p) => s + p.monto, 0);
  const numero = new Map(unidades.map((u) => [u.id, u.numero]));
  const ultimos = [...listaPagos]
    .sort((a, b) => b.fecha.localeCompare(a.fecha) || b.creado_en.localeCompare(a.creado_en))
    .slice(0, ULTIMOS)
    .map((p) => ({ ...p, numero: numero.get(p.unidad_id)! }));

  return (
    <>
      <div className="resumen">
        <div className={vencida ? "alerta" : ""}><span className="numero-grande">{clp(vencida)}</span> deuda vencida</div>
        <div><span className="numero-grande">{clp(deuda)}</span> por cobrar en total</div>
        <div><span className="numero-grande">{clp(pagadoMes)}</span> pagado este mes</div>
      </div>

      <div className="tarjeta">
        <h3>Registrar un pago</h3>
        {unidades.length ? (
          <FormPago edificioId={id} hoy={hoy} unidades={cuentas.map(({ u, c }) => ({ id: u.id, numero: u.numero, saldo: c.saldo, nombres: u.personas.map((p) => p.nombre).join(", ") }))} />
        ) : (
          <p className="ayuda">Primero cargue las unidades del edificio.</p>
        )}
      </div>

      <div className="tarjeta">
        <h3>Morosos {morosos.length > 0 && <span className="etiqueta moroso">{morosos.length}</span>}</h3>
        {morosos.length === 0 ? (
          <p className="exito">✓ Nadie tiene deuda vencida.</p>
        ) : (
          <div className="tabla-scroll">
            <table className="tabla">
              <thead><tr><th>Unidad</th><th>Residentes</th><th className="monto">Días de atraso</th><th className="monto">Deuda vencida</th></tr></thead>
              <tbody>
                {morosos.map(({ u, c }) => (
                  <tr key={u.id}>
                    <td><Link href={`/edificios/${id}/pagos/${u.id}`}><b>{u.numero}</b></Link></td>
                    <td>{u.personas.map((p) => p.nombre).join(", ") || "—"}</td>
                    <td className="monto">{c.diasAtraso}</td>
                    <td className="monto alerta">{clp(c.vencida)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {morosos.length > 0 && <Link className="boton primario" href={`/edificios/${id}/pagos/cobranza`}>✉️ Enviar cartas de cobranza</Link>}
        <p><Link href={`/edificios/${id}/pagos/deudas`}>Cargar deudas anteriores a esta página</Link></p>
      </div>

      <div className="tarjeta">
        <h3>Últimos pagos</h3>
        <TablaPagos edificioId={id} pagos={ultimos} />
        {listaPagos.length > ULTIMOS && <p className="ayuda">Se muestran los últimos {ULTIMOS}. Los demás están en la cuenta de cada unidad.</p>}
      </div>

      <div className="tarjeta">
        <h3>Cuenta de cada unidad</h3>
        <div className="tabla-scroll">
          <table className="tabla">
            <thead><tr><th>Unidad</th><th>Residentes</th><th className="monto">Saldo</th></tr></thead>
            <tbody>
              {cuentas.map(({ u, c }) => (
                <tr key={u.id}>
                  <td><Link href={`/edificios/${id}/pagos/${u.id}`}>{u.numero}</Link></td>
                  <td>{u.personas.map((p) => p.nombre).join(", ") || "—"}</td>
                  <td className="monto">{c.saldo > 0 ? `Debe ${clp(c.saldo)}` : c.saldo < 0 ? <span className="exito">A favor {clp(-c.saldo)}</span> : "Al día"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
