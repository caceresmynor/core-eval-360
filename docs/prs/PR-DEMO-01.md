# PR #10 — `DEMO-01`: Reinicio seguro de datos demo (`POST /api/dev/reset`)

## 1. Resumen ejecutivo

Agrega la capacidad de **reiniciar los datos de demostración** (`slug = "demo-org"`) desde el Panel de Administración (exclusivo para `ADMIN` en entornos con `DEMO_MODE=true`), permitiendo volver a mostrar el flujo inicial de onboarding con base vacía (**«Cargar datos de demostración»**) en `/login` sin intervención manual en la base de datos.

## 2. Cambios principales

- **Puerto y adaptador D1 (Arquitectura Hexagonal estricta):**
  - `src/domain/ports/repositories.ts`: nuevo método `deleteBySlugCascade(slug: string): Promise<boolean>` en `ITenantRepository` (cero imports de infraestructura en `src/domain/`).
  - `src/infra/db/d1/repositories/tenant-repository.ts`: implementa `deleteBySlugCascade` borrando explícitamente en orden inverso de llaves foráneas (`answers` → `assignments` → `questions` → `competencies` → `projects` → `magic_link_tokens` → `sessions` → `users` → `audit_logs` → `tenants`) para garantizar limpieza total en SQLite/D1 sin depender de `PRAGMA foreign_keys`.
- **Servicio de dominio:**
  - `src/domain/services/seed-service.ts`: agrega `ResetDemoSummary` y `resetDemoData()`, devolviendo `{ success: true, reset: true, tenantSlug: "demo-org" }`.
- **Endpoint HTTP con doble candado (`src/api/routes/dev-seed.ts`):**
  - `POST /api/dev/reset`:
    1. Si `DEMO_MODE !== "true"`, devuelve inmediatamente `403 Forbidden` (mismo middleware `requireDemoMode()` que `/api/dev/seed`).
    2. Protegido con `requireAuth()` (`401` sin sesión) y `requireRole('ADMIN')` (`403` para `MANAGER` y `EMPLOYEE`).
    3. Al completar la limpieza, expira la cookie `ce360_session` (`clearSessionCookie(c)`) para cerrar la sesión limpiamente.
- **Panel de Administración (`src/web/pages/AdminPage.tsx`):**
  - Botón discreto estilo peligro/outline **«Reiniciar datos demo»** junto a **«Cargar / verificar datos demo»**, visible únicamente cuando `DEMO_MODE` está activo y el usuario tiene rol `ADMIN`.
  - Modal de confirmación accesible (compatible con modo claro y oscuro, CSP estricta sin estilos inline) explicando que se eliminarán los datos de `demo-org` y se cerrará la sesión.
  - Al confirmar: invoca `POST /api/dev/reset`, reinicia `useEvaluationStore`, limpia toda la caché de TanStack Query (`qc.clear()`) y redirige a `/login`.
  - Textos centralizados en `src/web/i18n/es.ts` y DTO/método tipado en `src/web/lib/api-types.ts` y `src/web/lib/api-client.ts`.

## 3. Validaciones ejecutadas

- `pnpm format:check` → **OK**
- `pnpm typecheck` → **OK** (`tsconfig.worker.json`, `tsconfig.app.json`, `tsconfig.node.json`)
- `pnpm lint` → **OK** (0 errores, 0 warnings)
- `pnpm test` → **OK (16 suites, 86/86 tests en verde)**, incluyendo 3 nuevos tests en `tests/seed.test.ts` (`403` sin `DEMO_MODE`, `401`/`403` por auth/RBAC, y ciclo completo reset + cookie expirada + `demo-users` vacío + re-seed exitoso) y `tests/architecture.test.ts`.
- `pnpm build` → **OK** (`dist/core_eval_360/` + `dist/client/`)
- `npx wrangler dev --local` (`workerd`) → flujo real `POST /api/dev/seed` → login Magic Link → `POST /api/dev/reset` (`Set-Cookie: ce360_session=; Max-Age=0`) → `GET /api/auth/demo-users` (`users: []`), **0 errores en log**.

## 4. Pasos de prueba en Preview

1. Inicia sesión en `/login` como **Administrador** (`admin@demo.example`).
2. Entra a **Administración** (`/admin`) y verifica que aparece el botón **«Reiniciar datos demo»** (y que **no** aparece para `MANAGER`).
3. Haz clic en **«Reiniciar datos demo»**, confirma en el modal y verifica que te redirige a `/login` mostrando el estado de base vacía con el botón **«Cargar datos de demostración»**.
4. Pulsa **«Cargar datos de demostración»** y confirma que se recrean el tenant, los 5 usuarios, competencias, preguntas, proyecto y las 10 asignaciones.
