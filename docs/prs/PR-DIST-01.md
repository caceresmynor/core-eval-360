# PR #11 — `DIST-01`: Distribución Real por Correo HTML (Resend) y WhatsApp 1-Clic (`wa.me`)

## 1. Resumen ejecutivo

Este PR habilita la distribución real de invitaciones y recordatorios de evaluación 360° por **Correo HTML corporativo (Resend)** y **WhatsApp 1-Clic (`wa.me`)**, manteniendo 100 % la Arquitectura Hexagonal, compatibilidad hacia atrás con archivos Excel de 7 columnas y cero PII/secretos en logs o `audit_logs`.

### Funcionalidades entregadas

1. **Migración incremental de BD (`migrations/0002_add_user_phone.sql`):**
   - Agrega `ALTER TABLE users ADD COLUMN phone text;` sin modificar `0001_initial.sql`.
   - Actualiza Drizzle (`schema.sqlite.ts`), entidad `User`, `IUserRepository` / `D1UserRepository` (`updatePhone`) y `SeedService` (números ficticios E.164 en 4 usuarios demo y `null` en `employee3@demo.example` para probar ambos flujos de WhatsApp).
   - `ImportService` (`POST /api/import`) y la plantilla `.xlsx` (`public/templates/core-eval-360-template.xlsx`) soportan dos columnas **estrictamente opcionales**: `EvaluatorPhone` y `EvaluateePhone`. Los archivos de 7 columnas siguen pasando con HTTP `200`; teléfonos malformados se reportan granularmente como `INVALID_PHONE` (`207 Multi-Status`).
2. **Correo HTML Corporativo (Resend) y TTL Diferenciado:**
   - Nuevo constructor puro `src/domain/services/email-template.ts`: correo HTML responsivo (CTA `#2563EB`, nombre del Tenant White-Label, proyecto, conteo de pendientes, enlace de respaldo y aviso de expiración/un solo uso) + versión texto plano.
   - `ResendMailer` maneja respuestas `403` (modo sandbox / dominio no verificado), `422`, `401` y `429` devolviendo `{ status: 'failed', delivered: false, errorReason }` sin lanzar excepciones no controladas ni filtrar `RESEND_API_KEY`.
   - Nuevo `RESEND_FROM_EMAIL` en `src/infra/config.ts` y `wrangler.jsonc` con default `"Evaluación 360° <onboarding@resend.dev>"`.
   - **TTL diferenciado:** `15 minutos` en auto-login (`POST /api/auth/magic-link`) vs. **72 horas** en invitaciones/recordatorios emitidos por `ADMIN` (`POST /api/admin/projects/:id/magic-links`), siempre de un solo uso y almacenados como hash SHA-256.
3. **Canales `email` / `whatsapp` / `both` y WhatsApp 1-Clic (`wa.me`):**
   - Utilidad pura `src/domain/services/whatsapp-link.ts`: genera `https://wa.me/{digitos}?text=...` si el evaluador tiene `phone`, o `https://wa.me/?text=...` (selector de contactos) si no tiene teléfono.
   - `GET /api/admin/projects/:id` incluye `pendingEvaluators` (`evaluatorId`, `evaluatorName`, `evaluatorEmail`, `evaluatorPhone`, `pendingCount`).
   - `POST /api/admin/projects/:id/magic-links` acepta `{ channel?: "email" | "whatsapp" | "both", evaluatorId?: string, isReminder?: boolean }` y registra `ADMIN_MAGIC_LINKS_ISSUED` o `ADMIN_REMINDERS_SENT` en `audit_logs` sin PII ni tokens.
4. **Centro de Distribución y Recordatorios en `AdminProjectsSection`:**
   - Resumen compacto de evaluadores pendientes, botón principal **«Enviar recordatorio por correo a pendientes»** y lista por evaluador con 3 acciones táctiles (`WhatsApp`, `Correo`, `Copiar enlace`), estados de entrega (`Enviado` / `Vista previa` / `Error de entrega`) y enlace directo **«Abrir WhatsApp»**.

## 2. Validaciones ejecutadas

- `pnpm audit --audit-level high` → **0 vulnerabilidades `HIGH`/`CRITICAL`**
- `pnpm format:check` → **OK**
- `pnpm typecheck` → **OK** (`worker`, `app`, `node`)
- `pnpm lint` → **OK** (0 errores, 0 warnings)
- `pnpm test` → **OK (17 suites, 90/90 tests en verde)**, incluyendo `tests/distribution.test.ts` y `tests/architecture.test.ts`.
- `pnpm build` → **OK** (`dist/core_eval_360/` + `dist/client/`)
- `npx wrangler d1 migrations apply core-eval-360-db --local` + `npx wrangler dev --local` (`workerd`) → flujo completo `seed` → `login` → `pendingEvaluators` → `channel: "whatsapp"` + `channel: "email"` con **0 excepciones**.

## 3. Configuración en Cloudflare (D1 + Resend)

### Paso 1: Aplicar la migración `0002` en Cloudflare D1

En Cloudflare Dashboard → **D1** → `core-eval-360-db` → **Console**, ejecuta:

```sql
ALTER TABLE users ADD COLUMN phone text;
```

### Paso 2: Activar envío real de correos con Resend (opcional)

En Cloudflare Dashboard → **Workers & Pages** → `core-eval-360` → **Settings → Variables and Secrets**:

1. Agrega el secreto `RESEND_API_KEY` con tu clave de Resend (`re_...`).
2. Cambia la variable `EMAIL_MODE` de `"preview"` a `"resend"`.
3. Opcionalmente ajusta `RESEND_FROM_EMAIL` (por defecto usa `"Evaluación 360° <onboarding@resend.dev>"` para pruebas sandbox; en producción usa tu dominio verificado, ej. `"Evaluación 360° <notificaciones@tu-dominio.com>"`).

## 4. Guía de prueba en Preview

1. Inicia sesión como **Administrador** (`admin@demo.example`) y entra a **Administración** (`/admin`).
2. Selecciona _Evaluación Anual 360° 2026_ y revisa la sección **Centro de Distribución y Recordatorios**:
   - Verifica que los evaluadores con teléfono muestran su número (`+50255500002`…) y _Sofía Operaciones_ muestra _Sin teléfono (selector WhatsApp)_.
   - Prueba **WhatsApp** en ambos tipos de evaluador y verifica que se abre `https://wa.me/...` con el mensaje prellenado y el enlace de 72h.
   - Prueba **Enviar recordatorio por correo a pendientes**, **Correo** individual y **Copiar enlace**.
3. En **Ingesta Masiva (.xlsx)**, descarga la plantilla actualizada (9 columnas) y comprueba que tanto archivos antiguos de 7 columnas como nuevos de 9 columnas funcionan correctamente.
