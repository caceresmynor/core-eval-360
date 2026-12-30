# PR #22 (`UX-01`): Centro de Ayuda Rápida y Walkthrough Interactivo Nativo

## Resumen

Se implementa un **Manual de Bolsillo** (`HelpGuideModal`) y un **Walkthrough Interactivo 100 % nativo** en React + Tailwind CSS (sin librerías externas de tours), adaptado por rol (`ADMIN` / `isSuperadmin`, `MANAGER` y `EMPLOYEE`), con persistencia segura en `localStorage`, soporte de teclado y exclusión total en impresión PDF (`print:hidden`).

**Alcance garantizado:**

- Cero cambios de esquema SQL / migraciones D1.
- Cero endpoints nuevos de backend.
- Cero librerías externas (`react-joyride`, `driver.js`, `intro.js`, etc.).
- Cero atributos `style=` inline en `src/web/` (CSP estricta; la barra de progreso del tour usa segmentos discretos Tailwind).
- Totalmente oculto en `@media print` (`print:hidden` / `no-print`).

## Archivos creados / modificados

### Nuevos

- `src/web/components/help/walkthrough-steps.ts` — definición pura de pasos por rol (`admin` 6 pasos para `isSuperadmin`, 5 para `ADMIN` estándar, 1 para `MANAGER`; `evaluator` 3 pasos), `targetId`, clase de resaltado `--brand-primary` y helpers seguros de `localStorage` (`try/catch` + soporte SSR).
- `src/web/hooks/useWalkthrough.ts` — contexto y hook `useWalkthrough()`.
- `src/web/components/help/WalkthroughProvider.tsx` — proveedor de estado con persistencia, navegación automática de ruta, atajos de teclado (`ArrowLeft`, `ArrowRight`, `Escape`, ignorando campos editables) y `scrollIntoView({ behavior: 'smooth', block: 'nearest' })`.
- `src/web/components/help/HelpGuideModal.tsx` — modal accesible (`role="dialog"`, `aria-modal="true"`, cierre con `Escape` y clic fuera) con tarjetas escaneables por rol, lanzadores de recorrido y restablecimiento de avisos de bienvenida.
- `src/web/components/help/WelcomeTourBanner.tsx` — banner discreto de primera visita (_"¿Primera vez aquí? Conoce la plataforma en 60 segundos"_) con **Iniciar recorrido** y **Ahora no**.
- `src/web/components/help/GuidedWalkthrough.tsx` — dock flotante móvil/escritorio con insignia `Paso X de Y`, barra de progreso por segmentos discretos, `Anterior`, `Siguiente / Finalizar` y `Cerrar (X)`.
- `tests/ux-walkthrough.test.tsx` — pruebas unitarias y SSR para pasos por rol, accesibilidad, `print:hidden`, cero `style=` inline y seguridad de `localStorage`.
- `docs/prs/PR-UX-01.md` — esta documentación.

### Modificados

- `src/web/i18n/es.ts` — sección centralizada `help` con todos los textos de ayuda, banner, tarjetas y pasos de recorrido.
- `src/web/App.tsx` — envuelve el shell autenticado con `WalkthroughProvider` y navegación automática a `/admin` o `/evaluations`.
- `src/web/components/AppLayout.tsx` — botón compacto `? Ayuda` (`HelpCircle`) junto a `ThemeToggle` (`aria-label="Guía rápida y recorrido interactivo"`, `print:hidden`) y montaje de `HelpGuideModal` y `GuidedWalkthrough`.
- `src/web/pages/AdminPage.tsx` — banner de primera visita, cambio automático de pestaña durante el tour (`consultancy`, `projects`, `questionnaire`, `import`, `reports`, `branding`), resaltado `ring-2 ring-brand-primary` y padding inferior seguro en móvil cuando el dock está activo.
- `src/web/pages/EvaluationsPage.tsx` — banner de primera visita y resaltado en las 3 zonas (`assignments`, selector dual Matriz/Individual y contenido evaluativo).
- `backlog.md` — registro de `UX-01` en `Done` con enlace al PR #22.

## Decisiones clave

1. **Separación pura (`walkthrough-steps.ts`)**: permite validar exhaustivamente el contrato de pasos, objetivos, permisos y resiliencia de `localStorage` en Vitest (entorno Node) sin depender del DOM.
2. **Tokens corporativos dinámicos (`ring-brand-primary`, `bg-brand-primary`, `bg-brand-accent-soft`)**: se integran automáticamente con Modo Claro, Modo Oscuro y las 6 paletas White-Label existentes.
3. **Teclado y accesibilidad**: el dock usa `role="dialog"` no modal (`aria-modal="false"`) y `aria-live="polite"`; los atajos `ArrowLeft`/`ArrowRight` se ignoran si el foco está dentro de `<input>`, `<textarea>`, `<select>` o `[contenteditable]`.
4. **Convención TypeScript (`tests/ux-walkthrough.test.tsx`)**: utiliza extensión `.tsx` alineada con `tests/ui-02-polish.test.tsx` para ser verificada por `tsconfig.app.json` con `react-jsx` y `DOM` sin modificar `tsconfig*.json`.

## Validaciones

- `pnpm format` → OK
- `! rg -n 'style=' src/web/` → OK (0 ocurrencias)
- `pnpm format:check` → OK
- `pnpm typecheck` → OK (`tsconfig.worker.json`, `tsconfig.app.json`, `tsconfig.node.json`)
- `pnpm lint` → OK (`eslint . --max-warnings=0`)
- `pnpm test` → OK (**25 archivos, 136/136 pruebas en verde**, incluyendo `tests/ux-walkthrough.test.tsx` y `tests/architecture.test.ts`)
- `pnpm build` → OK (`dist/core_eval_360` y `dist/client`)
- `pnpm audit --audit-level high` → **Nota preexistente ajena a este PR:** se detectaron 2 advisories `high` recién publicados en `ws@8.23.1` (`GHSA-rx28-c24h-x234`, `GHSA-w7p6-25gg-jppr`, parche `>=8.23.2`), dependencia transitiva únicamente de `devDependencies` (`@cloudflare/vite-plugin` → `wrangler` → `miniflare` → `ws`). No se modificaron `package.json` ni `pnpm-lock.yaml` en este PR para mantener el alcance estrictamente en UI.
- Verificación local en `npx wrangler dev --local` (puerto `8788`):
  - `GET /api/health` → `200`, `POST /api/auth/magic-link` (con `Origin: http://localhost:8788`) → `200`.
  - Headers CSP en `/login`: `style-src 'self'` intacto, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`.
  - Bundle servido (`dist/client/assets/index-BgTZGDpk.js`) verificado con textos de ayuda y claves `core-eval-360:walkthrough:admin:v1` / `evaluator:v1`.
  - Subagente de navegador confirmó `0` elementos `[style]` y `0` violaciones CSP en `/login`; su petición `POST /api/auth/magic-link` quedó bloqueada con `403` en el entorno de navegador remoto antes de llegar a `wrangler` (confirmado en logs del servidor).

## Pasos de prueba manual

1. Iniciar sesión como `admin@demo.example` y confirmar el banner _"¿Primera vez aquí?"_ en Administración (o restablecer avisos desde **Ayuda**).
2. Abrir el botón `? Ayuda` de la cabecera y validar las tarjetas por rol (`Modo Consultora` visible solo para `isSuperadmin`).
3. Iniciar el recorrido **Admin** y avanzar con clic o `ArrowRight` verificando cambio automático por `Clientes → Proyectos → Cuestionario → Excel → Reportes → Marca` y resaltado sin desbordamiento en escritorio y móvil (390px).
4. Iniciar el recorrido **Evaluador** desde **Ayuda** y confirmar la navegación automática a **Mis Evaluaciones** y el recorrido por los 3 pasos.
5. Verificar vista de impresión (`@media print`) confirmando que el botón `? Ayuda`, el banner, el modal y el dock quedan completamente ocultos.
