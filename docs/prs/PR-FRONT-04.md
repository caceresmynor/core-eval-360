# PR #8 — `FRONT-04`: Pulido Visual y UX Enterprise Mobile-First

## 1. Resumen ejecutivo

Este PR eleva la estética visual y la usabilidad móvil de `core-eval-360` a un estándar SaaS B2B corporativo (Light-First White-Label), corrigiendo los detalles de layout detectados en pruebas reales desde dispositivo móvil y garantizando alto contraste en ambos temas (Claro y Oscuro) bajo CSP estricta.

### Mejoras entregadas

1. **Paleta Corporativa Light-First White-Label + Toggle Claro/Oscuro:**
   - **Tema Claro por defecto** independientemente de `prefers-color-scheme`, con superficie gris hielo (`#F8FAFC`), tarjetas blancas (`#FFFFFF`), bordes sutiles (`#E2E8F0`), texto pizarra profundo (`#0F172A` / `#475569`), azul corporativo (`#2563EB` / `#1D4ED8`, acento `#EFF6FF`) y estados semánticos AA/AAA (esmeralda `#059669` / `#ECFDF5`, ámbar `#B45309` / `#FFFBEB`, carmesí `#DC2626` / `#FEF2F2`).
   - Todos los colores viven como variables `--brand-*` en `src/web/styles.css` (100 % personalizables por Tenant en tiempo de ejecución vía CSSOM sin estilos inline prohibidos).
   - Toggle discreto **Claro / Oscuro** (`ThemeToggle`, ≥ `44×44 px`) en la cabecera autenticada (`AppLayout`) y en `LoginPage`, persistido únicamente bajo la clave no sensible `ce360_theme` en `localStorage` y aplicado mediante `data-theme="light" | "dark"` en `<html>`.
2. **Escala `1–7` Simétrica en Una Sola Fila:**
   - En `IndividualEvaluationView` y `MatrixEvaluationView`, los botones numéricos `1–7` se renderizan siempre en una sola fila simétrica (`grid-cols-7 gap-1.5 sm:gap-2`, altura mínima táctil `44px`), eliminando el salto del botón `7` a una segunda fila.
   - Se añaden etiquetas discretas en los extremos (`1 · Muy bajo` a la izquierda y `7 · Sobresaliente` a la derecha) para orientar a usuarios no técnicos.
3. **Modo Matriz Verdaderamente Adaptativo (`MatrixEvaluationView`):**
   - **En Móvil (`< md`):** reemplaza la tabla recortada por una **Matriz Agrupada por Pregunta**:
     - Barra superior horizontal compacta con las fichas de cada evaluado (nombre, relación, progreso `X/Y`, barra `<progress>`, estado `Pendiente`/`Completada` y botón `Enviar` sin recortes).
     - Agrupado por Competencia, cada **Pregunta** se presenta en una tarjeta al 100 % de ancho con una fila limpia por evaluado y su escala `1–7` completa (o textarea `OPEN`), conservando la comparación directa de todos los evaluados en una misma pregunta sin scroll horizontal incómodo.
   - **En Escritorio / Tablet (`md:` en adelante):** tabla semántica con columna de preguntas fija (`sticky left-0` con sombra sutil), encabezados de competencia `sticky left-0` (sin recortes al hacer scroll horizontal), columnas de evaluados con barra de progreso + `Enviar` y botones `1–7` en una sola línea.
   - Comparte el mismo `useEvaluationStore` (alternar **Matriz ↔ Individual** conserva 100 % de los borradores sin llamadas de red).
4. **Refinamiento UX en Evaluaciones y Panel Admin:**
   - Cabecera de controles más compacta en móvil dentro de `EvaluationsPage.tsx` para que las preguntas aparezcan de inmediato.
   - Estilo unificado `progress.brand-progress` en `styles.css` (sin `style` inline) visible en modo claro y oscuro.
   - Unificación de tokens semánticos (`brand-success-bg`, `brand-warning-bg`, `brand-danger-bg`, `brand-border`) en `AdminPage`, `AdminProjectsSection` y `AdminImportSection` para contraste nítido en ambos temas.

## 2. Archivos creados y modificados

- `backlog.md`: mueve `FRONT-03` a `Done` (PR #7) y registra `FRONT-04` en `Doing`.
- `src/web/styles.css`: paleta corporativa Light-First, tema oscuro explícito vía `:root[data-theme='dark']`, aliases de tokens semánticos y estilos base `progress.brand-progress`.
- `src/web/theme/color-mode.ts`: helpers puros (`resolveColorMode`, `readStoredColorMode`, `persistColorMode`, `toggleColorMode`, `applyColorMode`) con clave `ce360_theme`.
- `src/web/theme/theme-context.ts` y `src/web/theme/ThemeProvider.tsx`: proveedor de tema global en React.
- `src/web/components/ThemeToggle.tsx`: botón accesible de cambio Claro/Oscuro.
- `src/web/App.tsx`, `src/web/components/AppLayout.tsx`, `src/web/pages/LoginPage.tsx`: integración de `ThemeProvider` y `ThemeToggle`.
- `src/web/components/IndividualEvaluationView.tsx`: escala simétrica `1–7` en una fila + etiquetas en los extremos.
- `src/web/components/MatrixEvaluationView.tsx`: rediseño adaptativo (tarjetas agrupadas por pregunta en móvil + tabla sticky mejorada en escritorio).
- `src/web/pages/EvaluationsPage.tsx`: cabecera compacta móvil y barra `brand-progress`.
- `src/web/components/admin/AdminProjectsSection.tsx`, `src/web/components/admin/AdminImportSection.tsx`, `src/web/pages/AdminPage.tsx`: tokens semánticos para contraste consistente en claro y oscuro.
- `src/web/i18n/es.ts`: textos de toggle de tema, etiquetas de extremos de escala y tira de evaluados móvil.
- `tsconfig.node.json` y `tests/theme-color-mode.test.ts`: 5 nuevas pruebas unitarias para el comportamiento Light-First y persistencia de `ce360_theme`.

## 3. Validaciones ejecutadas

- `pnpm format:check` → **OK**
- `pnpm typecheck` → **OK** (`tsconfig.worker.json`, `tsconfig.app.json`, `tsconfig.node.json`)
- `pnpm lint` → **OK** (0 errores, 0 warnings)
- `pnpm test` → **OK** (**14 suites, 80/80 tests en verde**, incluyendo `tests/architecture.test.ts`, `tests/evaluation-store.test.ts`, `tests/admin-panel-helpers.test.ts` y `tests/theme-color-mode.test.ts`)
- `pnpm build` → **OK** (`dist/core_eval_360/` + `dist/client/`)
- `npx wrangler dev --local` (`workerd`) → `/`, `/login`, `/evaluations`, `/admin` responden `HTTP 200 (text/html; charset=utf-8)` y `/api/health` responde `HTTP 200` JSON con **0 excepciones**.

## 4. Pasos de verificación en Preview de Cloudflare

1. Abre la URL de Preview del PR #8 desde el teléfono o navegador de escritorio: verifica que carga en **Modo Claro corporativo** por defecto (`#F8FAFC` / tarjetas `#FFFFFF`).
2. Prueba el botón de **Tema Claro / Oscuro** en `/login` y luego dentro de la app autenticada; recarga la página y confirma que se conserva la preferencia (`ce360_theme`).
3. Ingresa con cualquier usuario demo y abre `/evaluations`:
   - En **Vista Individual**, confirma que la escala `1–7` aparece en una sola fila simétrica con `1 · Muy bajo` y `7 · Sobresaliente` debajo.
   - Cambia a **Vista Matriz** en móvil (`< 768px`): verifica la barra superior de evaluados con progreso y botón `Enviar` sin recortes, y las tarjetas por pregunta con todos los evaluados apilados al 100 % de ancho.
   - Marca valores en Matriz y regresa a Individual: comprueba que el borrador sigue intacto sin recargar.
4. Abre `/admin` con el perfil Administrador y revisa KPIs, filtros, tabla de asignaciones, ingesta `.xlsx` y Magic Links tanto en modo claro como en modo oscuro.
