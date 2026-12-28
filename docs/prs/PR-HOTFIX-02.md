# PR #18 — HOTFIX-02: Consenso intra-competencia, pulido PDF y Excel

Rama: `fix/HOTFIX-02-consensus-pdf-excel-polish`

## Resumen

Hotfix quirúrgico sin cambios de esquema SQL ni migraciones D1.

1. **Consenso global intra-competencia.** `overallStdDev` (reporte individual) y `orgStdDev` (resumen organizacional) se calculaban sobre un único arreglo que mezclaba respuestas de competencias distintas, de modo que la dispersión _entre_ promedios de competencias se confundía con desacuerdo entre evaluadores. Ahora son el **promedio de las desviaciones estándar intra-competencia** (solo competencias con respuestas). Un evaluado con σ ≤ 0.75 en todas sus competencias queda en consenso `HIGH`.
2. **PDF ejecutivo.**
   - Nombre de archivo dinámico: antes de `window.print()` se asigna un `document.title` sanitizado (`Reporte_360_<Nombre>_<Año>`, `Resumen_360_<Proyecto>_<Año>`) y se restaura en `afterprint` (con `setTimeout` de respaldo).
   - Copy PDI de Johari sin paréntesis anidados (`)):`): `… (autoevaluación +2.17 puntos por encima de terceros — 6.50 vs. 4.33): solicitar …`.
   - `@media print`: sección de comentarios cualitativos más compacta (`.print-qualitative`) para evitar que la última pregunta abierta quede huérfana en una tercera página casi vacía.
3. **Excel.**
   - Anchos de columna en ambas hojas (`ResumenSeguimiento`, `Evaluaciones360`) vía `columnWidths` opcional en el puerto `SpreadsheetSheetData`.
   - `ResumenSeguimiento`: `Status` → `Pendiente`/`Completada`; `Relationship` → `Autoevaluación`/`Jefe`/`Par`/`Colaborador`/`Otro`; `CompletedAt` → `YYYY-MM-DD HH:mm UTC` (vacío si pendiente).
   - `Evaluaciones360` conserva valores crudos (apto para BI/tablas dinámicas). La sanitización anti _Formula Injection_ sigue activa en ambas hojas.

## Archivos

- `src/domain/services/analytics-engine.ts`
- `src/domain/services/export-service.ts`, `src/domain/ports/spreadsheet.ts`, `src/infra/excel/excel-adapter.ts`
- `src/web/components/admin/AdminReportsSection.tsx`, `src/web/components/admin/print-title.ts` (nuevo), `src/web/i18n/es.ts`, `src/web/styles.css`
- Tests: `tests/analytics-reports.test.ts`, `tests/import-export.test.ts`, `tests/e2e-lifecycle.test.ts`, `tests/ui-02-polish.test.tsx`
- `backlog.md`

## Decisiones

- Los σ por competencia se promedian sin ponderar por número de respuestas; los umbrales (`≤ 0.75` HIGH, `< 1.5` MODERATE) no cambian.
- El dominio sigue 100 % puro (el puerto solo añade un campo opcional).
- Cero estilos inline; compatible con modo claro, oscuro y `@media print`.

## Validaciones

`pnpm format && pnpm audit --audit-level high && pnpm format:check && pnpm typecheck && pnpm lint && pnpm test && pnpm build`, más `rg 'style=' src/web/` sin resultados.

## Pasos de prueba

1. Cargar datos demo; abrir _Reportes 360°_ → Carlos / Elena: tarjeta de consenso `Alto` cuando todas las competencias tienen σ ≤ 0.75.
2. Revisar sugerencias PDI de Johari: sin `)):`.
3. Imprimir: el nombre sugerido del PDF es `Reporte_360_…` / `Resumen_360_…`.
4. Exportar `.xlsx`: columnas con ancho adecuado y etiquetas en español en `ResumenSeguimiento`.
