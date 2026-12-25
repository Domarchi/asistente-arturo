# Estado del proyecto (23-12-2026)

Página de administración de edificios en Chile para Arturo (suegro del usuario). Plan aprobado completo: `docs/PLAN.md`.

## Hecho
- **Fase 1**, probada en el navegador con sesión iniciada: edificios, unidades, residentes, importar Excel/CSV, ajustes.
- **Fase 2**, probada igual: meses, gastos con boleta, vista previa, emisión, deshacer emisión, PDF de cobro, pagos con comprobante, morosos y estado de cuenta.
- **Deudas anteriores** (agregado al plan): Pagos y morosos → “Cargar deudas anteriores”. Probada en el navegador, con interés real de un atraso de 30 días.
- **Fase 3**, probada en el navegador con un servidor de correo simulado (nunca con Resend real): avisos de cobro, cartas de cobranza en PDF, WhatsApp, pestaña “Envíos” y prueba de correo en Ajustes.
- **Fase 4**, probada en el navegador (correos contra el servidor simulado): proveedores, documentos, reclamos con fotos y respuesta, mantenciones con calendario, asambleas con citación y acta en PDF.
- **Fase 5**, probada en el navegador con una IA y un correo simulados (nunca con claves reales): panel “Hoy”, chat con herramientas sobre los datos, borradores, avisos generales y “Preguntar a la IA” por un documento.
- **Fase 6**: resumen diario por correo para Arturo, probado en la versión compilada (hora UTC, correo simulado). **Publicada el 22-12-2026** en https://asistente-arturo.vercel.app: pide iniciar sesión, corre en São Paulo y la tarea `resumen-diario` está activa, pero responde 401 hasta que exista `CRON_SECRET`.
- **El asistente como centro de la página (23-12-2026)**: prepara pagos, gastos, reclamos, mantenciones y mensajes de WhatsApp en tarjetas que Arturo corrige y guarda con un botón, con la foto adjunta. Está en la pantalla "Hoy". Probado en el navegador con una base local aparte y una IA simulada. **Todavía sin publicar** y nunca probado con la IA real.
- Los datos de prueba se borraron: la base quedó vacía.
- Supabase: proyecto `asistente-administracion` (ref `wrstgxabromkorozpodj`, São Paulo), en la cuenta de Arturo, no en la de RELEVO.
- `0001_inicial.sql` aplicada desde el editor SQL y registrada en `public._migraciones`. Las fases 2 a 6 no necesitaron migraciones nuevas.
- `.env.local` tiene solo la URL y la clave pública. `SUPABASE_SECRET_KEY` todavía es el texto de ejemplo (`sb_secret_...`).

## Seguridad
- El registro público de Supabase ("Allow new users to sign up") quedó DESACTIVADO el 22-12-2026. Debe seguir así: las políticas
  dan acceso a todo a cualquier usuario con sesión. Se verifica en `/auth/v1/settings` (`disable_signup` debe ser `true`).

## Sin probar
- Un correo real con Resend: faltan `RESEND_API_KEY` y el correo de Arturo en Ajustes. Probar primero con Ajustes → “Enviarme un correo de prueba”.
- El chat de IA nunca se probó con una clave real (`ANTHROPIC_API_KEY` vacía). El simulador prueba la conexión y las herramientas, no la calidad de las respuestas: con la clave, probar una pregunta de cada tipo y revisar los textos.
- Que al cerrar sesión se borre el historial del chat del navegador (`components/Navegacion.tsx`).
- Entrar con la cuenta de Arturo en la página publicada, y la tarea diaria real. `/api/cron/diario` se probó hasta el control del secreto; el envío se probó con la sesión de Arturo, porque falta `SUPABASE_SECRET_KEY`.
- `npm run migrar` nunca se ejecutó (`SUPABASE_DB_URL` sin completar).

## Decisiones de la fase 2
- Redondeo: los pesos sobrantes van a las fracciones más altas, no todos a la última unidad como decía el plan (así nadie se desvía más de $1).
- Los gastos de un mes vencen, por defecto, el día configurado del mes siguiente. Se puede cambiar antes de emitir.
- Solo se puede deshacer el último mes emitido, porque los siguientes dependen de él.
- Las deudas anteriores se guardan como un período `cerrado` con mes reservado `2000-01-01` (`MES_DEUDA_INICIAL` en `lib/tipos.ts`). Toda consulta que liste meses debe excluirlo.

## Decisiones de la fase 3
- Todo correo pasa por “Revisar” y luego “Enviar”. El servidor vuelve a calcular cada mensaje y no lo envía si el monto o el correo cambiaron desde la vista previa.
- Modo prueba: todo va al correo de Arturo, máximo 5 por vez, y se anota como `prueba` (no cuenta como aviso enviado). No se puede quitar sin `CORREO_REMITENTE` con dominio propio.
- Se envía de a uno porque el envío en lote de Resend no admite adjuntos. El plan gratis permite 100 correos por día y 3.000 por mes: al llegar al límite se detiene y dice cuántos faltaron.
- `Idempotency-Key` = clic de envío + aviso + persona. Protege los reintentos; un reenvío a propósito sí sale, con advertencia de repetido.
- `estado = 'abierto_whatsapp'` solo indica que se abrió WhatsApp, no que se envió.
- Para probar sin enviar: iniciar con `RESEND_BASE_URL` apuntando a un servidor local.

## Decisiones de la fase 4
- Las horas de asambleas se escriben y muestran en hora de Chile (`aInstante` / `aHoraLocal` en `lib/fechas.ts`); en la base quedan como instante.
- La citación agrupa por correo o teléfono: quien tiene depto, bodega y estacionamiento recibe una sola. Vienen marcados solo los propietarios.
- La lista de asistencia no se guarda aparte: se escribe en el acta y su % en `asistencia_pct`.
- `mantenciones` guarda solo la última y la próxima fecha. El historial son los certificados en Documentos.
- Los adjuntos de gastos, pagos y reclamos se ven en Documentos, pero se borran desde su origen.
- Antes de enviar se compara el texto completo del mensaje con el que se vio en pantalla (reemplaza la comparación del monto).

## Decisiones de la fase 5
- La IA solo lee. Sus herramientas (`lib/ia/herramientas.ts`) reciben el acceso de `soloLectura()`, que no tiene forma de guardar, cambiar ni borrar, y ninguna envía.
- Lo que redacta (aviso, respuesta, reclamo, asamblea, acta) es un borrador en el navegador: el botón abre el formulario normal ya relleno y Arturo guarda o envía. Cambio respecto del plan: `crear_reclamo` tampoco guarda, es otro borrador.
- Para un formulario nuevo: agregar el tipo en `lib/borradores.ts`, poner `<RellenarBorrador tipo="…" />` dentro del formulario y crear la herramienta.
- Avisos generales: pestaña Envíos → “Escribir un aviso”, con o sin IA. El texto no se guarda en la base; en el historial queda el asunto.
- `/api/chat` responde una línea JSON por evento (`EventoChat` en `lib/chat.ts`). Máximo 15 vueltas por respuesta; si se corta a la mitad, repite esa parte hasta 2 veces.
- Los datos que la IA consulta (nombres, contactos, deudas, documentos) se envían a Anthropic para responder. El RUT de las personas no se incluye. El chat no muestra imágenes de la web, para que un documento malicioso no pueda filtrar datos.
- Para probar sin clave: iniciar con `ANTHROPIC_BASE_URL` apuntando a un servidor local.

## Decisiones de la fase 6
- El resumen le llega solo a Arturo, y solo si hay algo pendiente. Se anota en `envios` como `resumen` y sale una vez por día; el pedido a mano desde Ajustes se anota como `prueba`.
- Cambio respecto del plan: a los morosos **no** se les escribe automáticamente, por la regla de que ningún correo a residentes sale sin confirmación. `recordar_morosos` hace que el resumen avise a qué unidades no se les ha escrito en 15 días, con enlace a la pantalla de revisión.
- “Morosos nuevos” son los que se atrasaron desde el resumen anterior: si un día falla, no se pierden.
- `vercel.json` usa `schedules` (beta) y no `crons`, que Vercel considera antiguo y solo acepta hora UTC. Vercel no reintenta si falla. En el plan gratis puede salir hasta 15 minutos después de las 8:00.
- Las rutas de `.vercelignore` empiezan con `/`: sin la barra, `supabase` también excluiría `lib/supabase`.

## Decisiones del asistente (23-12-2026)
- Joaquin decidió dejar el correo para después. Sin `RESEND_API_KEY` la página oculta las opciones de correo (`ConfigCorreo.activo`) y todo sale por WhatsApp. Si más adelante se usa Resend, debe ser una cuenta distinta a la de Daybook.
- La IA sigue sin poder guardar: la tarjeta (`components/TarjetaBorrador.tsx`) llama a la acción normal de la página cuando Arturo aprieta el botón. Para una tarjeta nueva: agregar el tipo en `DIRECTOS` (`lib/borradores.ts`), su acción en `GUARDAR` y la herramienta `preparar_…`.
- Cada adjunto del chat lleva un `id` que la IA indica en la tarjeta. Las fotos no se guardan en el historial: al recargar la página hay que elegirlas de nuevo.
- Por el límite de ~4,5 MB por envío, al servidor van solo los adjuntos más recientes que caben (`paraEnviar` en `components/Chat.tsx`).
- Antes de preparar un pago o un gasto se busca uno igual ya guardado y la tarjeta lo advierte.
- Un gasto en un mes que no existe crea ese mes al guardarlo (`guardarGastoDelMes`). En un mes ya emitido se rechaza.

## Sigue
Agregar `ANTHROPIC_API_KEY` en Vercel (es la única necesaria por ahora) y volver a publicar: `docs/PUBLICAR.md`. Después, probar el asistente con la IA real, incluida la lectura de fotos de comprobantes y boletas, y cargar los datos reales de Arturo.

## Reglas acordadas
- No pedir claves ni contraseñas por el chat; van en `.env.local`.
- El conector de Supabase de Claude apunta a la cuenta de RELEVO: no usarlo para este proyecto.
- Correos a residentes siempre con confirmación de Arturo; la IA nunca envía ni borra.
- Supabase devuelve máximo 1000 filas por consulta: para sumar dinero, usar `todas()` (`lib/supabase/todas.ts`).
