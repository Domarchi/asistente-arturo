# Asistente de Administración (para Arturo)

Página web privada para administrar edificios en Chile. La usa una sola persona.

**Qué hace hoy**
- **Hoy**: deuda vencida, reclamos, mantenciones y asambleas pendientes de cada edificio.
- **Edificios, unidades y residentes**, con importación desde Excel (.xlsx) o CSV.
- **Gastos comunes**: se crea el mes, se cargan los gastos (con su boleta) y se emite. El total se reparte según la alícuota y cuadra al peso, con fondo de reserva e interés por atraso. Genera un aviso de cobro en PDF por unidad.
- **Pagos y morosos**: pagos con comprobante, deuda vencida con días de atraso, estado de cuenta por unidad y carga de deudas anteriores al uso de la página.
- **Reclamos** con prioridad, fotos y respuesta al residente.
- **Mantenciones** periódicas con calendario de 12 meses y certificados, y **proveedores**.
- **Asambleas**: citación, asistencia por alícuota y acta en PDF.
- **Documentos** del edificio, en una carpeta privada.
- **Envíos**: avisos de cobro, cartas de cobranza, citaciones, respuestas y avisos generales por correo o WhatsApp, siempre con revisión previa, e historial. Parte en modo prueba: los correos llegan solo a Arturo.
- **Asistente de IA** que responde sobre los datos y documentos cargados, resuelve dudas de copropiedad y deja borradores de avisos, respuestas, reclamos, citaciones y actas. Nunca guarda, envía ni borra (necesita `ANTHROPIC_API_KEY`).
- **Resumen diario** por correo para Arturo, cerca de las 8:00, si hay algo pendiente. A los residentes nunca se les escribe solo.
- **Calculadora rápida** de prorrateo.

Está publicada en https://asistente-arturo.vercel.app; cómo agregar las claves y volver a publicar está en `docs/PUBLICAR.md`. El plan original está en `docs/PLAN.md`. El estado actual está en `docs/CONTINUAR.md`.

## Iniciarla en el computador

```bash
npm install
cp .env.example .env.local   # solo la primera vez; completa las claves
npx next dev -p 3123
```

Abre http://localhost:3123 y entra con el correo y la contraseña del usuario creado en Supabase.

## Claves (`.env.local`, nunca se suben ni se comparten)

| Variable | Para qué | Dónde se obtiene |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Base de datos y login | Supabase → Project Settings → API Keys |
| `ANTHROPIC_API_KEY` | Asistente de IA | https://platform.claude.com → API Keys (requiere saldo) |
| `RESEND_API_KEY`, `CORREO_REMITENTE` | Correos | https://resend.com. La clave basta para el modo prueba; el remitente necesita un dominio verificado |
| `SUPABASE_SECRET_KEY`, `CRON_SECRET` | Resumen diario automático | Supabase → API Keys / un texto largo al azar |
| `SUPABASE_DB_URL` | Solo para `npm run migrar` | Supabase → Connect → Session pooler |

## Usuario y seguridad

- El usuario se crea en Supabase → **Authentication → Users → Add user**. La página no tiene registro.
- En **Authentication → Sign In / Providers** debe estar desactivado **Allow new users to sign up**: las reglas de la base dan acceso a todo a cualquier usuario con sesión.
- Para responder, el asistente envía a Anthropic los datos que consulta (nombres, contactos, deudas, documentos), sin el RUT de las personas.
- Boletas y comprobantes van a una carpeta privada y se abren con enlaces que duran un minuto.

## Comandos

```bash
npm test          # pruebas de los cálculos de dinero, las planillas y las herramientas de la IA
npm run build     # compila la versión final
npm run migrar    # aplica los archivos nuevos de supabase/migrations
```

## Cómo se calcula

Toda la lógica de dinero está en `lib/finanzas.ts`, en pesos enteros:
- **Reparto**: proporcional a la alícuota; los pesos que sobran del redondeo van a las fracciones más altas.
- **Pagos**: cubren primero lo más antiguo.
- **Interés por atraso**: simple, proporcional a los días (mes de 30), sobre gasto común y fondo impagos, sin interés sobre interés. Se cobra al emitir el mes siguiente.
