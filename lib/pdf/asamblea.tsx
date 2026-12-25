import { Document, Page, Text, View, renderToBuffer } from "@react-pdf/renderer";
import { fechaHoraLarga } from "@/lib/fechas";
import { fecha, hoyChile, pct } from "@/lib/formato";
import type { Asamblea } from "@/lib/tipos";
import { Cabecera, e, type EdificioPdf } from "./estilos";

type Datos = { edificio: EdificioPdf; asamblea: Asamblea; firma: string };
const separado = { marginTop: 14 };

const Seccion = ({ titulo, texto }: { titulo: string; texto: string | null }) =>
  texto ? (
    <>
      <Text style={e.titulo} minPresenceAhead={30}>{titulo}</Text>
      {texto.split("\n").map((l, i) => <Text key={i}>{l || " "}</Text>)}
    </>
  ) : null;

export const pdfConvocatoria = ({ edificio, asamblea: a, firma }: Datos) =>
  renderToBuffer(
    <Document title={`Citación a asamblea ${a.tipo} - ${edificio.nombre}`} language="es-CL">
      <Page size="LETTER" style={e.pagina}>
        <Cabecera edificio={edificio} titulo={`Citación a asamblea ${a.tipo}`} lineas={[fecha(hoyChile())]} />
        <Text>Estimados copropietarios:</Text>
        <Text style={separado}>Por la presente, se les cita a asamblea {a.tipo} de copropietarios de {edificio.nombre}, que se realizará en la siguiente oportunidad:</Text>
        <View style={e.caja} wrap={false}>
          <Text><Text style={e.negrita}>Fecha: </Text>{fechaHoraLarga(a.fecha)}</Text>
          {a.lugar && <Text><Text style={e.negrita}>Lugar: </Text>{a.lugar}</Text>}
        </View>
        <Seccion titulo="Tabla" texto={a.tabla} />
        <Text style={separado}>Si no puede asistir, puede enviar a un representante.</Text>
        <Text style={{ marginTop: 24 }}>Atentamente,</Text>
        <Text style={{ marginTop: 4 }}>{firma}</Text>
      </Page>
    </Document>,
  );

export const pdfActa = ({ edificio, asamblea: a, firma }: Datos) =>
  renderToBuffer(
    <Document title={`Acta de asamblea ${a.tipo} - ${edificio.nombre}`} language="es-CL">
      <Page size="LETTER" style={e.pagina}>
        <Cabecera edificio={edificio} titulo={`Acta de asamblea ${a.tipo}`} lineas={[fecha(a.fecha)]} />
        <Text><Text style={e.negrita}>Fecha: </Text>{fechaHoraLarga(a.fecha)}</Text>
        {a.lugar && <Text><Text style={e.negrita}>Lugar: </Text>{a.lugar}</Text>}
        {a.asistencia_pct !== null && <Text><Text style={e.negrita}>Asistencia: </Text>{pct(a.asistencia_pct)} de los derechos</Text>}
        <Seccion titulo="Tabla" texto={a.tabla} />
        <Seccion titulo="Acta" texto={a.acta} />
        <Seccion titulo="Acuerdos" texto={a.acuerdos} />
        <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 60 }} wrap={false}>
          {["Presidencia", "Secretaría", "Administración"].map((x) => (
            <View key={x} style={{ width: 155, borderTopWidth: 1, borderTopColor: "#1d2a30", paddingTop: 4 }}>
              <Text style={{ textAlign: "center" }}>{x}</Text>
            </View>
          ))}
        </View>
        <Text style={[e.suave, { marginTop: 20 }]}>{firma}</Text>
      </Page>
    </Document>,
  );
