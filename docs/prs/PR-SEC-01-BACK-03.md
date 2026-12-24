# PR-SEC-01-BACK-03 — Autenticación Magic Links, RBAC Default-Deny, Auditoría y APIs del Portal Evaluador / Admin

## Resumen ejecutivo

PR consolidado que implementa **SEC-01** y **BACK-03** sobre la Arquitectura Hexagonal estricta de `core-eval-360`:

- **Autenticación sin fricción (Magic Links) + Login PBKDF2 opcional + Sesiones seguras:**
  - Utilidades criptográficas Web Standard (`src/infra/security/crypto.ts` vía puerto `ICryptoService`): tokens CSPRNG de 32 bytes (base64url), hash `SHA-256` en BD (cero tokens en claro), PBKDF2-SHA256 (≥ 100.000 iteraciones + salt aleatorio) y comparación en tiempo constante.
  - Rate limiting persistente en BD (máx. 5 solicitudes por usuario/IP hash en ventana de 15 minutos → `429 TOO_MANY_REQUESTS`).
  - Cookie `ce360_session` con `HttpOnly`, `SameSite=Lax`, `Path=/` y `Secure` bajo HTTPS / producción.
  - Puerto `IMailer` con dos adaptadores portables: `DemoPreviewMailer` (modo `EMAIL_MODE=preview`) y `ResendMailer` vía Web Standard `fetch` (modo `EMAIL_MODE=resend`).
- **RBAC _default-deny_ y Aislamiento Multi-Tenant Zero-Trust:**
  - Middlewares `requireAuth()` y `requireRole(...allowedRoles)` en `src/api/middleware/auth.ts`.
  - Ninguna ruta autenticada acepta `tenantId` del cliente; siempre se deriva de la sesión verificada en servidor.
  - Eventos de seguridad y negocio registrados en `audit_logs` sin secretos, contraseñas, tokens ni texto de respuestas.
- **APIs del Portal Evaluador Dual y Panel Admin (`BACK-03`):**
  - `EvaluationService` (`GET /api/me/evaluations`, `PUT /api/assignments/:id/answers`, `POST /api/assignments/:id/submit`) diseñado para alimentar tanto la **Vista Matriz** como la **Vista Individual** con borrador autosave y bloqueo de re-envíos (`409`).
  - `AdminProjectService` (`GET /api/admin/projects`, `GET /api/admin/projects/:id`, `POST /api/admin/projects/:id/magic-links`) con métricas de completitud y emisión masiva o individual de Magic Links.
- **Configuración Cloudflare (`wrangler.jsonc`):**
  - Se agregó `"compatibility_flags": ["nodejs_compat"]` (heredado por `previews`) y `"EMAIL_MODE": "preview"` en root y `previews`.
  - Se eliminó la rama remota obsoleta `origin/feature/DB-01-DB-02-drizzle-d1-seed`.

---

## Tabla de Endpoints y Permisos RBAC

| Método | Endpoint                              | Autenticación              | Roles permitidos                            | Descripción                                                                                                                                                           |
| ------ | ------------------------------------- | -------------------------- | ------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST` | `/api/auth/magic-link`                | Pública                    | —                                           | Solicita Magic Link (rate-limit 5 / 15 min → `429`). En `EMAIL_MODE=preview` + `DEMO_MODE=true` devuelve `previewUrl`; en producción siempre responde genérico `200`. |
| `POST` | `/api/auth/verify`                    | Pública                    | —                                           | Valida token SHA-256 single-use (TTL 15 min), marca `used_at`, crea sesión (TTL 7 días) y emite cookie `ce360_session` `HttpOnly`.                                    |
| `POST` | `/api/auth/login`                     | Pública                    | —                                           | Login opcional con email + contraseña (PBKDF2-SHA256) y cookie `ce360_session`.                                                                                       |
| `POST` | `/api/auth/logout`                    | `requireAuth`              | Cualquiera                                  | Revoca la sesión (`revoked_at`), limpia cookie y registra `AUTH_LOGOUT`.                                                                                              |
| `GET`  | `/api/auth/me`                        | `requireAuth`              | Cualquiera                                  | Devuelve perfil del usuario autenticado y metadatos/branding del Tenant.                                                                                              |
| `GET`  | `/api/auth/demo-users`                | Pública (`DEMO_MODE=true`) | —                                           | Lista usuarios del Tenant demo (`id`, `name`, `email`, `role`) para selector rápido de UI. Devuelve `403` si `DEMO_MODE !== "true"`.                                  |
| `GET`  | `/api/me/evaluations`                 | `requireAuth`              | `ADMIN`, `MANAGER`, `EMPLOYEE`              | Payload unificado para Vista Dual (proyectos activos, competencias ordenadas con preguntas, asignaciones como evaluador, progreso y respuestas guardadas).            |
| `PUT`  | `/api/assignments/:id/answers`        | `requireAuth`              | Propietario (`evaluatorId === authUser.id`) | Guarda borrador/autosave de respuestas (`RATING` validado en `[scaleMin, scaleMax]`, `OPEN` ≤ 2.000 chars) sin marcar `COMPLETED`.                                    |
| `POST` | `/api/assignments/:id/submit`         | `requireAuth`              | Propietario (`evaluatorId === authUser.id`) | Valida preguntas obligatorias (`400` si faltan), cambia a `COMPLETED`, registra `ASSIGNMENT_SUBMITTED` y rechaza re-envíos con `409`.                                 |
| `GET`  | `/api/admin/projects`                 | `requireAuth`              | `ADMIN`, `MANAGER`                          | Lista proyectos del Tenant con métricas (`totalAssignments`, `completedAssignments`, `pendingAssignments`, `completionRate`).                                         |
| `GET`  | `/api/admin/projects/:id`             | `requireAuth`              | `ADMIN`, `MANAGER`                          | Detalle del proyecto y sus asignaciones dentro del Tenant.                                                                                                            |
| `POST` | `/api/admin/projects/:id/magic-links` | `requireAuth`              | `ADMIN`                                     | Emite Magic Links para un evaluador (`{ evaluatorId }`) o todos los pendientes del proyecto; devuelve `links` en `EMAIL_MODE=preview`.                                |

---

## Decisiones de seguridad (OWASP ASVS) y portabilidad

1. **Web Crypto API pura (`WebCryptoService`):** cero dependencias de `node:crypto` ni `bcrypt` nativo; corre idéntico en Cloudflare Workers (`workerd`) y Node.js 22.
2. **Rate limiting portable en BD:** contabiliza solicitudes recientes por `userId` y por `SHA-256(ip)` sobre `magic_link_tokens.created_at` (funciona tanto en D1 distribuido como en PostgreSQL, sin depender de memoria efímera del isolate).
3. **Un solo uso atómico:** `markUsed` actualiza con `WHERE used_at IS NULL`, evitando condiciones de carrera de replay.
4. **Cero fuga de PII/secretos en logs:** `audit_logs` nunca almacena tokens en claro, contraseñas ni texto de evaluaciones; el logger redacta automáticamente cualquier clave sensible.
5. **Dominio 100 % puro:** `AuthService`, `EvaluationService` y `AdminProjectService` no importan `hono`, `drizzle-orm`, `@cloudflare/*` ni `zod` (verificado por `tests/architecture.test.ts`).

---

## Validaciones ejecutadas

| Validación                             | Resultado                                                                                                                                                                                                                                      |
| -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm format:check`                    | Pass                                                                                                                                                                                                                                           |
| `pnpm typecheck`                       | Pass (0 errores en `worker`, `app` y `node`)                                                                                                                                                                                                   |
| `pnpm lint`                            | Pass (0 errores, 0 warnings)                                                                                                                                                                                                                   |
| `pnpm test`                            | Pass (**10 suites, 51 tests** — incluye Magic Link completo, replay `401`, expiración `401`, rate-limit `429`, PBKDF2 + logout, RBAC `403`, ownership `403`, Multi-Tenant `404`, Portal Evaluador Dual completo y `Architecture Fitness Test`) |
| `pnpm build`                           | Pass (`dist/core_eval_360/` + `dist/client/`)                                                                                                                                                                                                  |
| `npx wrangler dev --local` (`workerd`) | Pass (`GET /`, `GET /api/health`, `POST /api/dev/seed`, `GET /api/auth/demo-users` → `200`, 0 excepciones)                                                                                                                                     |

---

## Pasos rápidos de verificación

```bash
pnpm install --frozen-lockfile
pnpm db:migrate:local
pnpm build
npx wrangler dev --local
```

1. Sembrar datos demo:
   ```bash
   curl -s -X POST http://localhost:8787/api/dev/seed
   ```
2. Listar usuarios demo:
   ```bash
   curl -s http://localhost:8787/api/auth/demo-users
   ```
3. Solicitar Magic Link en modo preview y verificar sesión:
   ```bash
   curl -s -X POST http://localhost:8787/api/auth/magic-link \
     -H "Content-Type: application/json" \
     -d '{"email":"employee1@demo.example"}'
   ```
4. Usar el `token` del `previewUrl` en `POST /api/auth/verify` con `-c cookies.txt`, y consultar `GET /api/me/evaluations` con `-b cookies.txt`.
