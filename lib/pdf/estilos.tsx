import { StyleSheet, Text, View } from "@react-pdf/renderer";
import type { Edificio } from "@/lib/tipos";

export type EdificioPdf = Pick<Edificio, "nombre" | "direccion" | "comuna" | "rut" | "datos_transferencia">;

const ACENTO = "#1f4e5f";
export const e = StyleSheet.create({
  pagina: { padding: 40, fontSize: 10, fontFamily: "Helvetica", color: "#1d2a30", lineHeight: 1.4 },
  cabecera: { flexDirection: "row", justifyContent: "space-between", borderBottomWidth: 2, borderBottomColor: ACENTO, paddingBottom: 10, marginBottom: 14 },
  edificio: { fontSize: 15, fontFamily: "Helvetica-Bold", color: ACENTO, lineHeight: 1.3 },
  derecha: { textAlign: "right" },
  negrita: { fontFamily: "Helvetica-Bold" },
  suave: { color: "#5d6b70" },
  titulo: { fontSize: 11, fontFamily: "Helvetica-Bold", color: ACENTO, marginTop: 14, marginBottom: 4 },
  fila: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 3, borderBottomWidth: 0.5, borderBottomColor: "#ddd6c8" },
  total: { flexDirection: "row", justifyContent: "space-between", backgroundColor: ACENTO, color: "#ffffff", padding: 8, marginTop: 8, fontSize: 13, fontFamily: "Helvetica-Bold" },
  caja: { backgroundColor: "#e3edf0", padding: 10, marginTop: 14 },
});

export const Cabecera = ({ edificio, titulo, lineas }: { edificio: EdificioPdf; titulo: string; lineas: string[] }) => (
  <View style={e.cabecera}>
    <View style={{ maxWidth: 300 }}>
      <Text style={e.edificio}>{edificio.nombre}</Text>
      <Text style={e.suave}>{[edificio.direccion, edificio.comuna].filter(Boolean).join(", ")}</Text>
      {edificio.rut && <Text style={e.suave}>RUT {edificio.rut}</Text>}
    </View>
    <View style={e.derecha}>
      <Text style={e.negrita}>{titulo}</Text>
      {lineas.map((l) => <Text key={l}>{l}</Text>)}
    </View>
  </View>
);

export const DatosTransferencia = ({ datos }: { datos: string | null }) =>
  datos ? (
    <View style={e.caja} wrap={false}>
      <Text style={e.negrita}>Datos para transferir</Text>
      <Text>{datos}</Text>
    </View>
  ) : null;
