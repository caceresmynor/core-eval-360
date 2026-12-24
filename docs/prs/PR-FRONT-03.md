# PR #7 — `FRONT-03`: Panel de Administración Completo

## 1. Resumen ejecutivo

Este PR reemplaza la vista puente `AdminBridgePage` por el **Panel de Administración completo** (`AdminPage`), Mobile-First, 100 % White-Label y conectado a todas las APIs reales de proyectos, ingesta masiva `.xlsx`, exportación segura y emisión de Magic Links.

### Funcionalidades entregadas

1. **Proyectos y Métricas de Avance (`ADMIN` y `MANAGER`):**
   - Tarjetas KPI globales (proyectos totales/activos, asignaciones totales, completadas, pendientes y porcentaje de avance global con `<progress>` compatible con CSP estricta).
   - Listado interactivo de proyectos del Tenant con barra de progreso individual y exportación rápida `.xlsx`.
   - Detalle de proyecto con filtro de asignaciones (`Todas` / `Pendientes` / `Completadas`), vista responsiva (tarjetas en móvil, tabla semántica en escritorio), evaluador, evaluado, relación, estado y fecha de cierre.
   - Botón **«Exportar Excel (.xlsx)»** conectado a `GET /api/admin/projects/:id/export?format=xlsx` con descarga directa de blob, nombre de archivo desde `Content-Disposition`, indicador de carga y manejo de errores.
2. **Ingesta Masiva de Excel (`ADMIN` solamente):**
   - Descarga directa de la plantilla oficial (`GET /api/import/template`).
   - Guía visual de los 7 encabezados exactos (`EvaluatorEmail`, `EvaluatorName`, `EvaluateeEmail`, `EvaluateeName`, `ProjectName`, `TenantName`, `Role`) y recordatorio del `TenantName` activo.
   - Selector táctil y drag-and-drop `.xlsx` con validación previa en cliente (extensión `.xlsx`, archivo no vacío y límite ≤ 10 MB).
   - Carga `multipart/form-data` hacia `POST /api/import` con `credentials: "include"`, invalidación automática de caché TanStack Query (`['admin-projects']`, `['admin-project-detail']`) y feedback diferenciado para:
     - **HTTP 200:** éxito total con resumen de 5 métricas.
     - **HTTP 207 Multi-Status:** carga parcial con banner de advertencia y tabla/tarjetas responsivas de `errors[]` (`Fila`, `Campo`, `Código`, `Detalle`).
     - **HTTP 400 / 413:** error estructural o de tamaño con mensaje claro del servidor.
3. **Centro de Magic Links (`ADMIN` solamente):**
   - Emisión masiva para todos los evaluadores con asignaciones pendientes en el proyecto (`POST /api/admin/projects/:id/magic-links`) y emisión individual por evaluador (`{ evaluatorId }`).
   - En `EMAIL_MODE=preview`, presenta los enlaces generados en tarjetas listas para demo con botón **«Copiar enlace»** (confirmación visual «Copiado») y **«Abrir»** en nueva pestaña.
4. **Utilidad Demo y Coherencia RBAC:**
   - Detección automática de `DEMO_MODE` mediante `GET /api/auth/demo-users` con botón discreto **«Cargar / verificar datos demo»** (`POST /api/dev/seed`) que muestra conteos creados/existentes y recarga proyectos.
   - Para el rol `MANAGER`, se ocultan las pestañas y acciones exclusivas de `ADMIN` (Ingesta Masiva y Centro de Magic Links) con un aviso informativo de alcance, manteniendo total coherencia con el RBAC _default-deny_ del servidor.

## 2. Contratos de API consumidos

| Endpoint                                     | Método | Roles permitidos        | Uso en `FRONT-03`                                                     |
| -------------------------------------------- | ------ | ----------------------- | --------------------------------------------------------------------- |
| `/api/admin/projects`                        | `GET`  | `ADMIN`, `MANAGER`      | KPIs globales y listado de proyectos del Tenant                       |
| `/api/admin/projects/:id`                    | `GET`  | `ADMIN`, `MANAGER`      | Detalle del proyecto y listado de asignaciones                        |
| `/api/admin/projects/:id/export?format=xlsx` | `GET`  | `ADMIN`, `MANAGER`      | Descarga binaria `.xlsx` sanitizada contra _Formula Injection_        |
| `/api/admin/projects/:id/magic-links`        | `POST` | `ADMIN`                 | Emisión masiva o individual (`{ evaluatorId }`) de Magic Links        |
| `/api/import/template`                       | `GET`  | `ADMIN`                 | Descarga de `core-eval-360-template.xlsx`                             |
| `/api/import`                                | `POST` | `ADMIN`                 | Ingesta `multipart/form-data` (respuestas `200`, `207`, `400`, `413`) |
| `/api/dev/seed`                              | `POST` | Demo (`DEMO_MODE=true`) | Verificación / carga idempotente de datos demo                        |

## 3. Archivos creados y modificados

- `backlog.md`: mueve `FRONT-01` y `FRONT-02` a `Done` (PR #6) y `FRONT-03` a `Doing`.
- `src/web/lib/api-types.ts`: DTOs puros para proyectos admin, asignaciones, Magic Links, ingesta (`200`/`207`) y seed.
- `src/web/lib/admin-helpers.ts`: validación client-side de `.xlsx`, intérprete de respuestas de `/api/import`, matriz de permisos RBAC, agregación de KPIs globales, extracción de evaluadores pendientes y parseo de `Content-Disposition`.
- `src/web/lib/api-client.ts`: métodos tipados de administración, descarga binaria con `triggerBrowserDownload` y subida `multipart/form-data`.
- `src/web/i18n/es.ts`: diccionario completo en español para todo el Panel de Administración.
- `src/web/components/admin/AdminProjectsSection.tsx`: KPIs, listado/detalle de proyectos, filtros, exportación `.xlsx` y Centro de Magic Links.
- `src/web/components/admin/AdminImportSection.tsx`: descarga de plantilla, guía de encabezados, dropzone `.xlsx` y reporte HTTP `200`/`207`/`400`.
- `src/web/pages/AdminPage.tsx`: contenedor principal del panel con pestañas según rol y utilidad demo.
- `src/web/App.tsx`: reemplaza `AdminBridgePage` por `AdminPage` y limpia cachés admin al cerrar sesión.
- `src/web/pages/AdminBridgePage.tsx`: eliminado.
- `tsconfig.node.json`: incluye `src/web/lib/admin-helpers.ts` para typecheck de pruebas en Node.
- `tests/admin-panel-helpers.test.ts`: 14 pruebas unitarias cubriendo validación `.xlsx`, respuestas `200`/`207`/`400`/`413`, RBAC (`ADMIN`/`MANAGER`/`EMPLOYEE`), KPIs y evaluadores pendientes.

## 4. Decisiones de seguridad y arquitectura

- **Zero-Trust Multi-Tenant:** el frontend nunca envía ni manipula `tenantId`; todas las peticiones usan cookie `HttpOnly` vía `credentials: "include"` y el servidor deriva el Tenant de la sesión.
- **CSP estricta (`style-src 'self'`):** cero atributos `style` inline dinámicos; todas las barras de progreso usan el elemento nativo `<progress>` estilizado con clases Tailwind.
- **Sin nuevas dependencias:** se reutilizan `lucide-react` y `@tanstack/react-query` ya auditados (0 CVEs).

## 5. Validaciones ejecutadas

- `pnpm format:check` → **OK**
- `pnpm typecheck` → **OK** (`tsconfig.worker.json`, `tsconfig.app.json`, `tsconfig.node.json`)
- `pnpm lint` → **OK** (0 errores, 0 warnings)
- `pnpm test` → **OK** (**13 suites, 75/75 tests en verde**, incluyendo `tests/architecture.test.ts` y `tests/admin-panel-helpers.test.ts`)
- `pnpm build` → **OK** (`dist/core_eval_360/` + `dist/client/`)
- `npx wrangler dev --local` (`workerd`) → `/admin` y `/` responden `HTTP 200 (text/html; charset=utf-8)`, `/api/health` responde `HTTP 200` JSON, **0 excepciones**.

## 6. Pasos de prueba en Preview de Cloudflare

1. Abre la URL de Preview del PR #7 y accede en `/login` con el perfil **Administrador** desde _Acceso rápido (Modo Demo)_ (si la BD está vacía, pulsa _Cargar datos de demostración_).
2. Navega a **Administración** (`/admin`):
   - En **Proyectos y Avance**, revisa los KPIs globales, selecciona _Evaluación Anual 360° 2026_, filtra asignaciones por `Pendientes`/`Completadas` y pulsa **Exportar Excel (.xlsx)** para verificar la descarga.
   - En **Centro de Magic Links**, pulsa **Emitir Magic Links** (o el botón individual de un evaluador), copia el enlace o ábrelo en una nueva pestaña para validar el inicio de sesión sin fricción.
   - En **Ingesta Masiva (.xlsx)**, descarga la plantilla oficial con **Descargar plantilla .xlsx**, súbela nuevamente para validar respuesta **HTTP 200** (idempotente) y prueba subir un archivo con una fila inválida (p. ej. auto-asignación o `TenantName` distinto) para comprobar el reporte **HTTP 207 Multi-Status** con la tabla de errores.
3. Cierra sesión e ingresa con el perfil **Líder (`MANAGER`)** y entra a `/admin`: verifica que solo se muestren Proyectos, Métricas y Exportación `.xlsx`, sin acceso a Ingesta Masiva ni Magic Links.
