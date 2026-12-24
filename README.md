# core-eval-360 (v2 Enterprise)

Plataforma SaaS B2B **Multi-Tenant** y **White-Label** para evaluaciones de desempeño **360°**, diseñada con estándares empresariales de seguridad (OWASP ASVS), experiencia Mobile-First y **Arquitectura Hexagonal estricta** 100 % portable entre **Cloudflare Workers + D1** y **Docker + Node.js 22 + AWS + PostgreSQL**.

## Capacidades principales

- **Multi-Tenant Zero-Trust:** aislamiento estricto por `tenantId` derivado exclusivamente de la sesión verificada en servidor; cero confianza en parámetros del cliente.
- **White-Label en tiempo de ejecución:** tokens CSS `--brand-*` personalizables por Tenant, paleta corporativa Light-First y toggle Claro/Oscuro (`ce360_theme`) compatible con CSP estricta.
- **Autenticación sin fricción:** Magic Links de un solo uso (CSPRNG 256-bit, hash SHA-256, comparación en tiempo constante, rate limiting), cookies `HttpOnly; SameSite=Lax`, RBAC _default-deny_ (`ADMIN`, `MANAGER`, `EMPLOYEE`) y auditoría `audit_logs` sin PII.
- **Portal Evaluador con Vista Dual:** alternancia instantánea **Matriz ↔ Individual** sin pérdida de borradores, escala simétrica `1–7`, autosave incremental y diseño adaptativo para móvil.
- **Motor Excel seguro:** ingesta masiva `POST /api/import` idempotente (caché `Map`, respuestas `200` / `207 Multi-Status` / `400`), plantilla descargable `.xlsx` y exportación sanitizada contra _Formula Injection_ (`read-excel-file` + `write-excel-file`, cero uso del paquete vulnerable `xlsx`).

## Arquitectura Hexagonal

```text
src/
├── shared/   # Tipos base, constantes, esquemas Zod y sobres de respuesta/error
├── domain/   # Servicios puros y puertos (0 imports de Hono, Drizzle o Cloudflare)
├── infra/    # Adaptadores: D1/Drizzle, Excel, correo, crypto, logging y runtime Node 22
├── api/      # Adaptador HTTP (Hono): rutas, middlewares de seguridad y composition root
└── web/      # SPA React 19 + Tailwind CSS v4 + TanStack Query + Zustand
```

El cumplimiento de las fronteras arquitectónicas se valida automáticamente en cada PR mediante `tests/architecture.test.ts`.

## Stack tecnológico

- **Runtime Edge (demos y validación temprana):** Cloudflare Workers + Static Assets + Cloudflare D1 (`wrangler`).
- **Runtime Portable (producción dedicada):** Node.js 22 (`@hono/node-server`) + `Dockerfile` multi-stage no-root.
- **Backend:** Hono, Drizzle ORM, Zod, Web Crypto API.
- **Frontend:** React 19, Vite, Tailwind CSS v4, TanStack Query, Zustand, Lucide Icons.
- **DevSecOps:** Vitest, ESLint (`eslint-plugin-security`), Prettier, Trivy (`vuln,secret`), Opengrep SAST y `pnpm audit`.

## Comandos de desarrollo

```bash
# Instalar dependencias (lockfile congelado)
pnpm install --frozen-lockfile

# Desarrollo local (Vite + Cloudflare Workers)
pnpm dev

# Validaciones de calidad y seguridad
pnpm format:check
pnpm typecheck
pnpm lint
pnpm test
pnpm audit --audit-level high

# Compilación (Cloudflare Workers + SPA y bundle portable Node.js 22)
pnpm build
pnpm build:node

# Ejecutar el runtime portable Node.js 22 localmente (puerto 8080 por defecto)
pnpm start:node

# Construir imagen Docker multi-stage
docker build -t core-eval-360:2.0.0-rc.1 .
```

## Documentación técnica

- [`AGENTS.md`](AGENTS.md) — Reglas obligatorias de arquitectura, White-Label, seguridad y flujo de PRs.
- [`docs/CONTEXT.md`](docs/CONTEXT.md) — Visión de producto, modelo de datos relacional portable y roadmap.
- [`docs/SECURITY.md`](docs/SECURITY.md) — Estándar de seguridad alineado a OWASP ASVS 4.0.3.
- [`docs/MIGRATION_AWS_PG.md`](docs/MIGRATION_AWS_PG.md) — Guía de migración a AWS (ECS/App Runner), PostgreSQL 16 con RLS y AWS SES.
- [`backlog.md`](backlog.md) — Seguimiento oficial del proyecto (`To-Do` / `Doing` / `Done`).
