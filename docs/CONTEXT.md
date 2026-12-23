# CONTEXT — core-eval-360 (v2 Enterprise)

## 1. Visión

`core-eval-360` es un producto **SaaS B2B Multi-Tenant y White-Label** para gestionar evaluaciones de desempeño **360°** (autoevaluación, jefaturas, pares y colaboradores). Cada organización cliente (Tenant) opera de forma aislada, con su propia marca visual, usuarios, competencias, proyectos de evaluación y resultados.

Principios rectores:

- **Seguridad empresarial** por defecto (ver [`SECURITY.md`](SECURITY.md)).
- **Calidad verificable**: tipado ultra estricto, pruebas automatizadas y pipeline DevSecOps.
- **Escalabilidad y portabilidad**: arranca en el tier gratuito de **Cloudflare Workers** (Static Assets + API + D1) para demos y validación temprana; la Arquitectura Hexagonal garantiza migración sin reescritura de dominio a **Docker + Node.js 22 + AWS + PostgreSQL**.
- **Fricción mínima** para evaluadores: acceso por Magic Link y experiencia Mobile-First.

## 2. MVP Avanzado (Fases 1–4 del backlog)

### 2.1 Multi-Tenant y White-Label

- Aislamiento lógico estricto por `tenantId` en todas las tablas de negocio.
- Tema visual por Tenant mediante tokens CSS `--brand-*` (color primario, superficie, tipografía, logo).

### 2.2 Ingesta masiva `.xlsx` — `POST /api/import`

- Carga de un archivo `.xlsx` (máx. **10 MB**) con evaluadores, evaluados y proyecto.
- **Idempotente**: reimportar el mismo archivo no duplica `User`, `Project` ni `Assignment` (upsert por claves naturales: email por Tenant, nombre de proyecto por Tenant y clave única de asignación).
- **Caché `Map` en memoria por request** para resolver usuarios/proyectos ya vistos y evitar consultas repetidas.
- Procesamiento por **chunks** para respetar límites de D1/Workers.
- Respuestas:
  - `200 OK` si todas las filas se procesan.
  - `207 Multi-Status` si hay éxito parcial, con detalle por fila (`row`, `status`, `code`, `message`).
  - `400 Bad Request` si el archivo o los encabezados son inválidos.

### 2.3 Autenticación sin fricción — Magic Links

- Enlace de un solo uso, con expiración corta, almacenado como hash SHA-256.
- Sesiones en servidor con cookie `HttpOnly; Secure; SameSite=Lax`.

### 2.4 Portal Evaluador Mobile-First

- Lista de asignaciones pendientes/completadas del evaluador.
- **Vista Dual**: alternar entre **Matriz** (todas las personas × preguntas) e **Individual** (una persona a la vez) **sin pérdida de progreso** (estado compartido + guardado incremental).

### 2.5 Plantilla y exportación

- Plantilla `.xlsx` descargable con los encabezados oficiales.
- Exportación de data cruda `.xlsx` con sanitización contra _Formula Injection_.

### 2.6 Encabezados oficiales del Excel de ingesta

Orden y nombre exactos (sensibles a mayúsculas):

| EvaluatorEmail | EvaluatorName | EvaluateeEmail | EvaluateeName | ProjectName | TenantName | Role |
| -------------- | ------------- | -------------- | ------------- | ----------- | ---------- | ---- |

> `TenantName` se valida contra el Tenant de la sesión: **nunca** se usa para seleccionar o crear un Tenant distinto al autenticado (Zero-Trust). `Role` acepta `ADMIN`, `MANAGER` o `EMPLOYEE`.

## 3. Roadmap futuro

| Fase                  | Alcance                                                                                                                                          |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Fase 2 (post-MVP)** | Reportes PDF individuales con gráfico radar por competencia; descarga masiva en ZIP; recordatorios automáticos por correo.                       |
| **Fase 3**            | Recordatorios por WhatsApp; dashboards analíticos por Tenant (avance, brechas por competencia, comparativos); personalización avanzada de marca. |

## 4. Modelo de datos relacional portable (SQLite/D1 ↔ PostgreSQL)

```mermaid
erDiagram
    tenants ||--o{ users : has
    tenants ||--o{ competencies : has
    tenants ||--o{ projects : has
    competencies ||--o{ questions : groups
    projects ||--o{ assignments : contains
    users ||--o{ assignments : "evaluator"
    users ||--o{ assignments : "evaluatee"
    assignments ||--o{ answers : collects
    questions ||--o{ answers : answers
    users ||--o{ magic_link_tokens : requests
    users ||--o{ sessions : opens
    tenants ||--o{ audit_logs : records
```

### 4.1 Entidades de negocio

| Tabla          | Campos principales                                                                                                       | Reglas                                                                                                                                                                                                                           |
| -------------- | ------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tenants`      | `id`, `name`, `slug` (único), `brand_config` (JSON texto), `created_at`, `updated_at`                                    | Raíz de aislamiento.                                                                                                                                                                                                             |
| `users`        | `id`, `tenant_id`, `email`, `name`, `role` (`ADMIN`/`MANAGER`/`EMPLOYEE`), `created_at`, `updated_at`                    | Único `(tenant_id, email)`; email normalizado a minúsculas.                                                                                                                                                                      |
| `competencies` | `id`, `tenant_id`, `name`, `description`, `sort_order`                                                                   | Único `(tenant_id, name)`.                                                                                                                                                                                                       |
| `questions`    | `id`, `tenant_id`, `competency_id`, `text`, `type` (`RATING`/`OPEN`), `sort_order`                                       | `RATING` usa escala entera **1–7**; `OPEN` texto libre con longitud máxima.                                                                                                                                                      |
| `projects`     | `id`, `tenant_id`, `name`, `status`, `starts_at`, `ends_at`                                                              | Único `(tenant_id, name)`.                                                                                                                                                                                                       |
| `assignments`  | `id`, `tenant_id`, `project_id`, `evaluator_id`, `evaluatee_id`, `status` (`PENDING`/`COMPLETED`), `completed_at`        | Único `(evaluator_id, evaluatee_id, project_id)`. **Bloqueo de auto-asignación**: `evaluator_id <> evaluatee_id` (CHECK + validación de dominio), salvo que un proyecto habilite autoevaluación explícitamente en fases futuras. |
| `answers`      | `id`, `tenant_id`, `assignment_id`, `question_id`, `rating_value` (1–7, nullable), `text_value` (nullable), `updated_at` | Único `(assignment_id, question_id)`; CHECK de coherencia con `questions.type`.                                                                                                                                                  |

### 4.2 Tablas de seguridad

| Tabla               | Campos principales                                                                                                              | Reglas                                             |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| `magic_link_tokens` | `id`, `tenant_id`, `user_id`, `token_hash` (SHA-256 hex), `expires_at`, `used_at`, `created_at`, `request_ip_hash`              | Token en claro **nunca** se persiste; un solo uso. |
| `sessions`          | `id`, `tenant_id`, `user_id`, `session_hash`, `expires_at`, `revoked_at`, `created_at`, `last_seen_at`, `user_agent_hash`       | Revocables; expiración absoluta e inactividad.     |
| `audit_logs`        | `id`, `tenant_id`, `actor_user_id`, `action`, `target_type`, `target_id`, `request_id`, `metadata` (JSON sin PII), `created_at` | _Append-only_.                                     |

## 5. Reglas de portabilidad SQL

1. **Identificadores**: UUID v4/v7 como `TEXT`, generados en la aplicación (puerto `IIdGenerator`), nunca autoincrementales ni funciones específicas del motor.
2. **Timestamps**: enteros Unix en milisegundos (`INTEGER` en D1 / `BIGINT` en PostgreSQL) o ISO-8601 en `TEXT`. El reloj se obtiene del puerto `IClock`.
3. **Enums**: columnas `TEXT` con restricción `CHECK (... IN (...))` + validación Zod en la frontera. Sin tipos `ENUM` nativos.
4. **JSON**: almacenado como `TEXT` y validado con Zod al leer/escribir (migrable a `JSONB`).
5. **Booleanos**: `INTEGER` 0/1 en D1, mapeados a `boolean` en el adaptador.
6. **Sin SQL específico del motor** en el dominio; consultas solo en adaptadores de `src/infra/db/`.
7. **Composition Root desacoplado**: `src/api/` ensambla adaptadores concretos (D1 hoy, PostgreSQL mañana) e inyecta puertos al dominio. Cambiar de proveedor = nuevo adaptador + nuevo composition root, sin tocar `src/domain/`.
8. **Migraciones** versionadas (Drizzle Kit) y revisadas en PR.
