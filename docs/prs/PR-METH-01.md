# PR #16 — `METH-01`: Autoevaluación (`SELF`) con Ventana de Johari, Ponderación Configurable (360° / 270°) y Gráfica de Puntos por Perspectiva

## Resumen ejecutivo

Este Pull Request eleva el rigor metodológico 360° de la plataforma incorporando:

1. **Autoevaluación (`SELF`) de punta a punta:**
   - Nueva migración segura para Cloudflare D1 ([`migrations/0003_self_eval_and_weights.sql`](../../migrations/0003_self_eval_and_weights.sql)) que agrega `projects.weights_json` y reconstruye la tabla `assignments` permitiendo `'SELF'` en `relationship` bajo la restricción SQL `CHECK ((relationship = 'SELF' AND evaluator_id = evaluatee_id) OR (relationship != 'SELF' AND evaluator_id != evaluatee_id))`, respaldando y restaurando `answers` de forma atómica para evitar cualquier pérdida por `ON DELETE CASCADE`.
   - Ingesta Excel inteligente (`POST /api/import`) con columna opcional `RelationType` (`SELF | MANAGER | PEER | DIRECT_REPORT`), auto-detección de `SELF` cuando `EvaluatorEmail === EvaluateeEmail`, rechazo granular `207 Multi-Status` ante combinaciones inválidas y compatibilidad 100 % hacia atrás con plantillas de 7 y 9 columnas.
   - Insignia destacada **"Autoevaluación"** en el Portal del Evaluador (tanto en **Vista Individual** como en **Vista Matriz**, móvil y escritorio).
   - Seed demo enriquecido a **14 asignaciones** (`9` completadas + `5` pendientes) para demostrar de inmediato **Punto Ciego** (Carlos Dirección), **Fortaleza Oculta + 270°** (Elena Producto), **270° sin colaboradores** (Diego Ingeniería) y **Autoevaluación pendiente** al entrar como Diego.
2. **Ponderación Configurable por Perspectiva + Renormalización Automática 270°:**
   - Pesos por proyecto `{ MANAGER, DIRECT_REPORT, PEER }` con default `50 / 30 / 20`, validación Zod estricta (`>= 0`, suma exacta `100 %`), presets rápidos (`50 / 30 / 20`, `70 / 20 / 10`, `Equitativo`) y auditoría sin PII (`ADMIN_PROJECT_UPDATED`).
   - **Regla psicométrica estricta:** `SELF` siempre tiene peso **`0 %`** en el Promedio Ponderado 360° y en la media organizacional (solo se usa para contraste perceptivo).
   - Si un evaluado carece de respuestas en alguna perspectiva (ej. sin `DIRECT_REPORT`), las perspectivas presentes se renormalizan proporcionalmente sin redondeo intermedio (ej. `50/70 = 71.43 %` y `20/70 = 28.57 %`), mostrando la insignia **"270° (pesos renormalizados)"** y el desglose de pesos efectivos aplicados.
3. **Ventana de Johari y Gráfica de Puntos por Perspectiva (_Dot Plot_) SVG pura:**
   - Clasificación determinística por competencia: **Punto Ciego** (`BLIND_SPOT`, `self - others >= +0.75`), **Fortaleza Oculta** (`HIDDEN_STRENGTH`, `self - others <= -0.75`) y **Percepción Alineada** (`ALIGNED`), integrando recomendaciones `JOHARI_BLIND_SPOT` y `JOHARI_HIDDEN_STRENGTH` en el PDI.
   - Nuevo componente SVG fluido [`PerspectiveDotPlot.tsx`](../../src/web/components/admin/charts/PerspectiveDotPlot.tsx) sin scroll horizontal, accesible por forma + color (`Autoevaluación`, `Jefe`, `Par`, `Colaborador`, `Otro` y anillo destacado `Ponderado 360°`) y con **cero estilos inline** (CSP estricta).
   - Soporte de capa `Autoevaluación` en color cian diferenciable dentro de `RadarChart` y `PolarAreaChart`, compatible con Modo Claro, Modo Oscuro e impresión PDF (`@media print`).

---

## Migración obligatoria en Cloudflare D1 (Producción)

Antes o inmediatamente después de fusionar este PR, aplica la migración `0003` sobre la base D1 remota:

```bash
npx wrangler d1 migrations apply core-eval-360-db --remote
```

O ejecuta manualmente el siguiente SQL (100 % libre de comentarios `--> statement-breakpoint`, listo para D1 Console):

```sql
-- METH-01: Configurable perspective weights on projects + SELF self-evaluation support on assignments.
-- Compatible with Cloudflare D1 (uses PRAGMA defer_foreign_keys = ON and snapshots dependent answers
-- so ON DELETE CASCADE on DROP TABLE assignments never loses existing answer rows).

ALTER TABLE `projects` ADD COLUMN `weights_json` text;

PRAGMA defer_foreign_keys = ON;

CREATE TABLE `_backup_answers_0003` AS
SELECT
	`id`,
	`tenant_id`,
	`assignment_id`,
	`question_id`,
	`rating_value`,
	`text_value`,
	`created_at`,
	`updated_at`
FROM `answers`;

CREATE TABLE `assignments_new` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`project_id` text NOT NULL,
	`evaluator_id` text NOT NULL,
	`evaluatee_id` text NOT NULL,
	`relationship` text DEFAULT 'PEER' NOT NULL,
	`status` text DEFAULT 'PENDING' NOT NULL,
	`completed_at` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`evaluator_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`evaluatee_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "assignments_self_eval_chk" CHECK(("relationship" = 'SELF' AND "evaluator_id" = "evaluatee_id") OR ("relationship" != 'SELF' AND "evaluator_id" != "evaluatee_id")),
	CONSTRAINT "assignments_relationship_chk" CHECK("relationship" IN ('SELF', 'MANAGER', 'PEER', 'DIRECT_REPORT', 'OTHER')),
	CONSTRAINT "assignments_status_chk" CHECK("status" IN ('PENDING', 'COMPLETED'))
);

INSERT INTO `assignments_new` (
	`id`,
	`tenant_id`,
	`project_id`,
	`evaluator_id`,
	`evaluatee_id`,
	`relationship`,
	`status`,
	`completed_at`,
	`created_at`,
	`updated_at`
)
SELECT
	`id`,
	`tenant_id`,
	`project_id`,
	`evaluator_id`,
	`evaluatee_id`,
	`relationship`,
	`status`,
	`completed_at`,
	`created_at`,
	`updated_at`
FROM `assignments`;

DROP TABLE `assignments`;

ALTER TABLE `assignments_new` RENAME TO `assignments`;

CREATE UNIQUE INDEX `assignments_eval_pair_project_uq` ON `assignments` (`evaluator_id`,`evaluatee_id`,`project_id`);
CREATE INDEX `assignments_tenant_project_idx` ON `assignments` (`tenant_id`,`project_id`);
CREATE INDEX `assignments_tenant_evaluator_idx` ON `assignments` (`tenant_id`,`evaluator_id`,`status`);
CREATE INDEX `assignments_tenant_evaluatee_idx` ON `assignments` (`tenant_id`,`evaluatee_id`);

INSERT OR IGNORE INTO `answers` (
	`id`,
	`tenant_id`,
	`assignment_id`,
	`question_id`,
	`rating_value`,
	`text_value`,
	`created_at`,
	`updated_at`
)
SELECT
	`id`,
	`tenant_id`,
	`assignment_id`,
	`question_id`,
	`rating_value`,
	`text_value`,
	`created_at`,
	`updated_at`
FROM `_backup_answers_0003`;

DROP TABLE `_backup_answers_0003`;
```

> **Nota para demos en vivo:** Tras aplicar la migración en producción, usa el botón **"Reiniciar demo"** en `/admin` y luego **"Cargar datos de demostración"** en `/login` para poblar las 14 asignaciones enriquecidas (incluyendo autoevaluaciones `SELF`).

---

## Archivos clave

| Capa                | Archivos                                                                                                                                                                                                                                                       | Propósito                                                                                                                                  |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Migración & Esquema | `migrations/0003_self_eval_and_weights.sql`, `src/infra/db/d1/schema.sqlite.ts`, `src/infra/db/d1/repositories/evaluation-repositories.ts`                                                                                                                     | Columna `projects.weights_json` y soporte `SELF` en `assignments` preservando `answers`.                                                   |
| Shared (puro)       | `src/shared/weights.ts`, `src/shared/constants.ts`, `src/shared/types.ts`, `src/shared/entities.ts`, `src/shared/schemas.ts`, `src/shared/template.ts`                                                                                                         | Helpers de ponderación 360°/270°, esquemas Zod, tipos `RelationType`/`JohariClassification` y plantilla `.xlsx` regenerada.                |
| Dominio (puro)      | `src/domain/services/analytics-engine.ts`, `src/domain/services/import-service.ts`, `src/domain/services/seed-service.ts`, `src/domain/services/admin-project-service.ts`, `src/domain/services/questionnaire-service.ts`                                      | Motor psicométrico ponderado (SELF=0%), Johari, auto-`SELF` en ingesta, CRUD de pesos y seed enriquecido.                                  |
| UI (CSP estricta)   | `src/web/components/admin/charts/PerspectiveDotPlot.tsx`, `RadarChart.tsx`, `PolarAreaChart.tsx`, `polar-geometry.ts`, `AdminProjectsSection.tsx`, `AdminReportsSection.tsx`, `IndividualEvaluationView.tsx`, `MatrixEvaluationView.tsx`, `src/web/i18n/es.ts` | Editor de pesos, Gráfica de Puntos SVG, Ventana de Johari, insignia `270°`, capa `Autoevaluación` y badge en Portal Evaluador.             |
| Tests               | `tests/methodology-360.test.ts`, `tests/ui-02-polish.test.tsx`, `tests/analytics-reports.test.ts`, `tests/seed.test.ts`, `tests/import-export.test.ts`, `tests/evaluations-admin.test.ts`, `tests/sqlite-d1.ts`                                                | Cobertura completa de migración 0003, matemática 360°/270°, Johari, k-Anonymity, Excel auto-`SELF`, RBAC, Multi-Tenant y SSR sin `style=`. |

---

## Validaciones ejecutadas

- `rg -n 'style=' src/web/` → **0 coincidencias** (CSP estricta garantizada).
- `pnpm audit --audit-level high` → **0 vulnerabilidades HIGH/CRITICAL**.
- `pnpm format:check && pnpm typecheck && pnpm lint` → **0 errores, 0 warnings**.
- `pnpm test` → **22 archivos, 113 tests en verde** (incluido `tests/architecture.test.ts` y `tests/methodology-360.test.ts`).
- `pnpm build` → Bundle Worker + Cliente compilado sin errores.
- `npx wrangler d1 migrations apply core-eval-360-db --local` → `0003_self_eval_and_weights.sql` aplicada con éxito (`14` comandos SQL).
- Verificación en vivo sobre `workerd` (`npx wrangler dev --local --port 8787`) en escritorio (`1280×800`) y móvil (`390×844`):
  - Reset + Seed de 14 asignaciones.
  - Badge **Autoevaluación** en Portal Evaluador (`Diego Ingeniería`) en Vista Individual y Vista Matriz.
  - Editor de ponderación en `/admin` (`70 / 20 / 10` ↔ `50 / 30 / 20`) con persistencia inmediata.
  - Reporte de **Carlos Dirección** (Punto Ciego + Dot Plot sin desborde móvil + overlay `Autoevaluación` en Radar y Rueda Polar), **Elena Producto** (Fortaleza Oculta + `270°`) y **Diego Ingeniería** (`270°` con `Jefe 71.4% · Par 28.6%`).
  - **0 violaciones CSP** y **0 errores de consola** en todo el recorrido autenticado.
