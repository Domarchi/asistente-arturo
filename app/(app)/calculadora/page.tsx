"use client";

import { useRouter } from "next/navigation";
import Prorrateo from "@/components/Prorrateo";

export default function PaginaCalculadora() {
  const router = useRouter();
  return (
    <div className="pagina">
      <h1>Calculadora rápida de gastos comunes</h1>
      <Prorrateo
        onEnviarAlChat={(texto) => {
          sessionStorage.setItem("texto-para-chat", texto);
          router.push("/asistente");
        }}
      />
    </div>
  );
}
