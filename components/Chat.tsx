"use client";

import { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import TarjetaBorrador from "@/components/TarjetaBorrador";
import { ATAJOS, TAREAS } from "@/lib/atajos";
import type { Borrador } from "@/lib/borradores";
import type { Adjunto, DocumentoElegido, EventoChat } from "@/lib/chat";

type Mensaje = {
  role: "user" | "assistant";
  text: string;
  attachments?: Adjunto[];
  adjuntosNombres?: string[];
  documento?: DocumentoElegido;
  borradores?: Borrador[];
};

const CLAVE_HISTORIAL = "chat-historial";
const MAX_PDF_BYTES = 3 * 1024 * 1024;
const MAX_ADJUNTOS = 4_250_000; // caracteres en base64: el hosting acepta hasta ~4,5 MB por envío
const nuevoId = () => crypto.randomUUID().slice(0, 8);
const peso = (as: Adjunto[] = []) => as.reduce((s, a) => s + a.data.length, 0);

/**
 * Prepara la conversación para enviarla: van los adjuntos más recientes que caben. De los demás solo se menciona el nombre,
 * para que muchas fotos en una misma conversación no impidan seguir.
 */
function paraEnviar(historial: Mensaje[]) {
  let queda = MAX_ADJUNTOS;
  return historial
    .toReversed()
    .map(({ adjuntosNombres, ...m }) => {
      if (!adjuntosNombres?.length) return m;
      if (m.attachments?.length && peso(m.attachments) <= queda) {
        queda -= peso(m.attachments);
        return m;
      }
      return { ...m, attachments: [], text: `${m.text}\n(Dato de la página: aquí se adjuntó ${adjuntosNombres.join(", ")}, que ya no está disponible)` };
    })
    .toReversed();
}

/** Achica las fotos del celular para que el envío sea liviano. */
async function imagenABase64(file: File): Promise<Adjunto> {
  const bitmap = await createImageBitmap(file);
  const escala = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * escala);
  canvas.height = Math.round(bitmap.height * escala);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
  return { id: nuevoId(), name: file.name, mediaType: "image/jpeg", data: dataUrl.split(",")[1] };
}

async function pdfABase64(file: File): Promise<Adjunto> {
  const buf = new Uint8Array(await file.arrayBuffer());
  let bin = "";
  for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return { id: nuevoId(), name: file.name, mediaType: "application/pdf", data: btoa(bin) };
}

export default function Chat({ documento: inicial = null }: { documento?: DocumentoElegido | null }) {
  const [mensajes, setMensajes] = useState<Mensaje[]>([]);
  const [texto, setTexto] = useState("");
  const [adjuntos, setAdjuntos] = useState<Adjunto[]>([]);
  const [documento, setDocumento] = useState(inicial);
  const [cargando, setCargando] = useState(false);
  const [estado, setEstado] = useState("");
  const [atajosAbiertos, setAtajosAbiertos] = useState(false);
  const [aviso, setAviso] = useState("");
  const finRef = useRef<HTMLDivElement>(null);
  const cajaRef = useRef<HTMLTextAreaElement>(null);
  const archivoRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const h = localStorage.getItem(CLAVE_HISTORIAL);
    const previos: Mensaje[] = h ? JSON.parse(h) : [];
    if (previos.length) setMensajes(previos);
    // Texto enviado desde otra pantalla (la calculadora).
    const pendiente = sessionStorage.getItem("texto-para-chat");
    sessionStorage.removeItem("texto-para-chat");
    if (pendiente) usarTexto(pendiente);
    // Pregunta escrita en la pantalla "Hoy": se envía de inmediato.
    const pregunta = sessionStorage.getItem("pregunta-para-chat");
    sessionStorage.removeItem("pregunta-para-chat");
    if (pregunta) enviar(pregunta, previos);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!mensajes.length) return; // al abrir la página todavía no se ha leído el historial: no pisarlo
    // Se guarda solo el texto (los adjuntos ocupan demasiado espacio).
    const liviano = mensajes.map(({ attachments: _, ...m }) => m);
    localStorage.setItem(CLAVE_HISTORIAL, JSON.stringify(liviano.slice(-60)));
    finRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [mensajes]);

  const usarTexto = (t: string) => {
    setTexto(t);
    setAtajosAbiertos(false);
    setTimeout(() => {
      const c = cajaRef.current;
      if (!c) return;
      c.focus();
      const i = t.indexOf("[");
      if (i >= 0) c.setSelectionRange(i, t.indexOf("]", i) + 1); // selecciona el primer [DATO] para reemplazarlo
    }, 50);
  };

  const elegirArchivos = async (files: FileList | null) => {
    if (!files) return;
    setAviso("");
    for (const f of Array.from(files)) {
      try {
        if (f.type === "application/pdf") {
          if (f.size > MAX_PDF_BYTES) {
            setAviso(`"${f.name}" es muy grande (máx. 3 MB). Puede enviar solo las páginas importantes o una foto.`);
            continue;
          }
          const a = await pdfABase64(f);
          setAdjuntos((as) => [...as, a]);
        } else if (f.type.startsWith("image/")) {
          const a = await imagenABase64(f);
          setAdjuntos((as) => [...as, a]);
        } else {
          setAviso(`"${f.name}": solo se aceptan PDF y fotos.`);
        }
      } catch {
        setAviso(`No se pudo leer "${f.name}".`);
      }
    }
    if (archivoRef.current) archivoRef.current.value = "";
  };

  const enviar = async (escrito = texto, previos = mensajes) => {
    const t = escrito.trim();
    if ((!t && adjuntos.length === 0) || cargando) return;
    if (peso(adjuntos) > MAX_ADJUNTOS) {
      setAviso("Son demasiados archivos para un solo mensaje. Quite algunos y mándelos en el siguiente.");
      return;
    }
    setAviso("");
    const nuevo: Mensaje = {
      role: "user",
      text: t,
      attachments: adjuntos,
      adjuntosNombres: adjuntos.map((a) => a.name),
      ...(documento ? { documento } : {}),
    };
    const historial = [...previos, nuevo];
    setMensajes([...historial, { role: "assistant", text: "" }]);
    setTexto("");
    setAdjuntos([]);
    setDocumento(null);
    setEstado("");
    setCargando(true);

    const respuesta: Mensaje = { role: "assistant", text: "" };
    const mostrar = () => setMensajes([...historial, { ...respuesta }]);
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: paraEnviar(historial) }),
      });
      if (res.status === 401) {
        window.location.href = "/login";
        return;
      }
      if (!res.ok || !res.body) throw new Error(String(res.status));
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let resto = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        const lineas = (resto + decoder.decode(value, { stream: true })).split("\n");
        resto = lineas.pop()!;
        for (const linea of lineas) {
          const e = JSON.parse(linea) as EventoChat;
          if (e.t === "estado") setEstado(e.v);
          else if (e.t === "borrador") respuesta.borradores = [...(respuesta.borradores ?? []), e.v];
          else if (e.t === "volver") respuesta.text = respuesta.text.slice(0, e.v);
          else {
            respuesta.text += e.v;
            setEstado("");
          }
        }
        mostrar();
      }
    } catch {
      respuesta.text = [respuesta.text, "⚠️ Se cortó la conexión. Revise su internet e intente de nuevo."].filter(Boolean).join("\n\n");
      mostrar();
    } finally {
      setCargando(false);
    }
  };

  const nuevaConversacion = () => {
    if (mensajes.length && !confirm("¿Empezar una conversación nueva? La actual se borrará de esta pantalla.")) return;
    setMensajes([]);
    localStorage.removeItem(CLAVE_HISTORIAL);
  };

  /** Anota que Arturo guardó un borrador, para que no se pueda guardar dos veces y la IA lo sepa. */
  const marcarListo = (i: number, j: number, listo: string) =>
    setMensajes((ms) => ms.map((m, k) => (k === i ? { ...m, borradores: m.borradores?.map((b, l) => (l === j ? { ...b, listo } : b)) } : m)));
  const buscarAdjunto = (id?: string) => (id ? mensajes.flatMap((m) => m.attachments ?? []).find((a) => a.id === id) : undefined);

  const grupos = [...new Set(ATAJOS.map((a) => a.grupo))];

  return (
    <div className="chat">
      <div className="barra-chat">
        <button onClick={() => setAtajosAbiertos((v) => !v)}>⚡ Atajos {atajosAbiertos ? "▴" : "▾"}</button>
        <button onClick={nuevaConversacion}>+ Conversación nueva</button>
      </div>
      {atajosAbiertos && (
        <div className="panel-atajos">
          {grupos.map((g) => (
            <div key={g} className="grupo">
              <h3>{g}</h3>
              {ATAJOS.filter((a) => a.grupo === g).map((a) => (
                <button key={a.titulo} onClick={() => usarTexto(a.texto)}>
                  {a.titulo}
                </button>
              ))}
            </div>
          ))}
        </div>
      )}
    <div className="contenido mensajes">
      {mensajes.length === 0 && (
        <div className="bienvenida">
          <h1>Hola, Arturo 👋</h1>
          <p>Cuénteme qué necesita, con sus palabras. Yo lo preparo y usted lo confirma con un botón.</p>
          <div className="tareas">
            {TAREAS.map((t) => (
              <button key={t.titulo} onClick={() => usarTexto(t.texto)}><b>{t.titulo}</b><span className="ayuda">{t.ayuda}</span></button>
            ))}
          </div>
          <p className="ayuda">Con el clip 📎 puede mandarme fotos o PDFs: comprobantes, boletas, cotizaciones, el reglamento.</p>
        </div>
      )}
      {mensajes.map((m, i) => (
        <div key={i} className={`burbuja ${m.role}`}>
          {!!m.adjuntosNombres?.length && (
            <div className="adjuntos-enviados">📎 {m.adjuntosNombres.join(", ")}</div>
          )}
          {m.documento && <div className="adjuntos-enviados">📄 {m.documento.nombre}</div>}
          {m.role === "assistant" ? (
            <>
              {/* Sin imágenes: cargarlas podría filtrar datos a otro sitio si un documento trae texto malicioso. */}
              {m.text && <ReactMarkdown remarkPlugins={[remarkGfm]} disallowedElements={["img"]}>{m.text}</ReactMarkdown>}
              {m.borradores?.map((b, j) => (
                <TarjetaBorrador key={j} borrador={b} adjunto={buscarAdjunto(b.adjunto)} espera={cargando} alListo={(v) => marcarListo(i, j, v)} />
              ))}
              {cargando && i === mensajes.length - 1
                ? (estado || !m.text) && <span className="pensando" role="status">{estado || "Pensando…"}</span>
                : m.text && <BotonCopiar texto={m.text} />}
            </>
          ) : (
            <p className="texto-usuario">{m.text}</p>
          )}
        </div>
      ))}
      <div ref={finRef} />
    </div>

    <div className="entrada">
      {aviso && <div className="alerta">{aviso}</div>}
      {(adjuntos.length > 0 || documento) && (
        <div className="chips">
          {documento && (
            <span className="chip">
              📄 {documento.nombre} ({documento.edificio})
              <button aria-label="Quitar documento" onClick={() => setDocumento(null)}>✕</button>
            </span>
          )}
          {adjuntos.map((a, i) => (
            <span key={i} className="chip">
              📎 {a.name}
              <button onClick={() => setAdjuntos((as) => as.filter((_, j) => j !== i))}>✕</button>
            </span>
          ))}
        </div>
      )}
      <div className="caja">
        <button className="clip" title="Adjuntar foto o PDF" onClick={() => archivoRef.current?.click()}>
          📎
        </button>
        <input ref={archivoRef} type="file" accept="image/*,application/pdf" multiple hidden onChange={(e) => elegirArchivos(e.target.files)} />
        <textarea
          ref={cajaRef}
          value={texto}
          rows={Math.min(10, Math.max(2, texto.split("\n").length))}
          placeholder={documento ? "¿Qué quiere saber de este documento?" : "Escriba aquí su consulta…"}
          onChange={(e) => setTexto(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !("ontouchstart" in window)) {
              e.preventDefault();
              enviar();
            }
          }}
        />
        <button className="enviar" onClick={() => enviar()} disabled={cargando || (!texto.trim() && adjuntos.length === 0)}>
          {cargando ? "…" : "Enviar"}
        </button>
      </div>
    </div>
    </div>
  );
}

function BotonCopiar({ texto }: { texto: string }) {
  const [ok, setOk] = useState(false);
  return (
    <button
      className="copiar"
      onClick={async () => {
        await navigator.clipboard.writeText(texto);
        setOk(true);
        setTimeout(() => setOk(false), 1500);
      }}
    >
      {ok ? "✓ Copiado" : "Copiar texto"}
    </button>
  );
}
