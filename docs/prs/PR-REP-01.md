# PR #13 — REP-01: Motor de Analítica Psicométrica 360°, Dashboard Organizacional, Gráficas SVG Puras y Exportación PDF

- **Rama:** `feature/REP-01-analytics-reports-pdf`
- **Ticket:** `REP-01`
- **Estado:** Listo para revisión del Supervisor

---

## 1. Resumen ejecutivo

Este PR incorpora el motor analítico y de reportes ejecutivos 360° completo —sin agregar dependencias externas de gráficas ni violar la CSP estricta (`style-src 'self'`):

1. **Motor Psicométrico Puro (`src/domain/services/analytics-engine.ts`):**
   - 100 % TypeScript puro sin imports de Cloudflare, Drizzle ni Hono (verificado por `tests/architecture.test.ts`).
   - **Nivel Organizacional:** tasa de participación, promedio global, desviación estándar poblacional ($\sigma$), clasificación de consenso (`HIGH` $\sigma \le 0.75$ / `MODERATE` / `POLARIZED` $\sigma \ge 1.5$), bandas proporcionales al rango `[scaleMin, scaleMax]` (`OUTSTANDING` / `SOLID` / `DEVELOPING` / `PRIORITY`), competencia líder, brecha prioritaria y **Mapa de Calor** por persona evaluada.
   - **Nivel Individual:** promedio general, promedio equilibrado por perspectiva (`balancedMean`), brecha frente a la organización ($\Delta$), percentil dentro del proyecto (cuando hay $\ge 2$ evaluados), **protección k-Anonymity configurable (`1 | 2 | 3`, default `3`)** con fusión automática a `OTHER` y supresión de grupos por debajo del umbral, **Detector de Divergencia de Perspectivas** (`UPWARD_BIAS` / `HIDDEN_TALENT` ante $|\Delta| \ge 1.0$), **Top 3 Fortalezas / Top 3 Oportunidades**, sugerencias determinísticas para **PDI** y **Comentarios cualitativos anónimos** (sin autor ni fecha, ordenados determinísticamente por hash FNV-1a).
2. **Endpoints Seguros con RBAC, Multi-Tenant y Auditoría Cero-PII (`src/domain/services/report-service.ts`, `src/api/routes/admin-projects.ts`):**
   - `GET /api/admin/projects/:id/reports?anonymityThreshold=3` (`ADMIN` únicamente).
   - `GET /api/admin/projects/:id/reports/evaluatees/:evaluateeId?anonymityThreshold=3` (`ADMIN` únicamente).
   - Aislamiento estricto por `tenantId` (valida tanto proyecto como evaluado dentro del Tenant de sesión; devuelve `404` ante intentos cross-tenant) y auditoría `ADMIN_PROJECT_REPORT_VIEWED` / `ADMIN_INDIVIDUAL_REPORT_VIEWED` sin PII ni puntajes.
3. **Seed Demo Enriquecido (`src/domain/services/seed-service.ts`):**
   - Ampliado a **5 competencias ejecutivas**, **12 preguntas** (10 `RATING` escala 1–7 + 2 `OPEN`) y **10 asignaciones cruzadas** (**6 `COMPLETED`** con puntajes variados y comentarios constructivos realistas + **4 `PENDING`** para preservar el flujo del portal evaluador y los recordatorios de Correo/WhatsApp).
   - Fix menor en `src/domain/services/email-template.ts`: se añadió `<meta http-equiv="Content-Language" content="es" />` junto a `<html lang="es">` para mejor detección de idioma en clientes como Gmail.
4. **Interfaz Ejecutiva White-Label, Gráficas SVG Puras y Exportación PDF (`src/web/`):**
   - Nueva pestaña **"Reportes 360°"** en `AdminPage` (solo `ADMIN`), con selector de proyecto y selector de umbral de anonimato (`≥3`, `≥2`, `≥1` con aviso visual si `<3`).
   - Tres gráficas **100 % SVG puras** sin estilos inline: `OrgCompetencyBarChart`, `RadarChart` (polígono del evaluado + benchmark organizacional punteado + capa opcional por perspectiva + fallback automático a barras agrupadas si hay `< 3` competencias) y `GapBarChart` (barras divergentes $\Delta$ + indicador $\sigma$).
   - Modo de impresión ejecutiva `@media print` en `src/web/styles.css` (`.no-print` oculta barra de navegación, pestañas y controles; fuerza paleta de papel blanco profesional con `print-color-adjust: exact` y `.print-avoid-break` en tarjetas/gráficas).

---

## 2. Tabla de Endpoints y Permisos RBAC

| Método | Ruta                                                      | Roles permitidos | Validación / Aislamiento                                                                    | Auditoría (`audit_logs`)                                                    |
| ------ | --------------------------------------------------------- | ---------------- | ------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| `GET`  | `/api/admin/projects/:id/reports`                         | `ADMIN`          | `anonymityThreshold` ∈ `{1, 2, 3}` (default `3`), `project.tenantId === session.tenantId`   | `ADMIN_PROJECT_REPORT_VIEWED` (`projectId`, `anonymityThreshold`, 0 PII)    |
| `GET`  | `/api/admin/projects/:id/reports/evaluatees/:evaluateeId` | `ADMIN`          | `anonymityThreshold` ∈ `{1, 2, 3}`, proyecto y evaluado en `session.tenantId` (`404` si no) | `ADMIN_INDIVIDUAL_REPORT_VIEWED` (`projectId`, `anonymityThreshold`, 0 PII) |

---

## 3. Archivos clave creados / modificados

- **Dominio puro (`src/domain/`):**
  - `src/domain/services/analytics-engine.ts` _(nuevo)_
  - `src/domain/services/report-service.ts` _(nuevo)_
  - `src/domain/services/seed-service.ts` _(enriquecido: 5 competencias, 12 preguntas, 6 completadas + 4 pendientes)_
  - `src/domain/services/email-template.ts` _(meta `Content-Language: es`)_
- **Contratos y API (`src/shared/`, `src/infra/`, `src/api/`):**
  - `src/shared/schemas.ts` (`reportQuerySchema`)
  - `src/infra/container.ts` (inyección de `ReportService` y `answers` en `SeedService`)
  - `src/api/routes/admin-projects.ts` (2 endpoints de reportes protegidos con `requireRole('ADMIN')`)
- **Frontend White-Label, SVG y Print PDF (`src/web/`):**
  - `src/web/components/admin/charts/OrgCompetencyBarChart.tsx` _(nuevo)_
  - `src/web/components/admin/charts/RadarChart.tsx` _(nuevo)_
  - `src/web/components/admin/charts/GapBarChart.tsx` _(nuevo)_
  - `src/web/components/admin/AdminReportsSection.tsx` _(nuevo)_
  - `src/web/pages/AdminPage.tsx` (pestaña **Reportes 360°** + clases `.no-print`)
  - `src/web/components/AppLayout.tsx` (clases `.no-print` en header y footer)
  - `src/web/lib/api-types.ts`, `src/web/lib/api-client.ts`, `src/web/lib/admin-helpers.ts`
  - `src/web/i18n/es.ts` (textos centralizados en español)
  - `src/web/styles.css` (reglas `@media print` y `@page`)
- **Pruebas (`tests/`):**
  - `tests/analytics-reports.test.ts` _(nuevo)_
  - `tests/seed.test.ts`, `tests/evaluations-admin.test.ts`, `tests/import-export.test.ts`, `tests/admin-panel-helpers.test.ts` _(actualizados al nuevo seed y permiso `canViewReports`)_

---

## 4. Validaciones ejecutadas

- `pnpm audit --audit-level high` → **0 vulnerabilidades `HIGH`/`CRITICAL`** (cero dependencias nuevas añadidas).
- `pnpm format:check` → **OK**.
- `pnpm typecheck` (`worker`, `app`, `node`) → **OK**.
- `pnpm lint` (`--max-warnings=0`) → **OK (0 errores, 0 warnings)**.
- `pnpm test` → **19 archivos de pruebas, 96/96 tests en verde** (incluyendo `tests/architecture.test.ts` y `tests/analytics-reports.test.ts`).
- `pnpm build` → **OK** (bundle Worker + cliente Vite).
- Verificación CSP → **0 atributos `style=` inline en `src/web/`**.
- Verificación en runtime real `workerd` (`npx wrangler dev --local`):
  - `GET /api/health` → `200 OK` (`version: "2.0.0-rc.1"`, `dbConnected: true`, `schemaReady: true`).
  - `GET /admin` → `200 OK` con header estricto `style-src 'self'`.
  - `POST /api/dev/reset` → `POST /api/dev/seed` → `GET /api/admin/projects/:id/reports` (`participationRate: 60`, `competencies: 5`, `heatmapRows: 4`) → `GET /api/admin/projects/:id/reports/evaluatees/:evaluateeId` (`overallMean`, `balancedMean`, `percentile`, `anonymityApplied`, `topStrengths`, `topOpportunities`, `qualitativeFeedback`) con **0 excepciones**.

---

## 5. Pasos de prueba en Cloudflare Preview

1. Abrir la URL de Preview del PR #13 y entrar como **Ana Administración** (`ADMIN`) desde el acceso rápido demo en `/login`.
   - _(Si la D1 ya tenía los datos demo previos de 2 competencias, usar el botón **"Reiniciar datos demo"** en `/admin` y luego **"Cargar datos de demostración"** en `/login` para poblar las 5 competencias y 6 evaluaciones completadas)._
2. En `/admin`, abrir la pestaña **"Reportes 360°"**.
3. Verificar el **Dashboard Organizacional**: KPIs globales (60 % participación, promedio global, consenso $\sigma$, competencia líder y brecha prioritaria), gráfica SVG de barras por competencia y **Mapa de Calor** con los 4 evaluados.
4. Hacer clic en **"Ver reporte"** sobre **Carlos Dirección** (cumple k-Anonymity estándar `≥3` con 3 colaboradores directos) y sobre **Elena Producto** (muestra aviso de k-Anonymity activo en `≥3`; cambiar el umbral a `≥1` para observar el desglose Jefe vs. Par, alertas de divergencia y la capa interactiva de perspectiva sobre el Gráfico de Radar pentagonal).
5. Probar **"Imprimir / Guardar PDF"** tanto desde Modo Claro como desde Modo Oscuro y confirmar que la vista previa de impresión sale en fondo blanco corporativo sin navegación ni botones interactivos.
