# PR #9 — `QA-01` & `INF-02`: Cierre de Fase 4, Hardening SAST y Portabilidad AWS/Node.js 22 (`2.0.0-rc.1`)

## 1. Resumen ejecutivo

Este PR consolida y cierra el 100 % del backlog MVP Enterprise v2 (`2.0.0-rc.1`) completando:

- **`QA-01`:** Suite E2E integral de ciclo de negocio real (ingesta `.xlsx` idempotente → Magic Link → portal evaluador → borrador con intento de _Formula Injection_ → envío → exportación `.xlsx` sanitizada → trazabilidad `audit_logs` sin tokens ni PII) más matriz negativa exhaustiva de aislamiento Multi-Tenant y RBAC.
- **`INF-02`:** Runtime portable **Node.js 22** (`@hono/node-server`) montando exactamente la misma aplicación hexagonal Hono (`/api/*`) + assets SPA (`dist/client/`), `Dockerfile` multi-stage no-root con `HEALTHCHECK`, hardening **SAST (Opengrep v2.2.0)** + `pnpm audit` + `pnpm format:check` en GitHub Actions, guía `docs/MIGRATION_AWS_PG.md` y `README.md` ejecutivo/técnico.

## 2. Cobertura y resultados de pruebas (`QA-01`)

| Suite                         | Pruebas                              | Qué valida                                                                                                                                                                                                                |
| ----------------------------- | ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tests/e2e-lifecycle.test.ts` | 2 (ciclo completo + matriz negativa) | Flujo real Import → Magic Link → Evaluate (`=HYPERLINK(...)`) → Submit → Export `.xlsx` sanitizado → `audit_logs` sin PII; Tenant B `ADMIN` bloqueado (`404`/`207 CROSS_TENANT_FORBIDDEN`) y `EMPLOYEE` bloqueado (`403`) |
| `tests/node-runtime.test.ts`  | 1                                    | Runtime Node.js 22 sirviendo `/api/health` (`2.0.0-rc.1`) y fallback SPA con headers de seguridad                                                                                                                         |
| Resto de suites (14 archivos) | 80                                   | Architecture Fitness Test, seguridad HTTP, auth, constraints SQL, multi-tenant, seed, import/export, store dual, helpers admin, tema Light-First                                                                          |
| **Total**                     | **83 / 83 en verde (16 suites)**     | **0 fallos, 0 warnings**                                                                                                                                                                                                  |

## 3. Hardening DevSecOps (`INF-02`)

- **SAST con Opengrep (`v2.2.0`) en `.github/workflows/ci.yml`:**
  - Descarga determinista del binario oficial `opengrep_linux_x86` v2.2.0 (sin depender de tags inestables de Actions) con permisos mínimos `contents: read`.
  - Ejecuta el conjunto curado de reglas OWASP TypeScript/JavaScript en `.opengrep/rules.yml` (bloqueo de `eval`/`new Function`, `dangerouslySetInnerHTML`, `innerHTML`/`outerHTML`, importación de `xlsx`, `child_process` y SQL interpolado en `prepare`).
  - Validado localmente sobre `src/`: **83 archivos · 6 reglas · 0 hallazgos**.
- **Calidad y cadena de suministro en CI:** `pnpm format:check`, `pnpm audit --audit-level high`, `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build`, `pnpm build:node` y **Trivy** (`vuln,secret`, `HIGH,CRITICAL`).

## 4. Portabilidad real a Node.js 22 + Docker + AWS/PostgreSQL

- `src/infra/runtime/node-server.ts` y `scripts/build-node.ts`: empaquetan `dist/node/node-server.js` sin tocar la compilación de Cloudflare Workers (`pnpm build`).
- `Dockerfile` multi-stage (`node:22-slim`) + `.dockerignore`: usuario no-root `node`, `PORT=8080`, `HEALTHCHECK` contra `/api/health` y `node_modules` de producción únicamente.
- `docs/MIGRATION_AWS_PG.md`: pasos concretos para Drizzle `node-postgres`, PostgreSQL 16 Row-Level Security (RLS), AWS ECS Fargate / App Runner + ALB/WAF, `SesMailer` sobre `IMailer` y checklist de producción comercial.
- `README.md`: documentación ejecutiva y técnica actualizada en la raíz.

## 5. Validaciones ejecutadas

- `pnpm audit --audit-level high` → **0 vulnerabilidades `HIGH`/`CRITICAL`**
- `pnpm format:check` → **OK**
- `pnpm typecheck` → **OK** (`tsconfig.worker.json`, `tsconfig.app.json`, `tsconfig.node.json`)
- `pnpm lint` → **OK** (0 errores, 0 warnings)
- `pnpm test` → **OK (16 suites, 83/83 tests en verde)**
- `pnpm build && pnpm build:node` → **OK** (`dist/core_eval_360/`, `dist/client/`, `dist/node/node-server.js`)
- Opengrep v2.2.0 (`--config .opengrep/rules.yml --error --severity ERROR src/`) → **0 hallazgos**
- `npx wrangler dev --local` (`workerd`) → `/`, `/login`, `/evaluations`, `/admin` HTTP 200 HTML; `/api/health` HTTP 200 JSON con `"version": "2.0.0-rc.1"`
- `node dist/node/node-server.js` (Node.js 22) → `/` HTTP 200 HTML; `/api/health` HTTP 200 JSON con `"version": "2.0.0-rc.1"`

## 6. Pasos de verificación

1. En el Preview de Cloudflare del PR #9, consulta `/api/health` y confirma `"version": "2.0.0-rc.1"`, `"dbConnected": true` y `"schemaReady": true`.
2. Revisa los 3 jobs de GitHub Actions en el PR: **Quality & Build**, **Security Scan (Trivy)** y **SAST (Opengrep)**.
3. Opcionalmente en local con Docker: `docker build -t core-eval-360:2.0.0-rc.1 . && docker run --rm -p 8080:8080 core-eval-360:2.0.0-rc.1` y verifica `http://localhost:8080/api/health`.
