# Plan: Asistente de Administración — versión completa con datos reales

## Contexto
Hoy `asistente-arturo/` es un chat de IA + calculadora de prorrateo + atajos, protegido con una contraseña. No guarda datos: todo vive en el navegador. Arturo (administrador de edificios en Chile) necesita una herramienta de trabajo real: registrar sus edificios y residentes, emitir y cobrar gastos comunes, seguir reclamos y mantenciones, guardar actas y documentos, y **enviar** avisos (correo, PDF, WhatsApp) con recordatorios automáticos. Solo él usa la página.

Decisiones tomadas: Supabase (base de datos + login + archivos), Resend (correo), un solo usuario, se mantiene Next.js 16 + Claude Opus 5.5 y el deploy en Vercel.

## Arquitectura
- **Next.js 16 (App Router)**, Server Actions para escribir datos, rutas `/api/*` para chat, PDFs, correo y cron.
- **Supabase**: Postgres con RLS (solo usuarios autenticados), Auth email+contraseña con registro deshabilitado (una cuenta creada a mano para Arturo), Storage (bucket privado `documentos`). Cliente con `@supabase/ssr`; tipos generados con `generate_typescript_types`.
- **Login**: reemplaza `APP_PASSWORD`. `proxy.ts` pasa a refrescar la sesión de Supabase y redirigir a `/login`. Se eliminan `lib/auth.ts` y `app/api/login`.
- **Correo**: Resend (`resend` SDK). Requiere un dominio verificado (ej. `administracionarturo.cl`, ~USD 10/año) para escribir a residentes; mientras tanto, modo prueba que solo envía a Arturo.
- **PDF**: `@react-pdf/renderer` en el servidor.
- **WhatsApp**: enlaces `https://wa.me/56XXXXXXXXX?text=...` con el mensaje armado (gratis, Arturo aprieta enviar en su celular). Sin API de Meta.
- **Recordatorios**: Vercel Cron diario → `/api/cron/diario` protegido con `CRON_SECRET`.
- **IA**: el chat pasa a usar herramientas (tool runner de `@anthropic-ai/sdk` con `betaZodTool`) que consultan la base. La IA **nunca envía** correos ni borra datos: prepara borradores y Arturo confirma.

## Modelo de datos (migración Supabase `0001_inicial.sql`)
| Tabla | Campos clave |
|---|---|
| `edificios` | nombre, dirección, RUT comunidad, datos de transferencia, `fondo_reserva_pct`, `interes_mora_pct`, `dia_vencimiento`, `recordar_morosos` (bool, apagado por defecto) |
| `unidades` | edificio_id, número, tipo (depto/local/estacionamiento/bodega), `alicuota` |
| `personas` | unidad_id, nombre, rol (propietario/arrendatario), email, teléfono, RUT, `recibe_cobro` |
| `proveedores` | nombre, rubro, contacto, email, teléfono |
| `periodos` | edificio_id, año-mes, estado (borrador/emitido/cerrado) |
| `gastos` | periodo_id, categoría, descripción, monto, proveedor_id, documento_id |
| `cobros` | periodo_id, unidad_id, gasto común, fondo de reserva, saldo anterior, interés, total, vencimiento |
| `pagos` | unidad_id, fecha, monto, medio, comprobante (documento_id), nota |
| `reclamos` | edificio_id, unidad_id, título, descripción, estado (abierto/en curso/resuelto), prioridad, fotos |
| `mantenciones` | edificio_id, equipo, proveedor_id, frecuencia_meses, última y próxima fecha, obligatoria |
| `asambleas` | edificio_id, tipo (ordinaria/extraordinaria), fecha, lugar/enlace, tabla, estado, acta (texto), acuerdos |
| `documentos` | edificio_id, tipo (reglamento/acta/boleta/cotización/contrato/otro), nombre, `storage_path`, fecha |
| `envios` | tipo (correo/whatsapp), destinatario, asunto, estado, `resend_id`, referencia (cobro/asamblea/...), fecha — historial de todo lo enviado |

Vista `saldos_unidades` = Σ cobros − Σ pagos por unidad (base de la lista de morosos). Toda la lógica de dinero va en `lib/finanzas.ts` (funciones puras, en pesos enteros).

## Pantallas
- `/` **Hoy**: morosos y monto total adeudado, reclamos abiertos, mantenciones de los próximos 30 días, próximas asambleas, por edificio.
- `/edificios` y `/edificios/[id]` con pestañas:
  - **Unidades y residentes**: tabla editable + **importar desde Excel/CSV** (`xlsx`), validando que las alícuotas sumen 100%.
  - **Gastos comunes**: crear período del mes → cargar gastos (con boleta adjunta) → vista previa del prorrateo (reutiliza la lógica de `components/Prorrateo.tsx`, movida a `lib/finanzas.ts`) → **Emitir**: genera `cobros`, PDF por unidad, y pantalla de envío (correo a todos / WhatsApp uno por uno).
  - **Pagos y morosos**: registrar pago (con comprobante), estado de cuenta por unidad, lista de morosos con días de atraso e intereses, carta de cobranza (PDF + correo + WhatsApp).
  - **Reclamos**: lista con estados, fotos, respuesta redactada por IA.
  - **Mantenciones y proveedores**: calendario anual, marcar realizada (recalcula la próxima), adjuntar certificado.
  - **Asambleas**: convocatoria (IA redacta, PDF, envío a todos), registro de asistencia y acta.
  - **Documentos**: subir/ver PDFs y fotos; botón "preguntarle a la IA sobre este documento".
- `/asistente`: el chat actual, con herramientas sobre los datos.
- `/ajustes`: datos de Arturo (firma), modo prueba de correo, prueba de envío.

## Envíos (siempre con confirmación)
1. Arturo elige destinatarios → ve vista previa del correo/PDF → confirma.
2. `lib/correo.ts` envía con Resend (lotes, adjunto PDF, `Idempotency-Key` por cobro para no duplicar) y registra en `envios`.
3. WhatsApp: lista de residentes con botón "Abrir WhatsApp" por persona; al tocarlo se registra en `envios`.

## Recordatorios automáticos (`/api/cron/diario`, `vercel.json` cron 08:00 Chile)
- A Arturo, un correo resumen: mantenciones que vencen en 7 días, cobros que vencen hoy, morosos nuevos, reclamos abiertos hace más de 5 días.
- A residentes morosos: solo si el edificio tiene `recordar_morosos` activado, como máximo uno cada 15 días por unidad (control vía `envios`).

## IA con datos (`app/api/chat/route.ts`)
Herramientas: `listar_edificios`, `buscar_unidad` (por número o nombre), `estado_de_cuenta`, `listar_morosos`, `listar_reclamos`, `crear_reclamo`, `proximas_mantenciones`, `buscar_documentos`, `leer_documento` (descarga de Storage y lo pasa como bloque `document`), `preparar_borrador_correo` (devuelve un borrador que la UI muestra con botón "Revisar y enviar"). Se mantienen búsqueda web, `fallbacks: "default"`, streaming y `eager_input_streaming` con validación Zod. El prompt de `lib/prompt.ts` toma la firma y los edificios desde la base en vez de `PERFIL_ARTURO`.

## Fases (cada una se puede usar al terminarla)
1. **Base**: proyecto Supabase (MCP: `create_project` tras confirmar costo), migración, RLS, bucket, login Supabase, layout con navegación, CRUD de edificios/unidades/personas + importar Excel.
2. **Gastos comunes y pagos**: `lib/finanzas.ts` + pruebas, períodos, gastos, emisión, pagos, morosos, PDF de cobro.
3. **Envíos**: Resend + modo prueba, WhatsApp, historial `envios`.
4. **Reclamos, mantenciones, proveedores, asambleas, documentos** (Storage).
5. **IA con herramientas** + panel "Hoy".
6. **Recordatorios** (cron) y deploy en Vercel con variables de entorno.

## Archivos clave
- Nuevos: `supabase/migrations/0001_inicial.sql`, `lib/supabase/{server,client}.ts`, `lib/finanzas.ts`, `lib/correo.ts`, `lib/pdf/*.tsx`, `lib/herramientas-ia.ts`, `app/(app)/...` (páginas), `app/api/cron/diario/route.ts`, `app/api/pdf/[tipo]/route.ts`, `vercel.json`.
- Modificados: `proxy.ts`, `app/api/chat/route.ts`, `lib/prompt.ts`, `app/page.tsx` (pasa a `/asistente`), `README.md`, `.env.example` (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY` solo para cron, `RESEND_API_KEY`, `CORREO_REMITENTE`, `CRON_SECRET`, `ANTHROPIC_API_KEY`).
- Se eliminan: `lib/auth.ts`, `app/api/login/route.ts`.

## Verificación
- **Pruebas unitarias** (Vitest) de `lib/finanzas.ts`: prorrateo que cuadra al peso (redondeo con ajuste en la última unidad), alícuotas que no suman 100, saldo con pagos parciales, interés por atraso.
- **Datos de ejemplo** (`supabase/seed.sql`): 2 edificios, ~20 unidades, deudas, reclamos y mantenciones.
- **Recorrido en el navegador** (panel de vista previa) por cada fase: login → importar Excel → emitir mes → registrar pago → ver moroso → generar PDF → enviar correo en modo prueba (llega solo a Arturo) → abrir enlace de WhatsApp → crear reclamo desde el chat de IA.
- `next build` y `tsc` sin errores; `get_advisors` de Supabase sin alertas de seguridad (RLS activo en todas las tablas).
- Cron: llamar `/api/cron/diario` a mano con `CRON_SECRET` y revisar el correo resumen.
- Pruebas con la IA real solo cuando haya una `ANTHROPIC_API_KEY` (hoy no hay en esta máquina).

## Lo que necesita Arturo/tú (fuera del código)
- Clave de API de Claude con saldo; cuenta Resend + dominio propio verificado (DNS); la cuenta de Supabase (ya conectada) y Vercel (ya conectado).
- Planilla de residentes de cada edificio (Excel) para la carga inicial.
