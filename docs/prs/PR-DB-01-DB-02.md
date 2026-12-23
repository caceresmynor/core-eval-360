# PR-DB-01-DB-02 — Capa de Persistencia Drizzle ORM + Cloudflare D1 + Seed Demo Idempotente

## Resumen ejecutivo

PR consolidado que implementa **DB-01** y **DB-02** completos sobre la Arquitectura Hexagonal estricta de `core-eval-360`:

- **Cloudflare D1 (`core-eval-360-db`)** enlazado como binding `DB` tanto en root como en `previews` dentro de `wrangler.jsonc`, preservando `"workers_dev": true`, `"preview_urls": true` y habilitando `"DEMO_MODE": "true"` (validado por Zod con default fail-secure `false`).
- **Esquema Drizzle ORM portable** (`src/infra/db/d1/schema.sqlite.ts`) y migración inicial `migrations/0001_initial.sql` con las **10 tablas** (7 de negocio + 3 de seguridad), restricciones SQL (`UNIQUE`, `CHECK`, `FOREIGN KEY`) e índices compuestos por `tenant_id`.
- **Puertos puros** (`src/domain/ports/repositories.ts`, cero imports de infraestructura) y **10 repositorios D1/Drizzle** (`src/infra/db/d1/repositories/`) con aislamiento **Zero-Trust Multi-Tenant** obligatorio en cada `WHERE`.
- **Composition Root** en `src/infra/container.ts`.
- **Seed Demo Idempotente (`DB-02`)** en `src/domain/services/seed-service.ts` + endpoint `POST /api/dev/seed` (bloqueado con `403` si `DEMO_MODE !== "true"`).
- **Healthcheck real (`GET /api/health`)** que ejecuta `SELECT 1` y verifica si la tabla `tenants` existe (`dbConnected`, `schemaReady`), reflejado en la UI Mobile-First (`Conectada (Esquema listo)` / `Conectada (Pendiente de migración)`).

---

## Modelo de datos, constraints e índices (`migrations/0001_initial.sql`)

| #   | Tabla               | Restricciones clave (`UNIQUE` / `CHECK` / `FK`)                                                                                                                                                                                                                   | Índices por `tenant_id`                                                                     |
| --- | ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| 1   | `tenants`           | `UNIQUE(slug)`                                                                                                                                                                                                                                                    | — (raíz de aislamiento)                                                                     |
| 2   | `users`             | `FK(tenant_id)`, `UNIQUE(email)`, `CHECK(role IN ('ADMIN','MANAGER','EMPLOYEE'))`, `CHECK(is_active IN (0,1))`, `CHECK(email = lower(email))`                                                                                                                     | `(tenant_id)`, `(tenant_id, email)`, `(tenant_id, role)`                                    |
| 3   | `competencies`      | `FK(tenant_id)`, `UNIQUE(tenant_id, name)`                                                                                                                                                                                                                        | `(tenant_id, display_order)`                                                                |
| 4   | `questions`         | `FK(tenant_id, competency_id)`, `UNIQUE(tenant_id, competency_id, prompt)`, `CHECK(type IN ('RATING','OPEN'))`, `CHECK(scale_min >= 1 AND scale_max >= scale_min)`, `CHECK(is_required IN (0,1))`                                                                 | `(tenant_id, competency_id, display_order)`                                                 |
| 5   | `projects`          | `FK(tenant_id)`, `UNIQUE(tenant_id, name)`, `CHECK(status IN ('DRAFT','ACTIVE','CLOSED'))`                                                                                                                                                                        | `(tenant_id, status)`                                                                       |
| 6   | `assignments`       | `FK(tenant_id, project_id, evaluator_id, evaluatee_id)`, `UNIQUE(evaluator_id, evaluatee_id, project_id)`, `CHECK(evaluator_id != evaluatee_id)`, `CHECK(relationship IN ('MANAGER','PEER','DIRECT_REPORT','OTHER'))`, `CHECK(status IN ('PENDING','COMPLETED'))` | `(tenant_id, project_id)`, `(tenant_id, evaluator_id, status)`, `(tenant_id, evaluatee_id)` |
| 7   | `answers`           | `FK(tenant_id, assignment_id, question_id)`, `UNIQUE(assignment_id, question_id)`, `CHECK(rating_value IS NULL OR (rating_value >= 1 AND rating_value <= 7))`                                                                                                     | `(tenant_id, assignment_id)`, `(tenant_id, question_id)`                                    |
| 8   | `magic_link_tokens` | `FK(tenant_id, user_id)`, `UNIQUE(token_hash)`                                                                                                                                                                                                                    | `(tenant_id, user_id)`, `(tenant_id, expires_at)`                                           |
| 9   | `sessions`          | `FK(tenant_id, user_id)`, `UNIQUE(token_hash)`                                                                                                                                                                                                                    | `(tenant_id, user_id)`, `(tenant_id, expires_at)`                                           |
| 10  | `audit_logs`        | `FK(tenant_id ON DELETE SET NULL)` (nullable para eventos globales)                                                                                                                                                                                               | `(tenant_id, created_at)`, `(tenant_id, action)`, `(request_id)`                            |

---

## Decisiones de portabilidad a PostgreSQL

1. **UUIDs en aplicación (`TEXT`):** todos los IDs se generan mediante `IIdGenerator` (`crypto.randomUUID()`), sin `AUTOINCREMENT` ni funciones propietarias. En PostgreSQL se mapean 1:1 a `TEXT` o `UUID`.
2. **Timestamps Unix ms (`INTEGER`):** almacenados como enteros Unix en milisegundos generados vía `IClock`; en PostgreSQL se mapean directamente a `BIGINT`.
3. **Enums portables:** columnas `TEXT` + `CHECK (...)` en SQL y validación Zod en `src/shared/schemas.ts` (sin `CREATE TYPE ... AS ENUM`).
4. **Booleanos explícitos:** `INTEGER` `0/1` con `CHECK` en SQLite/D1, traducidos a `boolean` en los mappers de `src/infra/db/d1/repositories/`.
5. **Aislamiento de Drizzle:** `drizzle-orm` solo se importa bajo `src/infra/db/d1/`. `src/domain/` permanece 100 % puro (verificado por `tests/architecture.test.ts` y ESLint). Migrar a PostgreSQL solo requiere crear `src/infra/db/pg/` y reemplazar `src/infra/container.ts`.
6. **Dependencias auditadas:** `drizzle-orm@0.45.4` y `drizzle-kit@0.31.11` verificados con `pnpm audit --audit-level high` (0 vulnerabilidades `HIGH`/`CRITICAL`). Los tests SQL reales usan `node:sqlite` nativo de Node.js 22 (0 dependencias nativas extra).

---

## Datos del Seed Demo (`DB-02`)

`SeedService` (`POST /api/dev/seed` con `DEMO_MODE=true`) siembra de forma 100 % idempotente:

- **1 Tenant:** `"Organización Demo 360"` (`slug: "demo-org"`)
- **5 Users (`@demo.example`):** 1 `ADMIN`, 1 `MANAGER`, 3 `EMPLOYEE`
- **2 Competencies:** `Liderazgo Colaborativo`, `Comunicación Efectiva`
- **4 Questions:** 3 tipo `RATING` (escala 1–7) + 1 tipo `OPEN`
- **1 Project:** `Evaluación Anual 360° 2026` (`ACTIVE`)
- **10 Assignments cruzados:** Jefe → 3 equipo (`MANAGER`), 3 equipo → Jefe (`DIRECT_REPORT`), 4 entre pares (`PEER`); **0 auto-asignaciones**.

---

## Resultados de pruebas y validaciones

| Validación          | Resultado                                                                                                                                                                                                                     |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm format:check` | Pass                                                                                                                                                                                                                          |
| `pnpm typecheck`    | Pass (0 errores en `worker`, `app` y `node`)                                                                                                                                                                                  |
| `pnpm lint`         | Pass (0 errores, 0 warnings)                                                                                                                                                                                                  |
| `pnpm test`         | Pass (**8 suites, 46 tests** — incluye constraints SQL reales con `PRAGMA foreign_keys = ON`, aislamiento Multi-Tenant, idempotencia de `SeedService`, `POST /api/dev/seed`, `GET /api/health` y `Architecture Fitness Test`) |
| `pnpm build`        | Pass (`dist/core_eval_360/` + `dist/client/`)                                                                                                                                                                                 |

---

## Cómo aplicar `migrations/0001_initial.sql` en Cloudflare D1 (1 paso desde el celular)

### Opción A — Desde el celular (Cloudflare Dashboard)

1. Abre **Cloudflare Dashboard → Storage & Databases → D1 SQL Database → `core-eval-360-db` → Console**.
2. Copia el contenido completo de [`migrations/0001_initial.sql`](../../migrations/0001_initial.sql), pégalo en el editor SQL y pulsa **Execute**.
3. Recarga la URL del Worker: la tarjeta de estado cambiará automáticamente de `Conectada (Pendiente de migración)` a **`Conectada (Esquema listo)`**.
4. _(Opcional — poblar datos demo)_ Ejecuta:
   ```bash
   curl -X POST https://<tu-worker-url>/api/dev/seed
   ```

### Opción B — Desde terminal con Wrangler

```bash
pnpm db:migrate:remote
```
