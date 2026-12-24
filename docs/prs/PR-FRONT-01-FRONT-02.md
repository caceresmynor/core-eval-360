# PR-FRONT-01-FRONT-02 — Shell UI White-Label, Auth/Magic Links Demo y Portal Evaluador Dual Mobile-First

## Resumen ejecutivo

PR consolidado que implementa **FRONT-01** y **FRONT-02** en la SPA React 19 + Tailwind CSS v4 sobre Cloudflare Workers Static Assets:

- **Sistema de diseño White-Label Mobile-First (`FRONT-01`):**
  - Tokens CSS `--brand-*` aplicados dinámicamente por Tenant (`brandingJson` validado por `applyBrandTheme`), alto contraste en modo claro/oscuro y controles táctiles mínimos de **44×44 px** (`min-h-11 min-w-11`).
  - Enrutador SPA sin recargas (`/`, `/login`, `/auth/verify`, `/evaluations`, `/admin`, `/status`) con protección de rutas según sesión (`GET /api/auth/me`) y rol (`ADMIN`/`MANAGER` para `/admin`).
  - Shell autenticado (`AppLayout`) con marca del Tenant, navegación responsive, perfil + rol y cierre de sesión (`POST /api/auth/logout`).
- **Autenticación sin fricción y Acceso Rápido Demo (`FRONT-01`):**
  - `/login` con pestañas **Acceso con Magic Link** (`POST /api/auth/magic-link` + tarjeta _"Enlace de acceso (Modo Demo)"_ con entrar/copiar) y **Contraseña (Admin)** (`POST /api/auth/login`).
  - **Tarjeta de Acceso Rápido Demo** automática cuando `GET /api/auth/demo-users` devuelve `200`: si la BD aún no tiene datos demo, ofrece botón **"Cargar datos de demostración"** (`POST /api/dev/seed`); con datos cargados, permite entrar con **1 clic** en cualquier perfil (`ADMIN`, `MANAGER`, `EMPLOYEE`).
  - `/auth/verify` consume `?token=...` vía `POST /api/auth/verify` y redirige a `/evaluations`.
- **Portal del Evaluador con Vista Dual — Killer Feature (`FRONT-02`):**
  - Store compartido en **Zustand** (`src/web/stores/evaluation-store.ts`) indexado por `${assignmentId}:${questionId}`.
  - **Toggle Matriz ↔ Individual** sin pérdida de borradores ni recargas de red.
  - **Guardado automático con debounce (~900 ms)** + botón manual **"Guardar borrador"** (`PUT /api/assignments/:id/answers`).
  - **Modo Matriz:** agrupado por Competencia, scroll horizontal fluido (`overflow-x-auto`) con primera columna fija (`sticky left-0`), columnas por evaluado con relación, progreso, badge y botón **Enviar**; solo lectura en `COMPLETED`.
  - **Modo Individual:** selector horizontal de evaluados (pills con progreso y check verde), botones **Anterior / Siguiente**, tarjetas por competencia con escala táctil `1`–`7`, resaltado de obligatorias faltantes, modal de confirmación antes de `POST /api/assignments/:id/submit` y avance rápido al siguiente evaluado pendiente.

---

## Decisiones de seguridad Frontend

1. **Cero tokens en `localStorage` / `sessionStorage`:** la autenticación depende exclusivamente de la cookie `ce360_session` (`HttpOnly`, `SameSite=Lax`, `Secure` en HTTPS) enviada con `credentials: "include"` en `src/web/lib/api-client.ts`.
2. **Compatible con CSP estricta (`style-src 'self'`, `script-src 'self'`):** sin scripts ni estilos inline (la barra de progreso usa `<progress>` nativo estilizado con Tailwind).
3. **Dependencias auditadas:** `zustand@5.1.1`, `@tanstack/react-query@5.108.9` y `lucide-react@1.95.0` verificadas con `pnpm audit --audit-level high` (0 CVEs `HIGH`/`CRITICAL`).
4. **Limpieza de estado al cerrar sesión:** `logout` reinicia `useEvaluationStore` y purga la caché de React Query para evitar fugas visuales entre sesiones en dispositivos compartidos.

---

## Validaciones ejecutadas

| Validación                             | Resultado                                                                                                               |
| -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `pnpm audit --audit-level high`        | Pass (0 HIGH/CRITICAL)                                                                                                  |
| `pnpm format:check`                    | Pass                                                                                                                    |
| `pnpm typecheck`                       | Pass (0 errores en `worker`, `app` y `node`)                                                                            |
| `pnpm lint`                            | Pass (0 errores, 0 warnings)                                                                                            |
| `pnpm test`                            | Pass (**12 suites, 61 tests**, incluidos `tests/evaluation-store.test.ts` y `tests/architecture.test.ts`)               |
| `pnpm build`                           | Pass (`dist/core_eval_360/` + `dist/client/`)                                                                           |
| `npx wrangler dev --local` (`workerd`) | Pass (`/`, `/login`, `/evaluations`, `/auth/verify`, `/status` → HTTP 200 SPA; `/api/health` → JSON 200; 0 excepciones) |

---

## Pasos para probar la demo móvil en la URL de Preview

1. Abrir la **URL de Preview** de Cloudflare desde el celular (redirige automáticamente a `/login`).
2. En la tarjeta **Acceso rápido (Modo Demo)**:
   - Si aparece vacía, pulsar **"Cargar datos de demostración"** (siembra D1 con 1 Tenant, 5 usuarios, 2 competencias, 4 preguntas, 1 proyecto y 10 asignaciones).
   - Pulsar **"Entrar"** en `Elena Producto (EMPLOYEE)` o `Carlos Dirección (MANAGER)`.
3. En `/evaluations`:
   - Calificar 1 o 2 preguntas en **Vista Matriz** (observar la columna de preguntas fija al deslizar horizontalmente y el indicador `Borrador guardado` tras ~900 ms).
   - Cambiar el interruptor a **Vista Individual**: verificar que las respuestas editadas siguen intactas sin recargar.
   - Intentar pulsar **Enviar evaluación** con una obligatoria vacía: verificar el resaltado rojo de preguntas faltantes.
   - Completar las 4 preguntas, confirmar el modal de envío y comprobar que la asignación cambia a **Completada (Solo lectura)** y ofrece avanzar al siguiente evaluado pendiente.
4. Verificar que en el menú superior:
   - `EMPLOYEE` ve `Mis Evaluaciones` y `Estado` (no `Administración`).
   - `ADMIN` / `MANAGER` ven adicionalmente `Administración` (vista puente hacia `FRONT-03`).
