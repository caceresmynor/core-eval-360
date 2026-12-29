# PR #19 (`SCALE-01`) — Jerarquía de 3 Niveles (Comportamientos), Clonación de Proyectos, Etiquetas de Escala y Nivel Mínimo Esperado

## Resumen

Este Pull Request implementa **`SCALE-01`**, evolucionando `core-eval-360` hacia un modelo escalable de **3 niveles** (`Competencia → Comportamiento Observable → Pregunta`) con **100 % de compatibilidad hacia atrás** para cuestionarios existentes de 2 niveles (`behavior_id IS NULL`), además de clonación atómica de proyectos/cuestionarios, etiquetas personalizadas de escala y perfil mínimo esperado (`targetScore`) integrado en el motor psicométrico, Portal Evaluador, Reporte Individual PDF y exportación `.xlsx`.

### Cambios principales

1. **Migración D1 segura (`migrations/0004_behaviors_and_scale_config.sql`):**
   - Crea la tabla `behaviors` con índice compuesto `(tenant_id, competency_id, sort_order)`.
   - Agrega `competencies.project_id` opcional (`ON DELETE CASCADE`) y reemplaza el índice único global por `(tenant_id, project_id, name)` para permitir clonar proyectos completos en el mismo Tenant sin colisiones ni mutar proyectos previos.
   - Agrega `questions.behavior_id` (`ON DELETE SET NULL`), `questions.target_score` (`real`) y `projects.scale_labels_json` (`text`).
2. **Backend (Hexagonal puro + RBAC `ADMIN` + Zero-Trust Multi-Tenant):**
   - **CRUD de Comportamientos (Nivel 2):**
     - `POST /api/admin/projects/:id/competencies/:competencyId/behaviors`
     - `PATCH /api/admin/projects/:id/behaviors/:behaviorId`
     - `DELETE /api/admin/projects/:id/behaviors/:behaviorId` — devuelve **`409 Conflict`** si alguna pregunta vinculada ya tiene respuestas; si no, desvincula las preguntas (`behavior_id = NULL`) y elimina el comportamiento.
   - **Clonación de Proyectos (`POST /api/admin/projects/:id/clone`):**
     - Duplica en el mismo Tenant la configuración (`weights_json`, `scale_labels_json`) y todo el árbol de 3 niveles (`competencies → behaviors → questions` con `targetScore`) con nuevos UUIDs y **0 asignaciones/respuestas copiadas**. Audita `ADMIN_PROJECT_CLONED` sin PII.
   - **Etiquetas de Escala (`scaleLabels`) y Nivel Mínimo Esperado (`targetScore`):**
     - Validados con Zod (`scaleLabelsSchema` compatible con escalas `1–5` y `1–7`; `targetScore` validado dentro de `[scaleMin, scaleMax]`).
     - Expuestos en `/api/admin/projects/:id`, `/api/admin/projects/:id/questionnaire` y en el Portal Evaluador `/api/me/evaluations`.
   - **Motor Psicométrico de 3 Niveles (`src/domain/services/analytics-engine.ts`):**
     - Calcula `behaviorMetrics[]` (por competencia y lista plana) usando los mismos pesos efectivos **360°/270°** (excluyendo `SELF` del puntaje de terceros) y respetando estrictamente **k-Anonymity** en `byRelation`.
     - Calcula `targetScore`, `deltaVsTarget` y `meetsTarget` a nivel de competencia y comportamiento.
   - **Seed Demo enriquecido (`SeedService`):**
     - 10 comportamientos observables (2 por cada una de las 5 competencias), `targetScore = 6` (_Casi siempre_) en las 10 preguntas de escala y `scale_labels_json` de Frecuencia `1–7` (_Nunca_ → _Siempre_), preservando los escenarios de Punto Ciego (Carlos), Fortaleza Oculta (Elena) y 270° (Diego).
   - **Exportación Excel (`ExportService`):**
     - Agrega la columna `BehaviorName` junto a `CompetencyName` en la hoja detallada `Evaluaciones360`, manteniendo anchos `!cols` y sanitización OWASP anti-Formula Injection.
3. **Frontend Mobile-First (CSP estricta — cero `style=` inline, Claro/Oscuro y `@media print`):**
   - **Proyectos (`AdminProjectsSection.tsx`):** botón **"Clonar proyecto"** con formulario inline y editor compacto **"Etiquetas de escala"** con presets rápidos (`Frecuencia 1–7` y `Acuerdo 1–5`).
   - **Cuestionario (`AdminQuestionnaireSection.tsx`):** jerarquía interactiva de 3 niveles (`Competencia → Comportamientos → Preguntas`) con selector opcional de comportamiento, campo opcional `Nivel mínimo esperado` y badge `Meta ≥ X`.
   - **Portal Evaluador (`EvaluationsPage.tsx`, `IndividualEvaluationView.tsx`, `MatrixEvaluationView.tsx`):** leyenda de escala configurada, etiquetas por nivel en los botones de evaluación y nombre del comportamiento sobre cada pregunta.
   - **Reporte Individual 360° + PDF (`AdminReportsSection.tsx`, `PerspectiveDotPlot.tsx`):** nueva tarjeta **"Desglose por Comportamientos (Nivel 2)"** agrupada por competencia (`360°`, `Auto`, `Org`, `Meta`, estado `Cumple`/`Bajo meta`) y línea vertical de referencia **"Perfil esperado"** en el SVG de `PerspectiveDotPlot`.

---

## Migración SQL para Cloudflare D1 (Producción)

### Opción A — CLI (`wrangler`)

```bash
npx wrangler d1 migrations apply core-eval-360-db --remote
```

### Opción B — Cloudflare D1 Web Console (SQL limpio sin comentarios `--`)

```sql
CREATE TABLE behaviors (
  id text PRIMARY KEY NOT NULL,
  tenant_id text NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  competency_id text NOT NULL REFERENCES competencies(id) ON DELETE CASCADE,
  name text NOT NULL,
  description text,
  sort_order integer DEFAULT 0 NOT NULL,
  created_at integer NOT NULL,
  updated_at integer NOT NULL
);

CREATE INDEX behaviors_tenant_competency_idx ON behaviors (tenant_id, competency_id, sort_order);

ALTER TABLE competencies ADD COLUMN project_id text REFERENCES projects(id) ON DELETE CASCADE;

DROP INDEX IF EXISTS competencies_tenant_name_uq;

CREATE UNIQUE INDEX competencies_tenant_project_name_uq ON competencies (tenant_id, project_id, name);

CREATE INDEX competencies_tenant_project_idx ON competencies (tenant_id, project_id, display_order);

ALTER TABLE questions ADD COLUMN behavior_id text REFERENCES behaviors(id) ON DELETE SET NULL;

ALTER TABLE questions ADD COLUMN target_score real;

ALTER TABLE projects ADD COLUMN scale_labels_json text;
```

---

## Archivos principales creados / modificados

- **Base de datos y migración:** `migrations/0004_behaviors_and_scale_config.sql`, `src/infra/db/d1/schema.sqlite.ts`, `src/infra/db/d1/repositories/competency-question-repository.ts`, `src/infra/db/d1/repositories/evaluation-repositories.ts`, `src/infra/db/d1/repositories/tenant-repository.ts`, `src/infra/container.ts`.
- **Shared y Dominio (100 % puro):** `src/shared/scale-labels.ts`, `src/shared/types.ts`, `src/shared/entities.ts`, `src/shared/schemas.ts`, `src/domain/ports/repositories.ts`, `src/domain/services/standard-template.ts`, `src/domain/services/seed-service.ts`, `src/domain/services/questionnaire-service.ts`, `src/domain/services/admin-project-service.ts`, `src/domain/services/evaluation-service.ts`, `src/domain/services/analytics-engine.ts`, `src/domain/services/report-service.ts`, `src/domain/services/export-service.ts`.
- **API HTTP:** `src/api/routes/admin-projects.ts`.
- **Frontend SPA:** `src/web/i18n/es.ts`, `src/web/lib/api-types.ts`, `src/web/lib/api-client.ts`, `src/web/components/admin/AdminProjectsSection.tsx`, `src/web/components/admin/AdminQuestionnaireSection.tsx`, `src/web/components/admin/AdminReportsSection.tsx`, `src/web/components/admin/charts/PerspectiveDotPlot.tsx`, `src/web/pages/EvaluationsPage.tsx`, `src/web/components/IndividualEvaluationView.tsx`, `src/web/components/MatrixEvaluationView.tsx`.
- **Pruebas y documentación:** `tests/scale-3level.test.ts`, `tests/analytics-reports.test.ts`, `tests/methodology-360.test.ts`, `backlog.md`, `docs/prs/PR-SCALE-01.md`.

---

## Decisiones de diseño

- **`competencies.project_id` opcional con fallback heredado:** Permite aislar completamente el árbol de competencias de proyectos clonados (`project_id = <nuevoProyecto>`) sin romper proyectos ni pruebas existentes que usan competencias heredadas (`project_id IS NULL`).
- **Zod v4 `scaleLabelsSchema`:** Validación con clave `z.string().regex(/^[1-7]$/)` en lugar de `z.record(z.enum(...))` (que en Zod v4 exige todas las claves), permitiendo tanto escalas `1–5` como `1–7` de forma limpia.
- **CSP estricta:** Cero atributos `style=` inline en todo `src/web/`; la línea vertical de `Perfil esperado` en `PerspectiveDotPlot` se dibuja con geometría SVG pura (`<line>`, `x1`, `x2`, `strokeDasharray`).

---

## Validaciones ejecutadas

- `pnpm format && pnpm format:check` — OK
- `! rg -n 'style=' src/web/` — 0 ocurrencias (CSP estricta verificada)
- `pnpm audit --audit-level high` — 0 vulnerabilidades `HIGH`/`CRITICAL`
- `pnpm typecheck` (`tsconfig.worker.json`, `tsconfig.app.json`, `tsconfig.node.json`) — OK
- `pnpm lint` — 0 errores, 0 warnings
- `pnpm test` — 23 archivos de prueba, 123 pruebas en verde (incluyendo `tests/architecture.test.ts` intacto y `tests/scale-3level.test.ts`)
- `pnpm build` — Build de Worker + SPA exitoso
- Verificación en vivo sobre `npx wrangler dev --local --port 8787` (tras aplicar migraciones `0001`–`0004`): constructor de 3 niveles, clonación de proyecto, etiquetas de escala en Portal Evaluador, `PerspectiveDotPlot` con línea `Perfil esperado`, desglose por comportamientos en reporte/PDF y descarga `.xlsx`, con **0 errores de consola** y **0 violaciones CSP**.

---

## Pasos de prueba para el Supervisor

1. Aplicar la migración `0004` (`pnpm db:migrate:local` en local o D1 Console en producción) y cargar/reiniciar datos demo.
2. En **Admin → Proyectos**, probar **Clonar proyecto** y editar **Etiquetas de escala** con los presets `1–7` / `1–5`.
3. En **Admin → Cuestionario**, verificar la jerarquía de 3 niveles (`Competencia → Comportamientos → Preguntas` con badge `Meta ≥ 6`), crear/editar un comportamiento y comprobar la protección `409 Conflict` al intentar eliminar un comportamiento con respuestas.
4. En **Evaluaciones**, confirmar la leyenda de escala (`1 Nunca` … `7 Siempre`) y el nombre del comportamiento sobre las preguntas en vista Individual y Matriz.
5. En **Admin → Reportes 360° → Carlos Dirección**, validar la línea `Perfil esperado` en el Dot Plot, la tabla **Desglose por Comportamientos (Nivel 2)** y la vista de impresión PDF.
6. Descargar **Exportar Excel (`.xlsx`)** y confirmar la columna `BehaviorName` junto a `CompetencyName` en `Evaluaciones360`.
