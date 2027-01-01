# Backlog — core-eval-360 (v2 Enterprise)

> Flujo: el agente mueve su tarea `To-Do` → `Doing` (indicando la rama). Solo el **Supervisor** mueve tareas a `Done` tras aprobar el PR.

## 📋 To-Do

### Fase 1 — Fundación, BD y Seguridad

_(Todas las tareas de Fase 1 están en Doing o Done.)_

### Fase 2 — Motor de Datos y APIs Core

_(Todas las tareas de Fase 2 están en Doing o Done.)_

### Fase 3 — UI/UX Mobile-First White-Label

_(Todas las tareas de Fase 3 están en Doing o Done.)_

### Fase 4 — Calidad, Hardening y Portabilidad AWS

_(Todas las tareas de Fase 4 están en Doing o Done.)_

## 🚀 Doing

_(Sin tareas activas en curso.)_

## ✅ Done

- [x] **INF-01:** Bootstrap Enterprise: documentos rectores (`AGENTS.md`, `docs/CONTEXT.md`, `docs/SECURITY.md`, `backlog.md`), Vite + `@cloudflare/vite-plugin` + Hono + React 19 + Tailwind v4, estructura hexagonal, `GET /api/health`, tests (health, errores, Architecture Fitness) y CI DevSecOps (Trivy). → [`feature/INF-01-enterprise-bootstrap`](https://github.com/caceresmynor/core-eval-360/pull/1) (PR #1)
- [x] **DB-01:** Esquema Drizzle portable (SQLite/D1 ↔ PostgreSQL) con las 7 entidades (`tenants`, `users`, `competencies`, `questions`, `projects`, `assignments`, `answers`) + `magic_link_tokens`, `sessions`, `audit_logs`; restricciones `CHECK`, claves únicas y migraciones D1. Habilitar binding `DB` en `wrangler.jsonc`. → [`feature/DB-01-DB-02-drizzle-d1-seed`](https://github.com/caceresmynor/core-eval-360/pull/3) (PR #3)
- [x] **DB-02:** Seed demo idempotente: 1 Tenant, 5 Users, 2 Competencies, 4 Questions, 1 Project y 10 Assignments cruzados (sin auto-asignación). → [`feature/DB-01-DB-02-drizzle-d1-seed`](https://github.com/caceresmynor/core-eval-360/pull/3) (PR #3)
- [x] **SEC-01:** Auth con Magic Links + sesiones seguras + RBAC _default-deny_ + aislamiento Multi-Tenant + `audit_logs` + rate limiting. → [`feature/SEC-01-BACK-03-auth-evaluation-api`](https://github.com/caceresmynor/core-eval-360/pull/4) (PR #4)
- [x] **BACK-03:** API del Portal Evaluador (Vista Dual: asignaciones, preguntas, guardado incremental de respuestas) y API del Panel Admin (proyectos, progreso). → [`feature/SEC-01-BACK-03-auth-evaluation-api`](https://github.com/caceresmynor/core-eval-360/pull/4) (PR #4)
- [x] **BACK-01:** Ingesta masiva Excel `POST /api/import` (`read-excel-file`) con caché `Map`, idempotencia, respuestas HTTP 207/400 y procesamiento por chunks. → [`feature/BACK-01-BACK-02-excel-import-export`](https://github.com/caceresmynor/core-eval-360/pull/5) (PR #5)
- [x] **BACK-02:** Plantilla `.xlsx` estática descargable + exportación de data cruda (`write-excel-file`) con protección contra _Formula Injection_. → [`feature/BACK-01-BACK-02-excel-import-export`](https://github.com/caceresmynor/core-eval-360/pull/5) (PR #5)
- [x] **FRONT-01:** Shell White-Label con tokens de tema `--brand-*` por Tenant + flujo de Auth/Magic Links. → [`feature/FRONT-01-FRONT-02-evaluator-portal`](https://github.com/caceresmynor/core-eval-360/pull/6) (PR #6)
- [x] **FRONT-02:** Portal Evaluador con Vista Dual Matriz ↔ Individual, Mobile-First y sin pérdida de progreso. → [`feature/FRONT-01-FRONT-02-evaluator-portal`](https://github.com/caceresmynor/core-eval-360/pull/6) (PR #6)
- [x] **FRONT-03:** Panel Admin: ingesta con tabla de errores 207, progreso por proyecto, exportación y preview de Magic Links en modo demo. → [`feature/FRONT-03-admin-panel`](https://github.com/caceresmynor/core-eval-360/pull/7) (PR #7)
- [x] **FRONT-04:** Pulido visual y UX Enterprise Mobile-First: paleta corporativa Light-First + toggle Claro/Oscuro, escala 1–7 simétrica y Vista Matriz adaptativa móvil sin recortes. → [`feature/FRONT-04-enterprise-ui-polish`](https://github.com/caceresmynor/core-eval-360/pull/8) (PR #8)
- [x] **QA-01:** Pruebas unitarias, de integración E2E de ciclo completo y negativas de fuga Multi-Tenant/RBAC. → [`feature/QA-01-INF-02-hardening-portability`](https://github.com/caceresmynor/core-eval-360/pull/9) (PR #9)
- [x] **INF-02:** Hardening SAST (Opengrep), guía `docs/MIGRATION_AWS_PG.md`, `Dockerfile` multi-stage y validación de runtime Node.js 22. → [`feature/QA-01-INF-02-hardening-portability`](https://github.com/caceresmynor/core-eval-360/pull/9) (PR #9)
- [x] **DIST-01:** Distribución real de invitaciones y recordatorios por Correo HTML (Resend), WhatsApp 1-Clic (`wa.me`), teléfono opcional (`users.phone`) y TTL diferenciado de 72h para enlaces Admin. → [`feature/DIST-01-email-whatsapp-reminders`](https://github.com/caceresmynor/core-eval-360/pull/11) (PR #11)
- [x] **REP-01:** Motor de Analítica Psicométrica 360°, Dashboard Organizacional (Heatmap + Ranking), Reporte Individual Ejecutivo con Gráficas SVG Puras (Radar + Brecha) y Exportación PDF (`@media print`). → [`feature/REP-01-analytics-reports-pdf`](https://github.com/caceresmynor/core-eval-360/pull/13) (PR #13)
- [x] **UI-02:** Pulido integral UX móvil (Admin, Excel y Estado), barras organizacionales fluidas, Heatmap con columna fija, impresión PDF organizacional y vista alternativa Rueda de Competencias (Área Polar) SVG pura. → [`feature/UI-02-mobile-polish-polar-chart`](https://github.com/caceresmynor/core-eval-360/pull/14) (PR #14)
- [x] **CFG-01:** Constructor de Proyectos y Cuestionarios (Competencias y Preguntas), Personalización White-Label en Vivo (`branding_json`), bloqueo de respuestas en proyectos cerrados y `GapBarChart` 100 % fluido móvil/PDF. → [`feature/CFG-01-questionnaire-builder-whitelabel`](https://github.com/caceresmynor/core-eval-360/pull/15) (PR #15)
- [x] **METH-01:** Autoevaluación (`SELF`) con Ventana de Johari, Ponderación Configurable por Perspectiva con ajuste automático 270° y Gráfica de Puntos por Perspectiva (_Dot Plot_) en SVG puro. → [`feature/METH-01-self-eval-weights-dotplot`](https://github.com/caceresmynor/core-eval-360/pull/16) (PR #16)
- [x] **HOTFIX-01:** Fix de interpolación de brecha real (`delta`) en sugerencias PDI de Ventana de Johari, contraste WCAG AA en píldoras de `PerspectiveDotPlot` (+ `@custom-variant dark` en Tailwind v4), compactación ejecutiva del PDF (`@media print`) y primera hoja `ResumenSeguimiento` en exportación `.xlsx`. → [`fix/HOTFIX-01-pdi-dotplot-pdf-excel`](https://github.com/caceresmynor/core-eval-360/pull/17) (PR #17)
- [x] **HOTFIX-02:** Consenso global intra-competencia, pulido PDF (nombre de archivo dinámico, copy PDI sin `)):`, impresión cualitativa compacta) y Excel (anchos de columna en ambas hojas y etiquetas en español en `ResumenSeguimiento`). → [`fix/HOTFIX-02-consensus-pdf-excel-polish`](https://github.com/caceresmynor/core-eval-360/pull/18) (PR #18)
- [x] **SCALE-01:** Jerarquía de 3 niveles (`Competencia → Comportamiento → Pregunta`), clonación de proyectos/cuestionarios, etiquetas personalizadas de escala y nivel mínimo esperado (perfil objetivo). → [`feature/SCALE-01-3level-behaviors-cloning-scales`](https://github.com/caceresmynor/core-eval-360/pull/19) (PR #19)
- [x] **CONSULT-01:** Modo Consultora Multi-Empresa (gestión y cambio de clientes + clonación entre organizaciones), Benchmark Histórico Propio (_Zona de Favorabilidad_ P25–P75), soporte Solo-WhatsApp sin correo, cortes organizacionales por departamento/demografía y recordatorios selectivos. → [`feature/CONSULT-01-consultancy-benchmark-whatsapp-dept`](https://github.com/caceresmynor/core-eval-360/pull/20) (PR #20)
- [x] **HOTFIX-03:** Hotfix cosmético post-CONSULT-01: insignia White-Label dinámica y eliminación de página en blanco en PDF organizacional, bloque PDI íntegro en PDF individual, auto-cierre/botón cerrar del banner de cambio de empresa, pluralización y placeholders en pestaña Clientes, y sin texto duplicado en Solo WhatsApp. → [`fix/HOTFIX-03-pdf-branding-consultancy-ui-polish`](https://github.com/caceresmynor/core-eval-360/pull/21) (PR #21)
- [x] **UX-01:** Centro de Ayuda Rápida ("Manual de Bolsillo") y Walkthrough Interactivo Nativo por rol (Administrador/Consultora y Evaluador), 100 % CSP-safe y oculto en impresión PDF (`print:hidden`). → [`feature/UX-01-help-guide-and-walkthrough`](https://github.com/caceresmynor/core-eval-360/pull/22) (PR #22)
- [x] **PROD-01:** Separación de entornos `demo` vs. `production`, bandera estricta `DEMO_MODE` fail-closed en backend/frontend (`403 DEMO_MODE_DISABLED`), bootstrap SQL de SuperAdmin, workflow manual de despliegue y runbook operativo. → [`feat/PROD-01-env-separation-and-demo-guard`](https://github.com/caceresmynor/core-eval-360/pull/24) (PR #24)
