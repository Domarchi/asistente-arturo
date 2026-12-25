"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

/** Pestañas de la ficha de un edificio. Se agregan más a medida que se construyen los módulos. */
export const PESTANAS = [
  { ruta: "", titulo: "Unidades y residentes" },
  { ruta: "/gastos", titulo: "Gastos comunes" },
  { ruta: "/pagos", titulo: "Pagos y morosos" },
  { ruta: "/reclamos", titulo: "Reclamos" },
  { ruta: "/mantenciones", titulo: "Mantenciones" },
  { ruta: "/asambleas", titulo: "Asambleas" },
  { ruta: "/documentos", titulo: "Documentos" },
  { ruta: "/envios", titulo: "Envíos" },
  { ruta: "/datos", titulo: "Datos del edificio" },
];

export default function Pestanas({ id }: { id: string }) {
  const actual = usePathname();
  const base = `/edificios/${id}`;
  const barra = useRef<HTMLDivElement>(null);
  // En el celular las pestañas no caben: se desplaza hasta la que está abierta.
  useEffect(() => {
    const b = barra.current;
    const activa = b?.querySelector<HTMLElement>(".activa");
    if (b && activa) b.scrollLeft = activa.offsetLeft - b.offsetLeft - 20;
  }, [actual]);
  return (
    <div className="pestanas" ref={barra}>
      {PESTANAS.map((p) => {
        const href = base + p.ruta;
        const activa = p.ruta === "" ? actual === base : actual.startsWith(href);
        return (
          <Link key={p.ruta} href={href} className={activa ? "activa" : ""}>
            {p.titulo}
          </Link>
        );
      })}
    </div>
  );
}
