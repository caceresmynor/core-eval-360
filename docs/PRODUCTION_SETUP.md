# Guía Operativa de Puesta en Marcha — Producción (`core-eval-360-prod`)

Esta guía describe los pasos exactos para operar **dos entornos completamente aislados** en Cloudflare Workers + D1:

| Entorno      | Worker               | Base D1              | `APP_ENV`    | `DEMO_MODE` | `EMAIL_MODE` | Despliegue                                  |
| ------------ | -------------------- | -------------------- | ------------ | ----------- | ------------ | ------------------------------------------- |
| `demo` (def) | `core-eval-360`      | `core-eval-360-db`   | `demo`       | `true`      | `preview`    | Cloudflare Workers Builds                   |
| `production` | `core-eval-360-prod` | `core-eval-360-prod` | `production` | `false`     | `resend`     | GitHub Actions manual (`workflow_dispatch`) |

> **Regla fail-closed:** si `DEMO_MODE` falta, está vacío o tiene cualquier valor distinto de `"true"`, la aplicación opera como **producción segura** (endpoints demo devuelven `403 DEMO_MODE_DISABLED` y `POST /api/auth/magic-link` jamás devuelve tokens ni `previewUrl`).

---

## 1. Crear la base D1 de producción y actualizar `wrangler.jsonc`

1. Crea la base D1 dedicada:
   ```bash
   pnpm exec wrangler d1 create core-eval-360-prod
   ```
2. Copia el `database_id` UUID devuelto y reemplaza el placeholder `"00000000-0000-0000-0000-000000000000"` dentro de `env.production.d1_databases[0].database_id` en `wrangler.jsonc`.
3. Haz commit del cambio a `main` antes del primer despliegue productivo.

---

## 2. Dominio propio, SSL y correo transaccional (Resend)

1. Conecta tu dominio corporativo al Worker `core-eval-360-prod` desde **Cloudflare Dashboard → Workers & Pages → core-eval-360-prod → Settings → Domains & Routes**.
2. Verifica que el modo SSL/TLS de la zona esté en **Full (Strict)** y habilita **Always Use HTTPS**.
3. En **Resend**, verifica tu dominio emisor agregando en Cloudflare DNS los registros solicitados:
   - **SPF** (`TXT`)
   - **DKIM** (`TXT` / `CNAME`)
   - **DMARC** (`TXT` en `_dmarc.tudominio.com`, recomendando iniciar con `p=quarantine`)
4. Actualiza `env.production.vars.RESEND_FROM_EMAIL` en `wrangler.jsonc` con un remitente ASCII seguro de tu dominio verificado (ejemplo: `"Evaluacion 360 <no-reply@tudominio.example>"`).

---

## 3. Cargar secretos en Cloudflare y en GitHub Actions

### Secretos del Worker (`--env production`)

Ejecuta localmente (nunca subas valores reales al repositorio):

```bash
pnpm exec wrangler secret put RESEND_API_KEY --env production
pnpm exec wrangler secret put APP_BASE_URL --env production
```

- `RESEND_API_KEY`: clave API de producción en Resend con permiso de envío sobre tu dominio verificado.
- `APP_BASE_URL`: URL pública exacta del portal productivo (ejemplo: `https://eval.tudominio.example`, sin `/` final).

### Secretos del Environment `production` en GitHub

En **GitHub → Settings → Environments → `production`**:

1. Activa **Required reviewers** para exigir aprobación manual antes de cada despliegue.
2. Configura los secretos:
   - `CLOUDFLARE_API_TOKEN`: token con permisos mínimos (`Workers Scripts: Edit`, `D1: Edit`, `Account Settings: Read`).
   - `CLOUDFLARE_ACCOUNT_ID`: ID de tu cuenta de Cloudflare.

---

## 4. Primer despliegue y Bootstrap del primer SuperAdmin

1. Ve a **GitHub → Actions → Deploy Production → Run workflow**:
   - `confirm`: escribe exactamente **`DEPLOY_PROD`**.
   - `apply_migrations`: deja marcado **`true`** para aplicar las migraciones `0001`–`0005` en `core-eval-360-prod`.
   > El workflow compila con `CLOUDFLARE_ENV=production pnpm build` (necesario porque `@cloudflare/vite-plugin` incrusta el entorno destino dentro de `dist/core_eval_360/wrangler.json`) y falla automáticamente si `DEMO_MODE !== "false"` o si el `database_id` sigue siendo el placeholder.
2. Aprueba el job en el gate del entorno `production` si configuraste revisores.
3. Genera el SQL idempotente del primer tenant y SuperAdmin (cero comentarios `--`, listo para D1 Console o CLI):

   ```bash
   node --experimental-strip-types scripts/generate-prod-bootstrap.ts \
     --tenant "Nombre de tu Consultora" \
     --email "admin@tudominio.example" \
     --name "Nombre Admin" \
     --badge "C360" \
     --palette "blue"
   ```

4. Aplica ese SQL en **Cloudflare D1 Web Console** (`core-eval-360-prod`) o guárdalo en un archivo temporal fuera del repo y ejecútalo con:

   ```bash
   pnpm exec wrangler d1 execute core-eval-360-prod --remote --env production --file /tmp/bootstrap.sql
   rm -f /tmp/bootstrap.sql
   ```

5. Entra al portal productivo y solicita tu **Magic Link** con el correo del SuperAdmin creado.

---

## 5. Verificación post-despliegue y respaldos (D1 Time Travel)

1. Verifica `GET https://<tu-dominio>/api/health`:
   - Debe devolver HTTP `200`, `"appEnv": "production"`, `"demoMode": false`, `"dbBound": true`, `"dbConnected": true`, `"schemaReady": true`.
2. Verifica el bloqueo estricto de endpoints demo:
   - `POST https://<tu-dominio>/api/dev/seed` → HTTP `403` con `"code": "DEMO_MODE_DISABLED"`.
   - `POST https://<tu-dominio>/api/dev/reset` → HTTP `403` con `"code": "DEMO_MODE_DISABLED"`.
   - `GET https://<tu-dominio>/api/auth/demo-users` → HTTP `403` con `"code": "DEMO_MODE_DISABLED"`.
3. Verifica cabeceras de seguridad (`curl -sI https://<tu-dominio>/api/health`):
   - `Content-Security-Policy` (`style-src 'self'`), `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY` y `Referrer-Policy: strict-origin-when-cross-origin`.
4. Confirma que **D1 Time Travel** esté activo (Cloudflare guarda automáticamente historial de restauración por hasta 30 días en plan Paid / 7 días en Free):
   ```bash
   pnpm exec wrangler d1 time-travel info core-eval-360-prod --env production
   ```
5. Para respaldos lógicos periódicos adicionales:
   ```bash
   pnpm exec wrangler d1 export core-eval-360-prod --remote --env production --output backup-YYYYMMDD.sql
   ```
