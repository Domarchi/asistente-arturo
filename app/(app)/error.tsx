"use client";

export default function ErrorApp({ retry }: { error: unknown; retry: () => void }) {
  return (
    <div className="pagina">
      <h1>Algo no funcionó</h1>
      <p>No se pudieron cargar los datos. Revise su conexión a internet e intente de nuevo.</p>
      <button className="primario" onClick={() => retry()}>Intentar de nuevo</button>
    </div>
  );
}
