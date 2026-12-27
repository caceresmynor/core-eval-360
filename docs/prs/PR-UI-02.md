# PR #14 — UI-02: Pulido Integral UX Móvil, Barras Fluidas, Heatmap Fijo, PDF Organizacional y Rueda de Competencias (Área Polar)

- **Rama:** `feature/UI-02-mobile-polish-polar-chart`
- **Ticket:** `UI-02`
- **Estado:** Listo para revisión del Supervisor

---

## 1. Resumen ejecutivo

Este PR cierra los ajustes de UX móvil y visualización ejecutiva detectados en pruebas reales del Panel de Administración y la pantalla de Estado —manteniendo intacta la arquitectura hexagonal, **0 estilos inline (`style=`)** bajo CSP estricta (`style-src 'self'`), soporte completo para **Modo Claro / Oscuro** y exportación limpia vía `@media print`:

1. **Barras 100 % fluidas en *Desempeño Organizacional por Competencia* (`OrgCompetencyBarChart.tsx`):**
   - Reemplaza el SVG rígido que en móvil cortaba la escala en `5` y truncaba nombres.
   - Filas apiladas al 100 % del ancho del contenedor: nombre completo a la izquierda, puntaje (`6.25 · σ 0.72`) y badge semántico a la derecha, barra SVG fluida (`viewBox="0 0 100 10" preserveAspectRatio="none"`) escalada exactamente a `[scaleMin, scaleMax]` y eje de marcas alineado al pie.
2. **Mapa de Calor (*Heatmap*) usable en móvil y escritorio (`AdminReportsSection.tsx`):**
   - Primera columna (**Evaluado**) fija con `sticky left-0 z-10` y fondos sólidos opacos por tema (claro/oscuro + borde derecho sutil).
   - El **nombre del evaluado** es clickeable (con el indicador *"Ver reporte →"*) cuando `completedCount > 0`.
   - Cuando `completedCount === 0`, tanto el nombre como el botón quedan deshabilitados (`disabled`, `aria-disabled="true"`, texto *"Sin respuestas"*).
   - Espaciado optimizado para que las 5 competencias y el botón **Ver reporte** sean visibles de forma limpia en escritorio (`1280px`).
3. **Imprimir / Guardar PDF del Resumen Organizacional (`AdminReportsSection.tsx`, `styles.css`):**
   - Botón **"Imprimir / Guardar PDF"** (`.no-print`) también en el Resumen Organizacional, con encabezado ejecutivo White-Label exclusivo de impresión (`hidden print:block`).
   - Clases `.print-overflow-visible`, `.print-unsticky` y `.print-table-fit` en `@media print` para expandir el Heatmap completo en papel blanco corporativo.
4. **Selector `Radar ↔ Rueda Polar` y nuevo componente SVG puro (`PolarAreaChart.tsx`, `polar-geometry.ts`):**
   - En el Reporte Individual (`competencies.length >= 3`), selector segmentado `.no-print` para alternar entre **Radar** (`RadarChart.tsx`) y **Rueda de Competencias / Área Polar** (*Nightingale Rose*):
     - Sectores iguales coloreados por banda semántica (`Sobresaliente`, `Sólido`, `En desarrollo`, `Prioritario`) con relleno translúcido, borde nítido, arco punteado del **Benchmark Organizacional**, capa opcional por perspectiva y etiquetas completas (hasta 3 líneas en `RadarChart` y `PolarAreaChart` para evitar omitir palabras en nombres largos como *Adaptabilidad y Trabajo en Equipo*).
     - Conserva la vista seleccionada al imprimir en PDF.
5. **Reordenamiento y auditoría de *Proyectos y Avance* (`AdminProjectsSection.tsx`):**
   - **Centro de Distribución y Recordatorios** reubicado **encima** del listado de asignaciones.
   - Sección de **Asignaciones (N)** colapsable con contador claro y píldoras de filtro (`Todas`, `Pendientes`, `Completadas`) ajustadas en **una sola fila limpia** en móvil (`grid-cols-3`).
   - Deduplicación defensiva por `evaluatorId` vía `Map` (auditado en `AdminProjectService.getProjectDetail` y en `AdminProjectsSection.tsx`) + test de integración verificando que un evaluador con 3 asignaciones pendientes aparece **una única vez** con `pendingCount: 3`.
6. **Pulido fino móvil en Admin, Excel y Estado:**
   - `AdminPage.tsx`: botones *Cargar demo* / *Reiniciar demo* en fila compacta `grid-cols-2` en móvil y 3 pestañas equilibradas (`Proyectos`, `Reportes 360°`, `Excel (.xlsx)`) sin aplastar íconos ni romper líneas en 360–412 px.
   - `AdminReportsSection.tsx`: tarjetas **Competencia Líder** y **Brecha Prioritaria** emparejadas en la misma fila con salto natural de hasta 2 líneas (`leading-snug`, sin `truncate`).
   - `AdminImportSection.tsx`: `whitespace-nowrap` en `10 MB` dentro del cuadro de carga.
   - `StatusPage.tsx` y `StatusRow.tsx`: etiqueta `"Request ID"` con `whitespace-nowrap`, UUID con `font-mono text-xs truncate` y botón compacto para copiar al portapapeles.
   - Fix adicional detectado por pruebas SSR: `<title>` de los tres gráficos SVG (`OrgCompetencyBarChart`, `PolarAreaChart`, `GapBarChart`) refactorizados a una sola cadena de plantilla para eliminar advertencias de React en consola.

---

## 2. Validaciones ejecutadas

- `pnpm audit --audit-level high` → **0 vulnerabilidades `HIGH`/`CRITICAL`**.
- `pnpm format:check` → **OK**.
- `pnpm typecheck` (`worker`, `app`, `node` — incluyendo `tests/**/*.tsx` en `tsconfig.app.json`) → **OK**.
- `pnpm lint` (`--max-warnings=0`) → **OK (0 errores, 0 warnings)**.
- `pnpm test` (`vitest.config.ts` actualizado a `tests/**/*.test.{ts,tsx}`) → **20 archivos, 101/101 pruebas en verde** (incluyendo `tests/ui-02-polish.test.tsx`, unicidad de `pendingEvaluators` en `tests/evaluations-admin.test.ts` y `tests/architecture.test.ts`).
- `pnpm build` → **OK** (Worker + SPA cliente).
- **Verificación CSP:** 0 atributos `style=` inline en `src/web/`.
- **Verificación real en `workerd` (`npx wrangler dev --local`) y navegador (390×844 y 1280×800, Claro y Oscuro):**
  - Endpoints `/api/health`, `/admin`, `/status`, `/login`, `/evaluations` → `HTTP 200` con `style-src 'self'`.
  - 0 violaciones de CSP, 0 advertencias de React y 0 errores de aplicación en consola.
  - Verificados visualmente: botones demo en 2 columnas, 3 pestañas equilibradas, Centro de Distribución arriba de Asignaciones colapsables, píldoras en 1 fila, barras fluidas `1–7` sin desborde, Heatmap con columna fija y bloqueo de *Sin respuestas*, toggle `Radar ↔ Rueda Polar`, `10 MB` unido en Excel y `Request ID` truncado con botón de copiar en `/status`.
