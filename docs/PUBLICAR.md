# La página en Vercel

**Publicada el 22-12-2026: https://asistente-arturo.vercel.app** (proyecto `asistente-arturo`, en la cuenta de Joaquin, equipo "domarchi's projects").

## Pendiente
- **Claves**: en Vercel solo están los dos datos públicos de Supabase. Por ahora solo hace falta `ANTHROPIC_API_KEY`; las de correo (`SUPABASE_SECRET_KEY`, `CRON_SECRET`, `RESEND_API_KEY`) quedaron para después.
- **Versión**: los cambios del 23-12-2026 (asistente con tarjetas) todavía no se publican.
- **Plan**: la cuenta tiene el plan gratis (Hobby), que según los términos de Vercel solo permite uso personal o no comercial (sección 4, revisado el 22-12-2026). Para el trabajo de Arturo corresponde Pro: USD 20 al mes más impuestos.

## Agregar las claves
1. En Vercel → `asistente-arturo` → **Settings → Environment Variables**, para **Production**, agregar las que faltan. Marcar como *Sensitive* las que dicen "secreta". No se pasan por el chat.
2. Volver a publicar: las claves nuevas no se usan hasta entonces.

## Volver a publicar
En esta carpeta: `npx vercel deploy --prod`. Los cambios hechos en el computador no aparecen en internet hasta publicar.
`npx vercel link` y `npx vercel env pull` modifican `.env.local`: no hace falta usarlos.

| Variable | ¿Secreta? | Sin ella |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | No | La página no abre |
| `SUPABASE_SECRET_KEY` | Sí | No sale el resumen diario |
| `CRON_SECRET` | Sí | No sale el resumen diario |
| `RESEND_API_KEY` | Sí | No salen correos |
| `CORREO_REMITENTE` | No | Solo funciona el modo prueba |
| `ANTHROPIC_API_KEY` | Sí | No responde la IA |

`CRON_SECRET` es un texto al azar de 16 caracteres o más. Se puede crear con `openssl rand -hex 32`.
`SUPABASE_DB_URL` no se sube: solo sirve para `npm run migrar` en el computador.

## Comprobar después de agregar las claves
- Abrir la dirección sin haber iniciado sesión: debe pedir correo y contraseña.
- Solo si se activó el correo: entrar, y en **Ajustes** escribir el correo de Arturo y apretar “Enviarme un correo de prueba” y “Enviarme el resumen ahora”. El aviso “Todavía no sale solo” debe haber desaparecido.
- Solo si se activó el correo: en Vercel, buscar la tarea `resumen-diario` entre las tareas programadas y ejecutarla una vez a mano. Debe responder 200.
- Hacer una pregunta al asistente.
