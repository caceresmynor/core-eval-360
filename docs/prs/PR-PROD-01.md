# PR #24 (`PROD-01`): Separación de Entornos `demo` vs. `production` y Guardia `DEMO_MODE`

## Resumen

Separa explícitamente los entornos **`demo`** (por defecto en `wrangler.jsonc`, preservando el despliegue continuo actual en Cloudflare Workers Builds) y **`production`** (`env.production`, `core-eval-360-prod`), reforzando el modo fail-closed de `DEMO_MODE` en backend y frontend, agregando el generador SQL idempotente para el primer SuperAdmin, un workflow manual de despliegue con gate de confirmación y la guía operativa `docs/PRODUCTION_SETUP.md`.

**Alcance garantizado:**

- Cero cambios de esquema SQL / migraciones D1 (`0001`–`0005` intactas).
- Cero ruptura del despliegue `demo` actual.
- Arquitectura hexagonal intacta (`src/domain/` 100 % puro).
- Cero atributos `style=` inline en `src/web/` (CSP estricta).
- Cero secretos o correos reales hardcodeados.

## Archivos creados / modificados

### Nuevos

- `scripts/generate-prod-bootstrap.ts` — generador CLI autocontenido (compatible con `node --experimental-strip-types` sin nuevas dependencias) con validación Zod, escape SQL seguro y salida idempotente sin comentarios `--` para crear el primer tenant y usuario `ADMIN` + `is_superadmin = 1`.
- `.github/workflows/deploy-production.yml` — workflow manual (`workflow_dispatch`) asociado al `environment: production`, exige `confirm == "DEPLOY_PROD"`, ejecuta todo el pipeline de calidad/auditoría/build + chequeo cero `style=` inline, aplica migraciones opcionalmente y despliega con `--env production`.
- `docs/PRODUCTION_SETUP.md` — runbook operativo en español (creación D1, dominio/SSL/Resend, secretos Cloudflare y GitHub, primer SuperAdmin, verificación post-deploy y D1 Time Travel).
- `tests/prod-env-isolation.test.tsx` — pruebas de aislamiento fail-closed, `403 DEMO_MODE_DISABLED`, no filtración de `previewUrl`, `GET /api/health`, SSR de `LoginPage`/`AdminPage` y ejecución real en SQLite del SQL bootstrap.
- `docs/prs/PR-PROD-01.md` — esta documentación.

### Modificados

- `wrangler.jsonc` — entorno por defecto etiquetado `APP_ENV: "demo"` (manteniendo `DEMO_MODE: "true"` y binding actual `core-eval-360-db`); agregado `env.production` (`core-eval-360-prod`, `APP_ENV: "production"`, `DEMO_MODE: "false"`, `EMAIL_MODE: "resend"`, `database_id` placeholder documentado).
- `src/shared/constants.ts`, `src/shared/types.ts`, `src/shared/envelope.ts` — `APP_ENVIRONMENTS`, `appEnv`/`demoMode` en `HealthResponse` y código de error `DEMO_MODE_DISABLED`.
- `src/infra/config.ts` — helpers puros fail-closed `isDemoMode(env)` y `getAppEnv(env)`; `loadConfig` usa ambos directamente (sin fallar ante valores inesperados como `"1"` o `""`).
- `src/domain/errors.ts` y `src/api/middleware/error-handler.ts` — `DemoModeDisabledError` mapeado a HTTP `403 DEMO_MODE_DISABLED`.
- `src/api/routes/dev-seed.ts` y `src/api/routes/auth.ts` — devuelven `403 DEMO_MODE_DISABLED` con log estructurado `demo.endpoint.blocked` (sin PII) cuando `!demoMode`.
- `src/domain/services/health-service.ts`, `src/api/routes/health.ts` y `src/web/api/health.ts` — exponen y validan `appEnv` y `demoMode` en `GET /api/health`.
- `src/web/pages/LoginPage.tsx` y `src/web/pages/AdminPage.tsx` — consultan `GET /api/health` con fallback fail-closed (`demoMode = false`), ocultan controles demo y `previewUrl` cuando `demoMode === false`, y evitan llamadas `403` innecesarias a `/api/auth/demo-users` en producción.
- `tests/health.test.ts` y `tests/seed.test.ts` — actualizados con `appEnv`, `demoMode` y `DEMO_MODE_DISABLED`.
- `backlog.md` — `PROD-01` registrado en `Done` con enlace al PR #24.

## Decisiones clave

1. **Fail-closed real en `config.ts`:** `isDemoMode` devuelve `true` exclusivamente si `env?.DEMO_MODE === 'true'`; cualquier valor distinto (`undefined`, `""`, `"false"`, `"1"`, `"TRUE"`) evalúa a `false` sin lanzar excepciones de arranque.
2. **Detección de `demoMode` vía `GET /api/health`:** elimina las peticiones `GET /api/auth/demo-users` en producción que antes ensuciaban la consola con `403`.
3. **Script bootstrap sin dependencias extra:** usa únicamente `node:crypto`, `node:url` y `zod` ya instalado, ejecutable directamente con `node --experimental-strip-types scripts/generate-prod-bootstrap.ts`.
4. **Canal operativo en producción preservado:** `POST /api/auth/magic-link` jamás expone tokens/URLs en modo producción, mientras que el Centro de Distribución administrativo (`ADMIN` autenticado) conserva WhatsApp 1-Clic y Copiar enlace para evaluadores Solo-WhatsApp.
5. **Compilación por entorno con `@cloudflare/vite-plugin`:** se verificó en dry-run que `wrangler deploy --env production` usa el config redirigido `dist/core_eval_360/wrangler.json` generado por Vite, por lo que el workflow compila con `CLOUDFLARE_ENV=production pnpm build`, valida en Node que `DEMO_MODE === "false"`, `APP_ENV === "production"`, `name === "core-eval-360-prod"` y `database_id` real antes de migrar y desplegar.

## Validaciones

- `pnpm format`, `! rg -n 'style=' src/web/` (**0 ocurrencias**), `pnpm audit --audit-level high`, `pnpm format:check`, `pnpm typecheck`, `pnpm lint`, `pnpm test` (**27 archivos, 144/144 pruebas en verde**) y `pnpm build`: **exitosos**.
- `CLOUDFLARE_ENV=production pnpm build && npx wrangler deploy --dry-run`: confirmó `name: core-eval-360-prod`, `DB: core-eval-360-prod`, `APP_ENV: "production"`, `DEMO_MODE: "false"`, `EMAIL_MODE: "resend"`.
- Verificación local con `npx wrangler dev --local` en modo `demo` (`DEMO_MODE=true`) y override `DEMO_MODE=false` (`--var DEMO_MODE:false --var APP_ENV:production`).
