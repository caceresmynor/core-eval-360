# SECURITY — Estándar de seguridad de core-eval-360

Este estándar está alineado con **OWASP ASVS 4.0.3** (objetivo: Nivel 2) y aplica a todo código, configuración y despliegue del producto. Cualquier excepción requiere aprobación explícita del Supervisor y debe documentarse en el PR correspondiente.

## 1. Modelo de amenazas Multi-Tenant

| Activo                           | Amenaza                                                 | Control                                                                                                                     |
| -------------------------------- | ------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Datos de evaluación de un Tenant | Acceso cruzado entre Tenants (IDOR / BOLA)              | `tenantId` derivado **solo** de la sesión; repositorios exigen `tenantId` explícito; pruebas negativas de fuga (ASVS V4.2). |
| Cuentas de usuario               | Toma de cuenta por Magic Link robado o reutilizado      | Tokens de un solo uso, expiración corta (≤ 15 min), hash SHA-256, comparación en tiempo constante (ASVS V2.7).              |
| Sesiones                         | Secuestro / fijación de sesión                          | Cookie `HttpOnly; Secure; SameSite=Lax`, rotación al autenticar, revocación (ASVS V3).                                      |
| Funciones administrativas        | Escalada de privilegios                                 | RBAC _default-deny_ en servidor (ASVS V4.1).                                                                                |
| Ingesta Excel                    | DoS por archivos grandes, _zip bombs_, datos maliciosos | Límite 10 MB, validación de tipo, límites de filas, validación Zod por fila (ASVS V12).                                     |
| Exportación Excel                | _Formula / CSV Injection_                               | Sanitización de celdas (ver §6).                                                                                            |
| Navegador                        | XSS, _clickjacking_, _sniffing_                         | CSP estricta, `frame-ancestors 'none'`, `nosniff`, React sin `dangerouslySetInnerHTML` (ASVS V5, V14.4).                    |
| Logs                             | Fuga de PII o credenciales                              | Redacción automática y prohibición de PII (ASVS V7.1).                                                                      |
| Cadena de suministro             | Dependencias vulnerables, secretos en repo              | Lockfile congelado, Trivy `vuln,secret` en CI, prohibición de `xlsx` npm (ASVS V14.2).                                      |

**Supuestos**: el atacante puede ser un usuario autenticado legítimo de otro Tenant, un evaluador con rol mínimo o un actor anónimo en Internet.

## 2. Autenticación y política de sesiones

- **Magic Links**:
  - Token aleatorio de ≥ 256 bits generado con `crypto.getRandomValues` (CSPRNG).
  - Se persiste únicamente `SHA-256(token)` en `magic_link_tokens.token_hash`.
  - Validación con **comparación en tiempo constante** sobre los hashes.
  - **Un solo uso** (`used_at` se marca atómicamente) y expiración ≤ 15 minutos.
  - Respuesta genérica en la solicitud de enlace (no revelar si el email existe).
- **Sesiones**:
  - Identificador aleatorio de ≥ 256 bits; en BD se guarda su hash.
  - Cookie: `HttpOnly`, `Secure`, `SameSite=Lax`, `Path=/`, prefijo `__Host-` en producción.
  - Expiración absoluta (por defecto 8 h) y por inactividad (por defecto 30 min).
  - Revocación explícita en _logout_ y revocación masiva por usuario (cambio de rol, baja).
  - Regeneración del identificador tras autenticación exitosa.
- **Rate limiting** en solicitud de Magic Link, verificación de token e ingesta (por IP hash y por email hash).

## 3. Autorización — RBAC _default-deny_

- Roles: `ADMIN` (gestión del Tenant), `MANAGER` (lectura de su equipo y proyectos asignados), `EMPLOYEE` (solo sus asignaciones como evaluador).
- Toda ruta `/api/*` excepto las públicas declaradas (`/api/health`, solicitud/verificación de Magic Link) exige sesión válida.
- Toda acción requiere un permiso **explícito**; ausencia de regla = **denegado** (`403`).
- El `tenantId` **nunca** se toma del body, query o path en operaciones autenticadas.
- Verificación de propiedad a nivel de objeto (asignación pertenece al evaluador y al Tenant de la sesión).

## 4. Validación de entrada y límites de payload

- Toda entrada se valida con **Zod** en la frontera HTTP (`@hono/zod-validator`), con esquemas `strict()` (rechazo de campos desconocidos).
- Límites de tamaño:
  - `multipart/form-data` de ingesta Excel: **10 MB**.
  - JSON general: **100 KB** (límite global por defecto en `bodyLimit`).
  - Campos de texto libre (`OPEN`): longitud máxima definida en esquema (por defecto 2.000 caracteres).
- Encabezados `Content-Type` verificados; respuestas `415` ante tipos no admitidos.

## 5. Manejo de errores

- Sobre estándar `{ success: false, error: { code, message, details? }, requestId }`.
- Errores no controlados → `500 INTERNAL_ERROR` con mensaje genérico. **Nunca** se devuelven _stack traces_, SQL, rutas ni mensajes internos.
- Cada respuesta incluye `X-Request-Id` para correlación con logs.

## 6. Exportación Excel — protección contra _Formula Injection_

- Toda celda de texto cuyo primer carácter sea `=`, `+`, `-`, `@`, tabulación (`\t`) o retorno de carro (`\r`) se prefija con una comilla simple (`'`) antes de escribirse.
- Se exportan valores, nunca fórmulas construidas a partir de datos de usuario.
- Librerías permitidas: `read-excel-file` y `write-excel-file`. **Prohibido** el paquete `xlsx` de npm.

## 7. Headers de seguridad HTTP

Aplicados globalmente por middleware (`src/api/middleware/security-headers.ts`):

| Header                         | Valor                                                                                                                                                                                                                           |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Content-Security-Policy`      | `default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; upgrade-insecure-requests` |
| `Strict-Transport-Security`    | `max-age=63072000; includeSubDomains; preload`                                                                                                                                                                                  |
| `X-Content-Type-Options`       | `nosniff`                                                                                                                                                                                                                       |
| `X-Frame-Options`              | `DENY`                                                                                                                                                                                                                          |
| `Referrer-Policy`              | `strict-origin-when-cross-origin`                                                                                                                                                                                               |
| `Permissions-Policy`           | `camera=(), microphone=(), geolocation=(), payment=()`                                                                                                                                                                          |
| `Cross-Origin-Opener-Policy`   | `same-origin`                                                                                                                                                                                                                   |
| `Cross-Origin-Resource-Policy` | `same-origin`                                                                                                                                                                                                                   |

Los assets estáticos servidos por Workers Static Assets reciben headers equivalentes vía `public/_headers`.

## 8. Logging y auditoría

- Logs estructurados JSON (`ILogger`) con `level`, `msg`, `requestId`, `timestamp` y contexto no sensible.
- **Redacción automática** de claves sensibles (`password`, `token`, `secret`, `cookie`, `authorization`, `email`, `answer`, …) y de patrones de email en valores.
- **Prohibido** registrar contraseñas, tokens, Magic Links, cookies, headers de autorización y PII.
- `audit_logs` (_append-only_) registra: inicio/cierre de sesión, solicitudes de Magic Link, ingestas, exportaciones, cambios de rol y de configuración del Tenant, accesos denegados relevantes. Metadatos sin PII, siempre con `tenant_id`, `actor_user_id` y `request_id`.
- Retención mínima de auditoría: 365 días (configurable por Tenant en fases futuras).

## 9. Cadena de suministro y DevSecOps

- `pnpm install --frozen-lockfile` en CI.
- Trivy (`fs`, escáneres `vuln,secret`, severidades `HIGH,CRITICAL`) bloquea el merge.
- ESLint con reglas de seguridad (`eslint-plugin-security`) y TypeScript estricto.
- SAST adicional (Opengrep/SARIF) planificado en `INF-02`.
- Secretos únicamente vía `wrangler secret` / gestor de secretos del proveedor; nunca en el repositorio.

## 10. Reporte de vulnerabilidades

Reportar de forma privada al equipo mantenedor mediante _GitHub Security Advisories_ del repositorio. No abrir issues públicos con detalles de explotación.
