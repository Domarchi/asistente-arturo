import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Asistente de Administración",
  description: "Asistente de IA para la administración de edificios",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#1f4e5f" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es-CL">
      <body>{children}</body>
    </html>
  );
}
