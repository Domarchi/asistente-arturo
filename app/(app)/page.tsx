import Link from "next/link";
import PedirAlAsistente from "@/components/PedirAlAsistente";
import { fechaChile } from "@/lib/cuentas";
import { fechaHoraLarga } from "@/lib/fechas";
import { diasEntre } from "@/lib/finanzas";
import { clp, fecha, hoyChile } from "@/lib/formato";
import { cargarHoy, type PendientesEdificio } from "@/lib/hoy";
import { supabaseServidor } from "@/lib/supabase/server";

const VISIBLES = 5;
const hace = (dias: number) => (dias === 0 ? "hoy" : `hace ${dias} ${dias === 1 ? "día" : "días"}`);
const cuenta = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

/** Panel inicial: todo lo pendiente, por edificio. */
export default async function Hoy() {
  const supabase = await supabaseServidor();
  const [edificios, { data: ajustes }] = await Promise.all([cargarHoy(supabase), supabase.from("ajustes").select("nombre_administrador").maybeSingle()]);
  const hoy = hoyChile();
  const suma = (f: (e: PendientesEdificio) => number) => edificios.reduce((s, e) => s + f(e), 0);
  const vencida = suma((e) => e.vencida);
  const reclamos = suma((e) => e.reclamos.length);
  const mantenciones = suma((e) => e.mantenciones.length);
  const asambleas = suma((e) => e.asambleas.length);

  return (
    <div className="pagina">
      <h1>Hola, {ajustes?.nombre_administrador ?? "Arturo"} 👋</h1>
      {edificios.length === 0 ? (
        <div className="tarjeta">
          <p>Para empezar, agregue su primer edificio y cargue los departamentos (puede importarlos desde Excel).</p>
          <Link href="/edificios" className="boton primario">+ Agregar edificio</Link>
        </div>
      ) : (
        <>
          <PedirAlAsistente />
          <div className="resumen">
            <div className={vencida ? "alerta" : ""}><span className="numero-grande">{clp(vencida)}</span> deuda vencida</div>
            <div><span className="numero-grande">{reclamos}</span> {reclamos === 1 ? "reclamo pendiente" : "reclamos pendientes"}</div>
            <div><span className="numero-grande">{mantenciones}</span> {mantenciones === 1 ? "mantención por hacer" : "mantenciones por hacer"}</div>
            <div><span className="numero-grande">{asambleas}</span> {asambleas === 1 ? "asamblea próxima" : "asambleas próximas"}</div>
          </div>
          {edificios.map((e) => <Edificio key={e.id} e={e} hoy={hoy} />)}
        </>
      )}
    </div>
  );
}

function Edificio({ e, hoy }: { e: PendientesEdificio; hoy: string }) {
  const base = `/edificios/${e.id}`;
  const nada = !e.morosos.length && !e.reclamos.length && !e.mantenciones.length && !e.asambleas.length && !e.sinActa.length;
  return (
    <section className="tarjeta">
      <h2 className="titulo-edificio"><Link href={base}>{e.nombre}</Link> <span className="ayuda">{cuenta(e.unidades, "unidad", "unidades")}</span></h2>
      {e.unidades === 0 ? (
        <p className="ayuda">Todavía no tiene unidades. <Link href={base}>Cargarlas</Link></p>
      ) : (
        nada && <p className="exito">✓ No hay nada pendiente.</p>
      )}
      <div className="pendientes">
        <Lista titulo={`${cuenta(e.morosos.length, "moroso", "morosos")} · ${clp(e.vencida)}`} ruta={`${base}/pagos`} filas={e.morosos}>
          {(m) => (
            <li key={m.unidad_id}>
              <Link href={`${base}/pagos/${m.unidad_id}`}>{m.numero}</Link> {clp(m.vencida)}
              <span className="ayuda">{m.residentes[0] && `${m.residentes[0]} · `}{cuenta(m.diasAtraso, "día", "días")} de atraso</span>
            </li>
          )}
        </Lista>
        <Lista titulo={cuenta(e.reclamos.length, "reclamo pendiente", "reclamos pendientes")} ruta={`${base}/reclamos`} filas={e.reclamos}>
          {(r) => (
            <li key={r.id}>
              <Link href={`${base}/reclamos/${r.id}`}>{r.titulo}</Link>
              {(r.prioridad === "urgente" || r.prioridad === "alta") && <> <span className="etiqueta moroso">{r.prioridad}</span></>}
              <span className="ayuda">{r.unidades?.numero ?? "Espacio común"} · {hace(diasEntre(fechaChile(r.creado_en), hoy))}</span>
            </li>
          )}
        </Lista>
        <Lista titulo={cuenta(e.mantenciones.length, "mantención por hacer", "mantenciones por hacer")} ruta={`${base}/mantenciones`} filas={e.mantenciones}>
          {(m) => (
            <li key={m.id}>
              <Link href={`${base}/mantenciones`}>{m.equipo}</Link>
              {m.obligatoria && <> <span className="etiqueta">Obligatoria</span></>}
              {m.proxima_fecha < hoy ? <span className="alerta">Venció el {fecha(m.proxima_fecha)}</span> : <span className="ayuda">Toca el {fecha(m.proxima_fecha)}</span>}
            </li>
          )}
        </Lista>
        <Lista titulo={cuenta(e.asambleas.length, "asamblea próxima", "asambleas próximas")} ruta={`${base}/asambleas`} filas={e.asambleas}>
          {(a) => (
            <li key={a.id}>
              <Link href={`${base}/asambleas/${a.id}`}>Asamblea {a.tipo}</Link>
              <span className="ayuda">{fechaHoraLarga(a.fecha)}{a.lugar && ` · ${a.lugar}`}</span>
            </li>
          )}
        </Lista>
        <Lista titulo={cuenta(e.sinActa.length, "asamblea sin acta", "asambleas sin acta")} ruta={`${base}/asambleas`} filas={e.sinActa}>
          {(a) => (
            <li key={a.id}>
              <Link href={`${base}/asambleas/${a.id}`}>Asamblea {a.tipo}</Link>
              <span className="alerta">Fue el {fecha(a.fecha)}. Falta el acta.</span>
            </li>
          )}
        </Lista>
      </div>
    </section>
  );
}

function Lista<T>({ titulo, ruta, filas, children }: { titulo: string; ruta: string; filas: T[]; children: (fila: T) => React.ReactNode }) {
  if (!filas.length) return null;
  return (
    <div>
      <h3>{titulo}</h3>
      <ul>{filas.slice(0, VISIBLES).map(children)}</ul>
      {filas.length > VISIBLES && <p><Link href={ruta}>Ver {filas.length - VISIBLES} más</Link></p>}
    </div>
  );
}
