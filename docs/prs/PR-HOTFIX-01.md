# PR #17 — `HOTFIX-01`: Fix de interpolación PDI Johari, contraste WCAG AA en Dot Plot, compactación PDF y hoja `ResumenSeguimiento` en Excel

## Resumen ejecutivo

Este hotfix quirúrgico (sin cambios de esquema SQL ni migraciones D1) corrige y pule cuatro puntos clave detectados tras el despliegue de `METH-01`:

1. **Bug de interpolación en sugerencias PDI de Ventana de Johari (`JOHARI_BLIND_SPOT` y `JOHARI_HIDDEN_STRENGTH`):**
   - **Causa raíz:** En `src/domain/services/analytics-engine.ts`, `JOHARI_BLIND_SPOT` asignaba `metricValue: bs.selfMean` (`6.50`) y `JOHARI_HIDDEN_STRENGTH` asignaba `metricValue: hs.othersMean` en lugar de la brecha real `|delta|`.
   - **Solución:** Ahora `metricValue` almacena `round2(Math.abs(delta))` (consistente con `PERSPECTIVE_UPWARD_BIAS` y `PERSPECTIVE_HIDDEN_TALENT`), y `formatPdiInsight` en `AdminReportsSection.tsx` / `es.ts` cruza con `report.johariInsights` para mostrar exactamente la brecha real y la comparativa `(self vs. others)` idéntica a la tarjeta de **Ventana de Johari** (ej. _"autoevaluación +2.17 puntos por encima de terceros (6.50 vs. 4.33)"_ y _"terceros +1.86 puntos por encima de tu autoevaluación (6.36 vs. 4.50)"_).
2. **Contraste WCAG AA en píldoras de `PerspectiveDotPlot.tsx` (+ causa raíz Tailwind v4 `dark:`):**
   - Se reforzaron las clases de borde, fondo y texto de las 5 perspectivas (`SELF` cyan-900/50/300, `MANAGER` indigo-900/50/300, `PEER` amber-900/50/300, `DIRECT_REPORT` emerald-900/50/300, `OTHER` slate-900/100/300) con variantes oscuras y atributos `data-dotplot-pill` con colores explícitos en `@media print` para máxima nitidez incluso imprimiendo desde Modo Oscuro.
   - **Hallazgo extra corregido:** `src/web/styles.css` no declaraba `@custom-variant dark (&:where([data-theme='dark'], [data-theme='dark'] *));`, por lo que Tailwind v4 aplicaba utilidades `dark:*` según `prefers-color-scheme` del sistema operativo incluso en Modo Claro o impresión PDF. Al agregarlo, el tema queda 100 % controlado por `data-theme`.
3. **Compactación ejecutiva del PDF (`@media print`):**
   - Márgenes `@page` ajustados a `10mm 11mm`, utilidades `.print-report-stack`, `.print-card-compact` y `.print-svg-compact`, y cuadrículas ejecutivas en impresión (`5` columnas en KPIs y perspectivas, `3` columnas en Johari, `2` columnas lado a lado para Radar/Rueda Polar + Brechas y Top 3 Fortalezas + Oportunidades).
   - Se trasladó `break-inside: avoid` desde los contenedores largos de lista hacia cada tarjeta/fila individual para eliminar grandes espacios vacíos entre páginas y compactar el reporte individual a **4–5 páginas** ejecutivas sin cortar gráficas ni textos.
4. **Hoja `ResumenSeguimiento` en exportación Excel (`.xlsx`):**
   - Se extendieron los puertos puros (`ISpreadsheetWriter.writeSheets`, `ISpreadsheetReader.readSheetNames`, `ISpreadsheetReader.readSheetByName`) y el adaptador `ExcelSpreadsheetWriter` / `ExcelSpreadsheetReader` aprovechando soporte nativo multi-hoja de `write-excel-file` y `read-excel-file` (0 dependencias nuevas).
   - `GET /api/admin/projects/:id/export?format=xlsx` ahora genera **primero** la hoja `ResumenSeguimiento` (**1 fila por asignación**, `PENDING` primero y luego `COMPLETED`, con columnas `ProjectName`, `Status`, `Relationship`, `EvaluatorName`, `EvaluatorEmail`, `EvaluatorPhone`, `EvaluateeName`, `EvaluateeEmail`, `CompletedAt`, `AnsweredCount`, `TotalQuestions`) y mantiene **intacta** la hoja detallada `Evaluaciones360` como segunda hoja.
   - Todas las celdas de texto de ambas hojas pasan por `sanitizeSpreadsheetCell` / `sanitizeOptionalSpreadsheetCell` (protección OWASP contra _Formula Injection_: `=`, `+`, `-`, `@`, `\t`, `\r`, incluyendo teléfonos en formato `+502...`).

---

## Archivos clave

| Área                    | Archivos                                                                                                                                                                                           |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Dominio (puro)          | `src/domain/services/analytics-engine.ts`, `src/domain/services/export-service.ts`, `src/domain/ports/spreadsheet.ts`, `src/domain/ports/index.ts`                                                 |
| Infraestructura         | `src/infra/excel/excel-adapter.ts`                                                                                                                                                                 |
| Frontend (CSP estricta) | `src/web/components/admin/charts/PerspectiveDotPlot.tsx`, `src/web/components/admin/AdminReportsSection.tsx`, `src/web/components/admin/pdi-format.ts`, `src/web/i18n/es.ts`, `src/web/styles.css` |
| Pruebas                 | `tests/methodology-360.test.ts`, `tests/import-export.test.ts`, `tests/e2e-lifecycle.test.ts`, `tests/ui-02-polish.test.tsx`                                                                       |
| Backlog                 | `backlog.md`                                                                                                                                                                                       |

---

## Validaciones

- `rg -n 'style=' src/web/` → **0 coincidencias** (CSP estricta).
- `pnpm audit --audit-level high` → **0 vulnerabilidades HIGH/CRITICAL**.
- `pnpm format:check && pnpm typecheck && pnpm lint && pnpm test && pnpm build` → en verde.
- Verificación en vivo sobre `npx wrangler dev --local` (escritorio, móvil `390×844` y emulación `@media print`):
  - Reportes de **Carlos Dirección** y **Elena Producto**: PDI exacto (`+2.17` y brecha de Elena idéntica a Johari), píldoras del Dot Plot con alto contraste WCAG AA, compactación PDF y descarga real del `.xlsx` con hojas `ResumenSeguimiento` (14 filas) y `Evaluaciones360` (168 filas).
  - **0 violaciones CSP** y **0 errores de consola**.
