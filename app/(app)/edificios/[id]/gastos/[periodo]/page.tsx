import Link from "next/link";
import { notFound } from "next/navigation";
import DeshacerEmision from "@/components/gastos/DeshacerEmision";
import EmitirPeriodo from "@/components/gastos/EmitirPeriodo";
import ListaGastos from "@/components/gastos/ListaGastos";
import { calcularEmision, porNumero } from "@/lib/cuentas";
import { clp, fecha, nombreMes } from "@/lib/formato";
import { supabaseServidor } from "@/lib/supabase/server";
import { todas } from "@/lib/supabase/todas";
import { MES_DEUDA_INICIAL, type Cobro, type Gasto, type Periodo } from "@/lib/tipos";

export default async function PaginaPeriodo({ params }: { params: Promise<{ id: string; periodo: string }> }) {
  const { id, periodo: periodoId } = await params;
  const supabase = await supabaseServidor();
  const { data } = await supabase.from("periodos").select("*").eq("id", periodoId).eq("edificio_id", id).maybeSingle();
  if (!data || data.mes === MES_DEUDA_INICIAL) notFound();
  const periodo = data as Periodo;
  const gastos = await todas<Gasto>((d, h) =>
    supabase.from("gastos").select("*").eq("periodo_id", periodo.id).order("creado_en").order("id").range(d, h),
  );
  const { data: proveedores } = await supabase.from("proveedores").select("id, nombre").order("nombre");
  const borrador = periodo.estado === "borrador";

  return (
    <>
      <p><Link href={`/edificios/${id}/gastos`}>← Todos los meses</Link></p>
      <h2 className="titulo-mes">
        <span className="mayuscula">{nombreMes(periodo.mes)}</span> <span className={`etiqueta ${periodo.estado}`}>{borrador ? "En preparación" : "Emitido"}</span>
      </h2>
      <ListaGastos edificioId={id} periodoId={periodo.id} gastos={gastos} proveedores={proveedores ?? []} editable={borrador} />
      {borrador ? <VistaPrevia periodo={periodo} /> : <Cobros periodo={periodo} />}
    </>
  );
}

async function VistaPrevia({ periodo }: { periodo: Periodo }) {
  const e = await calcularEmision(await supabaseServidor(), periodo);
  return (
    <EmitirPeriodo
      periodoId={periodo.id}
      mes={nombreMes(periodo.mes)}
      vencimiento={periodo.vencimiento}
      totalGastos={e.totalGastos}
      suma={e.sumaAlicuotas}
      mesPosterior={e.mesPosterior && nombreMes(e.mesPosterior)}
      conInteres={e.calcular(true)}
      sinInteres={e.calcular(false)}
    />
  );
}

async function Cobros({ periodo }: { periodo: Periodo }) {
  const supabase = await supabaseServidor();
  const cobros = (
    await todas<Cobro & { unidades: { numero: string } }>((d, h) =>
      supabase.from("cobros").select("*, unidades(numero)").eq("periodo_id", periodo.id).order("id").range(d, h),
    )
  ).sort((a, b) => porNumero(a.unidades, b.unidades));
  const suma = (k: "gasto_comun" | "fondo_reserva" | "interes" | "total_mes") => cobros.reduce((s, c) => s + c[k], 0);
  return (
    <div className="tarjeta">
      <h3>Cobros emitidos</h3>
      <p className="ayuda">Emitidos el {fecha(periodo.emitido_en)}. Vencen el {fecha(periodo.vencimiento)}.</p>
      <div className="botones">
        <Link className="boton primario" href={`/edificios/${periodo.edificio_id}/gastos/${periodo.id}/envio`}>✉️ Enviar avisos</Link>
        <a className="boton" href={`/api/pdf/periodo?id=${periodo.id}`} target="_blank">📄 Todos los avisos en un PDF</a>
        <DeshacerEmision periodoId={periodo.id} mes={nombreMes(periodo.mes)} />
      </div>
      <div className="tabla-scroll">
        <table className="tabla numeros">
          <thead>
            <tr><th>Unidad</th><th>Gasto común</th><th>Fondo reserva</th><th>Interés</th><th>Total del mes</th><th>Saldo anterior</th><th></th></tr>
          </thead>
          <tbody>
            {cobros.map((c) => (
              <tr key={c.id}>
                <td><Link href={`/edificios/${periodo.edificio_id}/pagos/${c.unidad_id}`}>{c.unidades.numero}</Link></td>
                <td>{clp(c.gasto_comun)}</td>
                <td>{clp(c.fondo_reserva)}</td>
                <td>{clp(c.interes)}</td>
                <td><b>{clp(c.total_mes)}</b></td>
                <td>{clp(c.saldo_anterior)}</td>
                <td><a href={`/api/pdf/cobro?id=${c.id}`} target="_blank">PDF</a></td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td>Total</td><td>{clp(suma("gasto_comun"))}</td><td>{clp(suma("fondo_reserva"))}</td><td>{clp(suma("interes"))}</td><td>{clp(suma("total_mes"))}</td><td></td><td></td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}
