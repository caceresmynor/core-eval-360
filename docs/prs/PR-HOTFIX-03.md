# PR #21 (`HOTFIX-03`) — Insignia PDF White-Label dinámica, eliminación de página en blanco, PDI íntegro y pulido UX post-CONSULT-01

## Resumen ejecutivo

Hotfix cosmético pequeño y enfocado para corregir 5 detalles visuales detectados en producción tras `CONSULT-01`, sin cambios de esquema SQL/D1, sin alterar contratos de API ni lógica de dominio, y manteniendo CSP estricta (cero `style=` inline):

1. **Insignia White-Label dinámica en encabezados PDF (`AdminReportsSection.tsx`, `AdminPage.tsx`, `App.tsx`):**
   - Prop `brandBadgeText` conectada desde `auth.tenant.branding?.badgeText` hasta `OrganizationalDashboard` e `IndividualReportView` (con fallback seguro `'360'`).
   - Los reportes de _Industrias Pacífico S.A._ ahora imprimen la insignia **`IP`** en lugar del texto fijo `"360"`.
2. **Eliminación de página 2/2 en blanco en PDF Organizacional (`styles.css`, `AppLayout.tsx`, `AdminPage.tsx`, `AdminReportsSection.tsx`):**
   - Se eliminó el desborde vertical de `min-h-dvh` / `flex-col` en `@media print` (`print:block print:min-h-0` en `AppLayout`, `print:p-0` en `<main>`, `height: auto !important; min-height: 0 !important; margin: 0 !important; padding: 0 !important;` en `html, body` y `margin: 0 !important` en `main`).
   - Se añadió `print:space-y-0` en los wrappers con controles `.no-print` y compactación ejecutiva (`print-report-stack`, `print-card-compact`) en las tarjetas KPI y barras del Resumen Organizacional para imprimir exactamente en **1 página limpia**.
3. **Bloque PDI íntegro en PDF Individual (`AdminReportsSection.tsx`):**
   - Se agregó `print-avoid-break` a la sección **"Sugerencias Determinísticas para Plan de Desarrollo Individual (PDI)"** para evitar que quede 1 viñeta suelta al pie de una página y el resto en la siguiente.
4. **UX del banner de cambio de empresa (`AdminPage.tsx`):**
   - Auto-cierre tras **4 segundos** para avisos `success`.
   - Limpieza inmediata al cambiar de pestaña administrativa (`handleSelectTab`).
   - Botón discreto de cerrar (`X`) accesible con `aria-label="Cerrar notificación"`.
5. **Copy en pestaña `Clientes` y tarjeta `Solo WhatsApp` (`es.ts`, `AdminConsultancySection.tsx`, `AdminProjectsSection.tsx`):**
   - Pluralización correcta en `statsSummary`: `"1 proyecto"` / `"N proyectos"`, `"1 usuario"` / `"N usuarios"`, `"1 evaluación"` / `"N evaluaciones"`.
   - Placeholders claros en los `<select>` del clonador entre empresas (`"Selecciona un proyecto origen…"` y `"Selecciona la empresa destino…"`).
   - Se eliminó la repetición de `"Solo WhatsApp"` en la línea inferior de contacto de los evaluadores `whatsappOnly` (se mantiene únicamente la insignia verde `Solo WhatsApp` y debajo solo el número de teléfono con su ícono).

---

## Archivos modificados

- `src/web/styles.css`
- `src/web/components/AppLayout.tsx`
- `src/web/App.tsx`
- `src/web/pages/AdminPage.tsx`
- `src/web/components/admin/AdminReportsSection.tsx`
- `src/web/components/admin/AdminConsultancySection.tsx`
- `src/web/components/admin/AdminProjectsSection.tsx`
- `src/web/i18n/es.ts`
- `tests/ui-02-polish.test.tsx`
- `backlog.md`
- `docs/prs/PR-HOTFIX-03.md`

---

## Validaciones ejecutadas

- `pnpm format && ! rg -n 'style=' src/web/ && pnpm audit --audit-level high && pnpm format:check && pnpm typecheck && pnpm lint && pnpm test && pnpm build`
- Verificación en vivo en `npx wrangler dev --local` con 0 errores de consola y 0 violaciones CSP.

---

## Pasos sugeridos para probar en revisión

1. Iniciar sesión como `admin@demo.example` y cambiar a **Industrias Pacífico S.A.** desde el selector superior o la pestaña **Clientes**. Confirmar que el banner verde se cierra solo tras ~4 s (o al hacer clic en la `X` / cambiar de pestaña).
2. En **Clientes**, comprobar la pluralización `"1 proyecto"` en _Industrias Pacífico S.A._ y los placeholders claros en **Clonar cuestionario hacia otra empresa cliente**.
3. En **Reportes → Imprimir / Guardar PDF** de _Liderazgo 2025_, confirmar insignia **`IP`** y exactamente **1 página limpia** (sin página 2/2 en blanco).
4. En **Organización Demo 360 → Proyectos**, confirmar que **Mateo Campo** muestra la insignia verde `Solo WhatsApp` y debajo únicamente el teléfono `+50255500009`.
5. En **Organización Demo 360 → Reportes → Carlos Dirección → Imprimir / Guardar PDF**, confirmar que el bloque de **Sugerencias PDI** no se parte entre páginas.
