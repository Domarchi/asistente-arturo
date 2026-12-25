/** Utilidades de formato para Chile (sin dependencias de servidor ni navegador). */

export const clp = (n: number | null | undefined) => {
  const pesos = Math.round(Number(n ?? 0));
  return (pesos < 0 ? "-$" : "$") + Math.abs(pesos).toLocaleString("es-CL");
};

/** Interpreta montos escritos a mano: "4.500.000", "$ 4500000" → 4500000. Los centavos (",50") se ignoran. */
export const leerPesos = (s: string | null | undefined) =>
  Number(String(s ?? "").trim().replace(/,\d{1,2}$/, "").replace(/[^\d-]/g, "")) || 0;

/** Interpreta porcentajes con coma o punto: "1,25" → 1.25. */
export const leerDecimal = (s: string | null | undefined) =>
  Number(String(s ?? "").trim().replace("%", "").replace(",", ".").replace(/[^\d.-]/g, "")) || 0;

export const pct = (n: number) => `${Number(n).toLocaleString("es-CL", { maximumFractionDigits: 4 })}%`;

/** Teléfono chileno a formato internacional para WhatsApp: "9 8765 4321" → "56987654321". Null si no es válido. */
export function telefonoWhatsApp(tel: string | null | undefined): string | null {
  if (!tel) return null;
  let d = tel.replace(/\D/g, "");
  if (d.startsWith("00")) d = d.slice(2);
  if (d.length === 9 && d.startsWith("9")) d = "56" + d; // celular sin código de país
  if (d.length === 8) d = "569" + d; // celular antiguo sin el 9
  return d.length >= 11 && d.length <= 15 ? d : null;
}

export function enlaceWhatsApp(tel: string | null | undefined, mensaje: string): string | null {
  const n = telefonoWhatsApp(tel);
  return n ? `https://wa.me/${n}?text=${encodeURIComponent(mensaje)}` : null;
}

export const fecha = (iso: string | null | undefined) =>
  iso ? new Date(iso.length === 10 ? iso + "T12:00:00" : iso).toLocaleDateString("es-CL", { timeZone: "America/Santiago" }) : "—";

export const nombreMes = (isoMes: string) =>
  new Date(isoMes.slice(0, 7) + "-15T12:00:00").toLocaleDateString("es-CL", { month: "long", year: "numeric" });

/** Fecha de hoy en Chile como YYYY-MM-DD. */
export const hoyChile = () => new Date().toLocaleDateString("sv-SE", { timeZone: "America/Santiago" });
