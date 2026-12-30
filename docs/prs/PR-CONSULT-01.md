# PR #20 (`CONSULT-01`) — Modo Consultora Multi-Empresa, Benchmark Histórico P25–P75, Evaluadores Solo-WhatsApp, Demografía/Áreas y Recordatorios Selectivos

## Resumen ejecutivo

Este Pull Request incorpora las capacidades clave de operación para firmas consultoras y despliegues corporativos multi-empresa, manteniendo 100 % la arquitectura hexagonal, CSP estricta (cero `style=` inline), aislamiento Multi-Tenant Zero-Trust y compatibilidad hacia atrás:

1. **Migración 100 % aditiva para Cloudflare D1 (`migrations/0005_consultancy_benchmark_demographics.sql`):**
   - Cero `DROP TABLE`, cero reconstrucciones de tablas, cero comentarios SQL.
   - Agrega columnas opcionales de SuperAdmin, Solo-WhatsApp y demografía en `users`, `sessions.active_tenant_id`, `projects.benchmark_group`, e índices `projects_benchmark_group_idx` y `users_tenant_department_idx`.
2. **Modo Consultora Multi-Empresa (`SuperAdmin` + Switcher en vivo):**
   - `requireAuth` resuelve `tenantId = session.activeTenantId` únicamente si `user.isSuperadmin === true` y la organización destino existe; cualquier usuario regular (`ADMIN`, `MANAGER`, `EMPLOYEE`) permanece estrictamente bloqueado a `user.tenantId`.
   - Nuevos endpoints protegidos con `requireAuth()` + `requireSuperadmin()` bajo `/api/consultancy`:
     - `GET /api/consultancy/tenants`
     - `POST /api/consultancy/tenants` (con clonación opcional de cuestionario base 3 niveles + pesos + etiquetas + grupo de benchmark)
     - `POST /api/consultancy/switch-tenant`
     - `POST /api/consultancy/projects/:projectId/clone-to-tenant`
   - Nueva pestaña **Clientes** + selector superior compacto de empresa cliente activa en `AdminPage` con cambio instantáneo de marca (`data-brand-theme`), proyectos y reportes sin recargar la página.
3. **Benchmark Histórico Propio (_Zona de Favorabilidad_ P25–P75):**
   - Campo configurable `benchmarkGroup` por proyecto (`POST/PATCH /api/admin/projects` y preservado al clonar).
   - Puerto dedicado `IBenchmarkRepository` (`D1BenchmarkRepository`) que retorna únicamente agregados numéricos anónimos de terceros (excluyendo `SELF`, exigiendo `>= 3` evaluados históricos, cero PII y cero nombres de otras empresas cliente).
   - `AnalyticsEngine` calcula `historicalMean`, `favorabilityMin` (P25), `favorabilityMax` (P75), `sampleEvaluatees`, `sampleProjects` y clasificación (`ABOVE_ZONE`, `IN_ZONE`, `BELOW_ZONE`) por competencia y a nivel global.
   - `PerspectiveDotPlot.tsx` renderiza una banda horizontal SVG sombreada P25–P75 detrás de los puntos con píldora numérica y entrada en leyenda, más tarjeta resumen en el encabezado del Reporte Individual (compatible con Claro/Oscuro y `@media print`).
4. **Evaluadores Solo-WhatsApp, Cortes por Departamento/Demografía y Recordatorios Selectivos:**
   - Ingesta Excel (`POST /api/import`): acepta `EvaluatorEmail` o `EvaluateeEmail` vacío cuando se proporciona teléfono internacional válido, generando de forma determinista `wa.<digitos>@whatsapp.local` con `whatsappOnly = true` (100 % idempotente).
   - Columnas demográficas opcionales (`Department`, `Position`, `EvaluateeDepartment`, `EvaluateePosition`, `EmployeeCode`, `Gender`, `HireDate`), plantilla oficial regenerada (`public/templates/core-eval-360-template.xlsx`), filtro `?department=` en `GET /api/admin/projects/:id/reports` (y alias `/reports/summary`), y columnas `EvaluateeDepartment` + `EvaluateePosition` sanitizadas contra Formula Injection en `Evaluaciones360`.
   - Recordatorios selectivos en `POST /api/admin/projects/:id/magic-links` (y alias `/remind-pending`) aceptando `{ evaluatorIds?: string[] }`, omitiendo automáticamente usuarios `whatsappOnly` con reporte explícito (`skippedWhatsappOnlyCount`) y controles de casillas en el Centro de Distribución.
5. **Seed Demo Enriquecido:**
   - Marca `admin@demo.example` como `isSuperadmin = true`, asigna departamentos/puestos realistas, incluye un evaluador operativo Solo-WhatsApp (`Mateo Campo`) pendiente, etiqueta el proyecto activo en `benchmarkGroup = "Liderazgo Estándar"` y crea una segunda empresa cliente demo (`Industrias Pacífico S.A.`, paleta `emerald`, proyecto cerrado `Liderazgo 2025` con 4 evaluados completados).

---

## SQL de migración para Cloudflare D1 Console (copiar y pegar directo)

```sql
ALTER TABLE users ADD COLUMN is_superadmin integer NOT NULL DEFAULT 0;

ALTER TABLE users ADD COLUMN whatsapp_only integer NOT NULL DEFAULT 0;

ALTER TABLE users ADD COLUMN department text;

ALTER TABLE users ADD COLUMN position text;

ALTER TABLE users ADD COLUMN employee_code text;

ALTER TABLE users ADD COLUMN gender text;

ALTER TABLE users ADD COLUMN hire_date text;

ALTER TABLE sessions ADD COLUMN active_tenant_id text REFERENCES tenants(id) ON DELETE SET NULL;

ALTER TABLE projects ADD COLUMN benchmark_group text;

CREATE INDEX projects_benchmark_group_idx ON projects (benchmark_group);

CREATE INDEX users_tenant_department_idx ON users (tenant_id, department);
```

---

## Archivos principales agregados / modificados

- **Base de datos y migraciones:**
  - `migrations/0005_consultancy_benchmark_demographics.sql`
  - `src/infra/db/d1/schema.sqlite.ts`
  - `src/infra/db/d1/repositories/benchmark-repository.ts`
  - `src/infra/db/d1/repositories/user-repository.ts`
  - `src/infra/db/d1/repositories/tenant-repository.ts`
  - `src/infra/db/d1/repositories/security-repositories.ts`
  - `src/infra/db/d1/repositories/evaluation-repositories.ts`
  - `src/infra/container.ts`
- **Dominio y tipos compartidos (100 % puro):**
  - `src/shared/entities.ts`, `src/shared/constants.ts`, `src/shared/schemas.ts`, `src/shared/template.ts`
  - `src/domain/ports/repositories.ts`
  - `src/domain/services/consultancy-service.ts`
  - `src/domain/services/auth-service.ts`
  - `src/domain/services/analytics-engine.ts`
  - `src/domain/services/report-service.ts`
  - `src/domain/services/questionnaire-service.ts`
  - `src/domain/services/admin-project-service.ts`
  - `src/domain/services/import-service.ts`
  - `src/domain/services/export-service.ts`
  - `src/domain/services/seed-service.ts`
- **API HTTP (Hono):**
  - `src/api/middleware/auth.ts`
  - `src/api/routes/consultancy.ts`
  - `src/api/routes/auth.ts`
  - `src/api/routes/admin-projects.ts`
  - `src/api/app.ts`
- **Frontend SPA (React 19 + Tailwind v4, CSP estricta):**
  - `src/web/components/admin/AdminConsultancySection.tsx`
  - `src/web/pages/AdminPage.tsx`
  - `src/web/components/admin/AdminProjectsSection.tsx`
  - `src/web/components/admin/AdminReportsSection.tsx`
  - `src/web/components/admin/charts/PerspectiveDotPlot.tsx`
  - `src/web/App.tsx`, `src/web/lib/api-types.ts`, `src/web/lib/api-client.ts`, `src/web/lib/admin-helpers.ts`, `src/web/i18n/es.ts`
- **Plantilla oficial y pruebas:**
  - `public/templates/core-eval-360-template.xlsx`
  - `tests/consultancy-benchmark.test.ts`
  - `tests/ui-02-polish.test.tsx`, `tests/seed.test.ts`, `tests/analytics-reports.test.ts`, `tests/methodology-360.test.ts`, `tests/evaluations-admin.test.ts`, `tests/import-export.test.ts`

---

## Validaciones ejecutadas

- `pnpm format && pnpm format:check` — sin diferencias de formato.
- Verificación CSP (`! rg -n 'style=' src/web/`) — 0 estilos inline en todo `src/web/`.
- `pnpm audit --audit-level high` — 0 vulnerabilidades `HIGH`/`CRITICAL`.
- `pnpm typecheck` — 0 errores en Worker, SPA y Node.
- `pnpm lint` — 0 errores ni warnings.
- `pnpm test` — 24 suites / 129 pruebas en verde (incluyendo `tests/architecture.test.ts` y `tests/consultancy-benchmark.test.ts`).
- `pnpm build` — build de producción Cloudflare Worker + SPA exitoso.
- Verificación en vivo en `npx wrangler dev --local` con migraciones `0001`–`0005`: cambio en vivo de empresa cliente (paleta azul ↔ esmeralda), Zona de Favorabilidad P25–P75 en Dot Plot y Reporte Individual, filtro por departamento, evaluador Solo-WhatsApp (`Mateo Campo`) y recordatorios selectivos con **0 errores de consola y 0 violaciones CSP**.

---

## Pasos sugeridos para probar en revisión

1. Aplicar `migrations/0005_consultancy_benchmark_demographics.sql` en D1 (local o consola web).
2. Cargar o reiniciar datos demo desde `/login` e ingresar como `admin@demo.example`.
3. Verificar en **Administración**:
   - Usar el selector superior de **Empresa cliente activa** o la pestaña **Clientes** para cambiar entre `Organización Demo 360` (azul) e `Industrias Pacífico S.A.` (esmeralda), y probar la creación de un cliente nuevo con cuestionario clonado.
   - En **Proyectos**, editar **Grupo de Benchmark Histórico**, revisar la tarjeta de **Mateo Campo** (`Solo WhatsApp`, correo deshabilitado y WhatsApp/Copiar activos) y probar los checkboxes de **recordatorio selectivo**.
   - En **Reportes**, filtrar por **Área / Departamento** (`Ingeniería`, `Producto`, `Dirección General`) y abrir el reporte individual de **Carlos Dirección** para verificar la tarjeta **Benchmark Histórico (P25–P75)** y la banda sombreada en la **Gráfica de Puntos**.
