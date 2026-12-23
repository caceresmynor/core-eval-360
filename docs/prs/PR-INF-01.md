# PR-INF-01 — Bootstrap Enterprise de `core-eval-360` (v2)

## Resumen ejecutivo

Se inicia el remake enterprise de `core-eval-360` como producto SaaS B2B Multi-Tenant y White-Label de evaluaciones 360°, con Arquitectura Hexagonal estricta sobre **Cloudflare Workers** (Static Assets + Hono API + React 19 + Tailwind CSS v4) y 100 % portable a **Docker + Node.js 22 + AWS + PostgreSQL**.

### Respaldo de v1

- Se creó la rama de respaldo `archive/v1-keystone` a partir del `main` anterior (`e248b98`) y **se subió exitosamente a `origin`** (`origin/archive/v1-keystone`), preservando íntegramente el código de la v1.
- En la rama de trabajo `feature/INF-01-enterprise-bootstrap` se eliminó el árbol anterior (KeystoneJS/Docker v1) para construir la base limpia de v2.

---

## Archivos creados

### Documentos rectores y gestión

- `AGENTS.md` — reglas obligatorias para futuras sesiones de agentes y PRs (White-Label, Arquitectura Hexagonal, Zero-Trust Multi-Tenant, prohibición de `xlsx`, manejo de errores/logs, idioma y flujo de trabajo).
- `docs/CONTEXT.md` — visión de producto, alcance del MVP Avanzado, modelo de datos portable (7 entidades + 3 tablas de seguridad), encabezados exactos de Excel y reglas de portabilidad SQL.
- `docs/SECURITY.md` — estándar de seguridad alineado a OWASP ASVS (modelo de amenazas Multi-Tenant, Magic Links + sesiones, RBAC _default-deny_, límites de payload, protección contra _Formula Injection_, CSP/HSTS/headers, logging y auditoría).
- `backlog.md` — backlog oficial v2 categorizado en `To-Do`, `Doing` (`INF-01`) y `Done`.

### Arquitectura Hexagonal (`src/`)

- **Shared (`src/shared/`):** `constants.ts` (versión `2.0.0-alpha`, límites 100 KB / 10 MB, enums, encabezados de Excel), `types.ts` (IDs nominales y `HealthResponse`), `envelope.ts` (sobres `SuccessEnvelope` / `ErrorEnvelope` y catálogo de códigos).
- **Domain (`src/domain/`):** `errors.ts` (`AppError`, `ValidationError`, `UnauthorizedError`, `ForbiddenError`, `NotFoundError`, `ConflictError`), `ports/` (`ILogger`, `IClock`, `IIdGenerator`, `index.ts` con placeholders documentados), `services/health-service.ts`.
- **Infra (`src/infra/`):** `config.ts` (validación Zod de bindings con default fail-secure), `logging/console-logger.ts` (JSON estructurado con redacción automática de secretos y PII), `system/system.ts` (Web Crypto UUID y reloj), y placeholders documentados en `db/`, `excel/` y `mail/`.
- **API (`src/api/`):** `app.ts` (_Composition Root_ Hono), `index.ts` (entrypoint Workers), `types.ts`, `routes/health.ts` (`GET /api/health`), y middlewares:
  - `middleware/request-id.ts` (correlación con validación anti log-injection y header `X-Request-Id`)
  - `middleware/security-headers.ts` (CSP estricta compatible con Vite build, HSTS, `nosniff`, `DENY`, `Permissions-Policy`, `Cache-Control: no-store`)
  - `middleware/request-context.ts` (validación Zod de bindings + logger por request)
  - `middleware/request-logger.ts` (access log sin query strings, headers ni body)
  - `middleware/payload-limit.ts` (100 KB por defecto, 10 MB reservado para `/api/import`)
  - `middleware/error-handler.ts` (`onError` sin fuga de _stack traces_ ni detalles internos + `notFound` JSON).
- **Web (`src/web/`):** SPA React 19 Mobile-First White-Label (`index.html`, `main.tsx`, `App.tsx`, `styles.css` con tokens `--brand-*`, `theme/brand.ts`, `i18n/es.ts`, `api/health.ts`, `hooks/use-health.ts`, `components/StatusRow.tsx`) y `public/_headers` + `public/favicon.svg`.

### Configuración, tests y CI DevSecOps

- `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`, `.nvmrc`, `.editorconfig`, `.gitignore`, `.dev.vars.example`.
- `tsconfig.base.json`, `tsconfig.json`, `tsconfig.worker.json`, `tsconfig.app.json`, `tsconfig.node.json` (modo ultra estricto: `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `erasableSyntaxOnly`).
- `vite.config.ts`, `vitest.config.ts`, `wrangler.jsonc` (SPA en Static Assets + `run_worker_first: ["/api/*"]`, sección `d1_databases` comentada lista para `DB-01`).
- `eslint.config.js` (flat config con `typescript-eslint` `strictTypeChecked` + `eslint-plugin-security` + fronteras de dominio y prohibición de `xlsx`), `prettier.config.js`, `.prettierignore`.
- Tests en `tests/`:
  - `health.test.ts` (contrato JSON de `/api/health`, `X-Request-Id`, `dbBound`, headers de seguridad, logs sin query strings)
  - `error-handler.test.ts` (errores internos → 500 sin _stack trace_, mapeo de `AppError`, 404 JSON, límite de payload 413, JSON malformado 400, fallo seguro de config)
  - `architecture.test.ts` (_Architecture Fitness Test_: escanea `src/domain/` contra `hono`, `drizzle-orm`, `@cloudflare/*`, `cloudflare:*`, módulos externos y prohibición de `xlsx` en código y `package.json`)
  - `security-headers.test.ts` (paridad de headers entre API y `public/_headers`)
  - `logger.test.ts` (redacción de secretos y PII)
- `.github/workflows/ci.yml` — permisos mínimos `contents: read`, `pnpm install --frozen-lockfile`, `typecheck`, `lint`, `test`, `build` y escaneo **Trivy** (`fs`, `vuln,secret`, severidades `HIGH,CRITICAL`, `exit-code: '1'`).

---

## Decisiones clave de arquitectura, seguridad y portabilidad

1. **Separación hexagonal verificada en dos capas:** ESLint (`no-restricted-imports` + `no-restricted-globals`) y `tests/architecture.test.ts` garantizan que `src/domain/` solo importe TypeScript puro y `src/shared/`.
2. **`@cloudflare/vite-plugin@^1.72.4` sobre `wrangler.jsonc`:** se fijó la serie 1.72 (compatible con Vite 8 y Wrangler 4) para que `wrangler.jsonc` sea la única fuente de verdad entre `vite dev`, `vite build` y `wrangler deploy`, evitando duplicar configuración.
3. **TypeScript `~6.0.3`:** se fijó la serie 6.0 por compatibilidad con el peer range de `typescript-eslint` (`<6.1.0`), habilitando `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes` y `erasableSyntaxOnly`.
4. **Tests en Node.js 22:** Vitest corre sobre Node.js 22 (no solo `workerd`) ejercitando la app Hono en memoria, lo que sirve como verificación continua de portabilidad hacia Docker/Node.js 22.
5. **CSP estricta sin `unsafe-inline` ni `unsafe-eval`:** `vite.config.ts` desactiva el inlining de assets (`assetsInlineLimit: 0`), `index.html` no contiene scripts ni estilos inline, y `tests/security-headers.test.ts` evita divergencias entre los headers de la API y `public/_headers`.
6. **White-Label seguro:** todos los colores/radios viven en tokens `--brand-*` (`src/web/styles.css`) y `applyBrandTheme` valida los valores con expresiones regulares lineales antes de aplicarlos vía CSSOM.

---

## Resultado de validaciones locales

| Comando             | Resultado                                           |
| ------------------- | --------------------------------------------------- |
| `pnpm typecheck`    | Pass (0 errores en `worker`, `app` y `node`)        |
| `pnpm lint`         | Pass (0 errores, 0 warnings con `--max-warnings=0`) |
| `pnpm format:check` | Pass                                                |
| `pnpm test`         | Pass (5 suites, 35/35 tests en verde)               |
| `pnpm build`        | Pass (`dist/core_eval_360/` + `dist/client/`)       |

---

## Pasos para probar en Preview de Cloudflare (y en local)

### Local

```bash
pnpm install --frozen-lockfile
cp .dev.vars.example .dev.vars
pnpm dev
```

1. Abrir la URL local de Vite y verificar la tarjeta **Estado del servicio**:
   - **API:** `Operativa`
   - **Base de datos:** `Pendiente de enlace` (`dbBound: false`, esperado hasta `DB-01`)
   - **Versión:** `2.0.0-alpha`
   - **Request ID:** UUID v4 visible y actualizable al pulsar **Actualizar**.
2. Comprobar el endpoint directamente:
   ```bash
   curl -i http://localhost:5173/api/health
   ```
   Verificar status `200`, JSON con `{ status, service, version, dbBound, requestId, timestamp }`, header `X-Request-Id` coincidente y headers de seguridad (`Content-Security-Policy`, `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`).

### Preview en Cloudflare Workers

1. Autenticarse con Wrangler (o conectar el repositorio a Cloudflare Workers Builds):
   ```bash
   pnpm wrangler login
   pnpm deploy:preview
   ```
2. Abrir la **Preview URL** generada por `wrangler versions upload` (funciona sin errores porque `d1_databases` está comentado hasta `DB-01`).
3. Verificar:
   - `/` carga la SPA Mobile-First y muestra el estado operativo desde `/api/health`.
   - Cualquier ruta de cliente (ej. `/evaluaciones`) resuelve al `index.html` de la SPA (`not_found_handling: "single-page-application"`).
   - `/api/health` responde `200` desde el Worker (`run_worker_first: ["/api/*"]`) y `/api/inexistente` responde `404` con sobre JSON estándar.
