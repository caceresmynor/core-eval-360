# PR-CFG-01 — Constructor de Proyectos y Cuestionarios, Personalización White-Label en Vivo y `GapBarChart` Fluido

- **Rama:** `feature/CFG-01-questionnaire-builder-whitelabel`
- **Tarea en backlog:** `CFG-01`
- **PR:** #15
- **Cambios de esquema SQL / D1:** **Ninguno (0 migraciones nuevas)** — reutiliza exclusivamente `tenants.name`, `tenants.branding_json`, `projects`, `competencies`, `questions`, `answers` y `audit_logs`.

---

## 1. Resumen ejecutivo

Este PR entrega capacidades completas de autoservicio para equipos de RRHH (`ADMIN`) sin tocar el esquema de base de datos ni comprometer la arquitectura hexagonal, la CSP estricta ni el aislamiento Multi-Tenant:

1. **Gestión de Proyectos y Ciclo de Vida (`POST/PATCH /api/admin/projects`):**
   - Creación de proyectos en estado `DRAFT` o `ACTIVE` con opción _"Incluir plantilla estándar 360°"_ (precarga idempotente de 5 competencias ejecutivas, 10 preguntas en escala 1–7 y 2 preguntas abiertas).
   - Cambio rápido de estado (`Borrador` → `Activo` → `Cerrado`) desde el detalle del proyecto.
   - Protección en `EvaluationService`: si un proyecto pasa a `CLOSED` (o no está `ACTIVE`), cualquier intento de guardar borrador (`PUT /api/assignments/:id/answers`) o enviar (`POST /api/assignments/:id/submit`) se rechaza con **HTTP 409 Conflict**.
2. **Constructor de Cuestionario 360° (`/api/admin/projects/:id/questionnaire`, `/competencies`, `/questions`):**
   - CRUD completo de competencias y preguntas (`SCALE` 1–5 o 1–7 y `TEXT` abierto, obligatoria/opcional).
   - **Protección de integridad histórica:** competencias o preguntas con respuestas registradas (`answers > 0`) muestran insignia _"Protegida · N respuestas"_ y bloquean borrado o cambios de tipo/escala con **HTTP 409 Conflict** (permitiendo aún ajustar redacción u obligatoriedad).
3. **Personalización White-Label en Vivo (`GET/PATCH /api/admin/branding`):**
   - Configuración persistente de `organizationName`, `subtitle`, `badgeText` (1–4 caracteres alfanuméricos) y `themePalette` entre **6 paletas corporativas curadas** (`blue`, `indigo`, `emerald`, `teal`, `slate`, `rose`).
   - **100 % CSP-safe:** aplica `data-brand-theme` en `<html>` usando variables `--brand-*` definidas en `src/web/styles.css` (con soporte completo para **Modo Claro**, **Modo Oscuro** e **impresión PDF `@media print`**), eliminando estilos inline y mutaciones CSSOM.
   - **Correos HTML sincronizados:** `AuthService` y `AdminProjectService` resuelven la paleta hexadecimal WCAG AA del Tenant y la pasan a `buildMagicLinkEmailTemplate` para que los correos de Resend reflejen el color y nombre corporativo reales.
4. **Micro-pulido responsivo de `GapBarChart.tsx`:**
   - Rediseñado a filas apiladas fluidas al 100 % del ancho con barras divergentes SVG (`viewBox="0 0 100 10"` y `preserveAspectRatio="none"`), eliminando el scroll horizontal en móvil y evitando cualquier recorte de etiquetas como _"Consenso moderado"_ en pantalla móvil y en exportación PDF.

---

## 2. Archivos principales creados / modificados

| Capa          | Archivos                                                                                                                                                                                                                                                                                                                                                                                                                                                | Propósito                                                                                                                                                                                             |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Shared**    | `src/shared/constants.ts`, `src/shared/types.ts`, `src/shared/branding.ts`, `src/shared/schemas.ts`                                                                                                                                                                                                                                                                                                                                                     | Constantes de 6 paletas, tipos `TenantBranding`, helpers puros `resolveTenantBranding`/`getBrandPaletteHex` y esquemas Zod.                                                                           |
| **Domain**    | `src/domain/ports/repositories.ts`, `src/domain/ports/mailer.ts`, `src/domain/services/standard-template.ts`, `src/domain/services/questionnaire-service.ts`, `src/domain/services/branding-service.ts`, `src/domain/services/evaluation-service.ts`, `src/domain/services/email-template.ts`, `src/domain/services/auth-service.ts`, `src/domain/services/admin-project-service.ts`                                                                    | Servicios 100 % puros (0 imports de infraestructura), guardas de integridad (`409`), bloqueo de proyectos cerrados y colores de marca en correos.                                                     |
| **Infra**     | `src/infra/db/d1/repositories/tenant-repository.ts`, `src/infra/db/d1/repositories/competency-question-repository.ts`, `src/infra/db/d1/repositories/evaluation-repositories.ts`, `src/infra/container.ts`                                                                                                                                                                                                                                              | Métodos `update`/`updateNameAndBranding`/`countByQuestionIds` con `tenantId` obligatorio en `WHERE` y wiring en Composition Root.                                                                     |
| **API**       | `src/api/routes/admin-projects.ts`, `src/api/routes/auth.ts`                                                                                                                                                                                                                                                                                                                                                                                            | 11 nuevos endpoints `ADMIN`-only con validación Zod y exposición de `tenant.branding` en `/auth/me`, `/auth/verify` y `/auth/login`.                                                                  |
| **Web (SPA)** | `src/web/styles.css`, `src/web/theme/brand.ts`, `src/web/components/AppLayout.tsx`, `src/web/pages/AdminPage.tsx`, `src/web/components/admin/AdminProjectsSection.tsx`, `src/web/components/admin/AdminQuestionnaireSection.tsx`, `src/web/components/admin/AdminBrandingSection.tsx`, `src/web/components/admin/charts/GapBarChart.tsx`, `src/web/lib/api-types.ts`, `src/web/lib/api-client.ts`, `src/web/lib/admin-helpers.ts`, `src/web/i18n/es.ts` | 6 paletas CSS (Claro/Oscuro/Print), UI Mobile-First con 5 pestañas en Admin, Constructor de Cuestionario, Personalización White-Label con vista previa en vivo y `GapBarChart` fluido.                |
| **Tests**     | `tests/questionnaire-branding.test.ts`, `tests/admin-panel-helpers.test.ts`, `tests/ui-02-polish.test.tsx`                                                                                                                                                                                                                                                                                                                                              | Pruebas integrales de ciclo de proyecto, cuestionario, integridad `409`, branding en vivo + Resend HTML, RBAC (`403`), aislamiento Multi-Tenant (`404`), `audit_logs` sin PII y SSR de `GapBarChart`. |

---

## 3. Seguridad y arquitectura verificada

- **Arquitectura Hexagonal:** `tests/architecture.test.ts` en verde (cero imports de Cloudflare/Drizzle/Hono/Zod en `src/domain/`).
- **RBAC _default-deny_ y Zero-Trust Multi-Tenant:** todos los endpoints nuevos exigen `requireAuth()` + `requireRole('ADMIN')`, utilizan únicamente el `tenantId` de la sesión verificada y devuelven `403` para `MANAGER`/`EMPLOYEE` y `404` para recursos de otro Tenant.
- **CSP estricta:** 0 atributos `style=` inline en `src/web/`.
- **Auditoría sin PII:** eventos `ADMIN_PROJECT_CREATED`, `ADMIN_PROJECT_UPDATED`, `ADMIN_QUESTIONNAIRE_UPDATED` y `ADMIN_BRANDING_UPDATED` registrados únicamente con IDs, estados y conteos.

---

## 4. Validaciones ejecutadas

- `pnpm audit --audit-level high` → 0 vulnerabilidades `HIGH`/`CRITICAL`.
- `pnpm format:check` → 100 % formateado con Prettier.
- `pnpm typecheck` → 0 errores (`tsconfig.worker.json`, `tsconfig.app.json`, `tsconfig.node.json`).
- `pnpm lint` → 0 errores y 0 warnings.
- `pnpm test` → 21 archivos de prueba, 107 pruebas en verde.
- `pnpm build` → bundle cliente + Worker generado sin errores.
- **Verificación en vivo (`npx wrangler dev --local` + navegador a 390 px y desktop):** creación de proyecto, constructor de cuestionario, cambio de paleta White-Label en vivo sin recarga y validación visual de `GapBarChart` sin recortes ni errores de consola/CSP.

---

## 5. Pasos de prueba en el Preview de Cloudflare

1. Inicia sesión como **Ana Administración (`ADMIN`)** desde `/login` (cargando datos demo si la base está vacía) y abre **Administración**.
2. En **Proyectos**, pulsa **+ Nuevo proyecto**, crea un ciclo con la opción _"Incluir plantilla estándar 360°"_ y prueba cambiar el estado entre `Borrador`, `Activo` y `Cerrado`.
3. En **Cuestionario**, verifica las insignias _"Protegida · N respuestas"_ en las preguntas sembradas, agrega una nueva competencia con preguntas de escala `1–5` y texto abierto, edítalas y elimínalas.
4. En **Marca**, cambia el nombre de la organización, subtítulo, insignia (ej. `HT`) y selecciona **Esmeralda** o **Índigo**; guarda y confirma que toda la cabecera, botones, modo oscuro y la vista previa de impresión PDF adoptan la nueva identidad al instante y persisten al recargar.
5. En **Reportes**, abre un reporte individual en móvil (390 px) o en vista previa de impresión PDF y confirma que **Brechas frente a la Organización (Δ) y Consenso (σ)** muestra los nombres completos y _"Consenso moderado"_ sin scroll horizontal ni recortes.
