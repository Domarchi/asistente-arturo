import { Document, Page, Text, View, renderToBuffer } from "@react-pdf/renderer";
import { clp, fecha, nombreMes } from "@/lib/formato";
import { NOMBRE_CATEGORIA, type CategoriaGasto, type Cobro } from "@/lib/tipos";
import { Cabecera, DatosTransferencia, e, type EdificioPdf } from "./estilos";

export type DatosAviso = {
  edificio: EdificioPdf;
  mes: string;
  emitido_en: string | null;
  gastos: { categoria: CategoriaGasto; monto: number }[];
  firma: string;
  cobros: (Cobro & { unidad: string; destinatarios: string[] })[];
};

const Fila = ({ texto, monto, negrita }: { texto: string; monto: number; negrita?: boolean }) => (
  <View style={negrita ? [e.fila, e.negrita] : e.fila}>
    <Text>{texto}</Text>
    <Text>{clp(monto)}</Text>
  </View>
);

function Aviso({ d, c }: { d: DatosAviso; c: DatosAviso["cobros"][number] }) {
  const totalGastos = d.gastos.reduce((s, g) => s + g.monto, 0);
  const porCategoria = new Map<CategoriaGasto, number>();
  for (const g of d.gastos) porCategoria.set(g.categoria, (porCategoria.get(g.categoria) ?? 0) + g.monto);
  const aPagar = c.saldo_anterior + c.total_mes;
  // Sale de lo cobrado, no de la alícuota actual, que pudo cambiar después de emitir.
  const participacion = totalGastos ? ((c.gasto_comun / totalGastos) * 100).toLocaleString("es-CL", { maximumFractionDigits: 2 }) : "0";

  return (
    <Page size="LETTER" style={e.pagina}>
      <Cabecera edificio={d.edificio} titulo="Aviso de cobro de gastos comunes" lineas={[nombreMes(d.mes), `Emitido el ${fecha(d.emitido_en)}`]} />

      <Text style={[e.negrita, { fontSize: 13 }]}>Unidad {c.unidad}</Text>
      {c.destinatarios.length > 0 && <Text>{c.destinatarios.join(", ")}</Text>}

      <Text style={e.titulo}>Su cobro</Text>
      <Fila texto={`Gasto común (${participacion}% del total)`} monto={c.gasto_comun} />
      {c.fondo_reserva > 0 && <Fila texto="Fondo de reserva" monto={c.fondo_reserva} />}
      {c.interes > 0 && <Fila texto="Interés por atraso" monto={c.interes} />}
      <Fila texto="Total del mes" monto={c.total_mes} negrita />
      {c.saldo_anterior > 0 && <Fila texto="Deuda anterior" monto={c.saldo_anterior} />}
      {c.saldo_anterior < 0 && <Fila texto="Saldo a su favor" monto={c.saldo_anterior} />}
      <View style={e.total}>
        <Text>{aPagar > 0 ? `Total a pagar hasta el ${fecha(c.vencimiento)}` : "Total a pagar"}</Text>
        <Text>{clp(Math.max(aPagar, 0))}</Text>
      </View>
      {aPagar < 0 && <Text style={{ marginTop: 4 }}>Le queda un saldo a favor de {clp(-aPagar)}.</Text>}

      <Text style={e.titulo}>Gastos del edificio en {nombreMes(d.mes)}</Text>
      {[...porCategoria].map(([categoria, monto]) => <Fila key={categoria} texto={NOMBRE_CATEGORIA[categoria]} monto={monto} />)}
      <Fila texto="Total de gastos" monto={totalGastos} negrita />

      <DatosTransferencia datos={d.edificio.datos_transferencia} />
      <Text style={[e.suave, { marginTop: 14 }]}>Saldos a la fecha de emisión. Si ya pagó, no considere este aviso.</Text>
      <Text style={{ marginTop: 10 }}>{d.firma}</Text>
    </Page>
  );
}

/** Un PDF con una hoja por cobro. */
export const pdfAvisosCobro = (d: DatosAviso) =>
  renderToBuffer(
    <Document title={`Gastos comunes ${nombreMes(d.mes)} - ${d.edificio.nombre}`} language="es-CL">
      {d.cobros.map((c) => <Aviso key={c.id} d={d} c={c} />)}
    </Document>,
  );
