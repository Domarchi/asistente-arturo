import { Document, Page, Text, View, renderToBuffer } from "@react-pdf/renderer";
import { clp, fecha } from "@/lib/formato";
import { Cabecera, DatosTransferencia, e, type EdificioPdf } from "./estilos";

export type DatosCarta = {
  edificio: EdificioPdf;
  unidad: string;
  destinatarios: string[];
  hoy: string;
  firma: string;
  vencida: number;
  diasAtraso: number;
  detalle: { texto: string; vencimiento: string; monto: number }[];
};

export const pdfCartaCobranza = (d: DatosCarta) =>
  renderToBuffer(
    <Document title={`Carta de cobranza - Unidad ${d.unidad}`} language="es-CL">
      <Page size="LETTER" style={e.pagina}>
        <Cabecera edificio={d.edificio} titulo="Aviso de deuda de gastos comunes" lineas={[fecha(d.hoy)]} />
        <Text style={[e.negrita, { fontSize: 13 }]}>Unidad {d.unidad}</Text>
        {d.destinatarios.length > 0 && <Text>{d.destinatarios.join(", ")}</Text>}
        <Text style={{ marginTop: 14 }}>
          Junto con saludar, le informamos que al {fecha(d.hoy)} su unidad registra gastos comunes vencidos, con {d.diasAtraso}{" "}
          {d.diasAtraso === 1 ? "día" : "días"} de atraso. Este es el detalle:
        </Text>
        <View style={{ marginTop: 10 }}>
          {d.detalle.map((f) => (
            <View key={f.texto} style={e.fila} wrap={false}>
              <Text>{f.texto} (venció el {fecha(f.vencimiento)})</Text>
              <Text>{clp(f.monto)}</Text>
            </View>
          ))}
        </View>
        <View style={e.total} wrap={false}>
          <Text>Total vencido</Text>
          <Text>{clp(d.vencida)}</Text>
        </View>
        <Text style={{ marginTop: 14 }}>
          Le pedimos regularizar el pago a la brevedad. Si necesita acordar una forma de pago, contáctenos para conversarlo. Si ya pagó, por
          favor envíenos el comprobante para actualizar su cuenta.
        </Text>
        <DatosTransferencia datos={d.edificio.datos_transferencia} />
        <Text style={{ marginTop: 24 }}>Atentamente,</Text>
        <Text style={{ marginTop: 4 }}>{d.firma}</Text>
      </Page>
    </Document>,
  );
