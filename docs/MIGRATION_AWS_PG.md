# Guía de Migración a AWS + PostgreSQL 16

Este documento describe el camino directo para migrar `core-eval-360` desde el tier gratuito de **Cloudflare Workers + D1** (demos y validación temprana) hacia infraestructura dedicada corporativa en **AWS (ECS Fargate / App Runner) + Amazon RDS / Aurora PostgreSQL 16**, **sin modificar ni una sola línea de `src/domain/` ni de las rutas HTTP en `src/api/`**.

---

## 1. Intercambio de persistencia: Drizzle D1 → PostgreSQL (`node-postgres`)

Gracias a la Arquitectura Hexagonal estricta (`AGENTS.md §2`) y a las reglas de portabilidad SQL (`docs/CONTEXT.md §5`), el dominio solo conoce los puertos definidos en `src/domain/ports/repositories.ts`.

### Pasos

1. Instalar el driver de PostgreSQL:
   ```bash
   pnpm add pg
   pnpm add -D @types/pg
   ```
2. Crear `src/infra/db/pg/schema.pg.ts` replicando las 10 tablas de `src/infra/db/d1/schema.sqlite.ts` con `drizzle-orm/pg-core`:
   - `text` para UUIDs generados en aplicación (`IIdGenerator`) y enums con `CHECK` (sin `ENUM` nativos).
   - `bigint(..., { mode: 'number' })` para timestamps Unix en milisegundos (`created_at`, `updated_at`, `expires_at`, `completed_at`).
   - `boolean` (o `smallint`) para `is_active` / `is_required`, manteniendo el mismo contrato booleano en los repositorios.
   - `jsonb` o `text` para `branding_json` y `metadata_json`.
   - Mantener intactas todas las claves únicas (`UNIQUE(evaluator_id, evaluatee_id, project_id)`, `UNIQUE(assignment_id, question_id)`) y `CHECK (evaluator_id <> evaluatee_id)`.
3. Implementar `src/infra/db/pg/repositories/` reutilizando las mismas interfaces (`ITenantRepository`, `IUserRepository`, …, `IAuditLogRepository`) y conectar un nuevo _Composition Root_ (`createPgContainer(pool, config)`) en `src/infra/container.ts`.
4. Generar y aplicar migraciones PostgreSQL con Drizzle Kit (`dialect: 'postgresql'`).

> **Garantía de arquitectura:** `src/domain/` y `src/api/routes/*` no cambian. El _Architecture Fitness Test_ (`tests/architecture.test.ts`) continúa validando el aislamiento.

---

## 2. Defensa en profundidad: Row-Level Security (RLS) en PostgreSQL 16

Todos los repositorios ya aplican `WHERE tenant_id = $tenantId` de forma obligatoria (Zero-Trust). En Amazon RDS / Aurora PostgreSQL 16 se recomienda activar **Row-Level Security (RLS)** como segunda barrera a nivel de motor de base de datos:

```sql
-- Ejemplo aplicado a cada tabla operativa (users, competencies, questions, projects, assignments, answers)
ALTER TABLE assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE assignments FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation_assignments ON assignments
  USING (tenant_id = current_setting('app.current_tenant_id', true))
  WITH CHECK (tenant_id = current_setting('app.current_tenant_id', true));
```

En cada transacción autenticada del adaptador PostgreSQL:

```sql
SELECT set_config('app.current_tenant_id', $1, true);
```

Con `FORCE ROW LEVEL SECURITY` y un rol de aplicación sin privilegios `BYPASSRLS`, incluso un error humano en una consulta futura no puede cruzar datos entre Tenants.

---

## 3. Despliegue del `Dockerfile` en AWS ECS Fargate / App Runner

El repositorio incluye un `Dockerfile` multi-stage listo para producción (Node.js 22, usuario no-root `node`, `HEALTHCHECK` en `/api/health` y sin `devDependencies`).

### Construcción y publicación en Amazon ECR

```bash
docker build -t core-eval-360:2.0.0-rc.1 .
aws ecr get-login-password --region us-east-1 | docker login --username AWS --password-stdin <ACCOUNT_ID>.dkr.ecr.us-east-1.amazonaws.com
docker tag core-eval-360:2.0.0-rc.1 <ACCOUNT_ID>.dkr.ecr.us-east-1.amazonaws.com/core-eval-360:2.0.0-rc.1
docker push <ACCOUNT_ID>.dkr.ecr.us-east-1.amazonaws.com/core-eval-360:2.0.0-rc.1
```

### Arquitectura recomendada en AWS

- **Cómputo:** AWS ECS Fargate (mínimo 2 tareas en 2 AZs) o AWS App Runner escuchando en `PORT=8080`.
- **Borde y TLS:** Application Load Balancer (ALB) con certificado ACM (TLS 1.3), redirección HTTP → HTTPS y **AWS WAF** (reglas gestionadas OWASP Core + Rate Limiting en `/api/auth/*` y `/api/import`).
- **Base de datos:** Amazon RDS PostgreSQL 16 o Aurora Serverless v2 en subredes privadas, con cifrado en reposo (KMS) y `rds.force_ssl = 1`.
- **Healthcheck del Target Group:** `GET /api/health` (esperando HTTP `200` con `dbConnected: true` y `schemaReady: true`).

---

## 4. Correo transaccional con AWS SES (`SesMailer`)

El puerto `IMailer` (`src/domain/ports/mailer.ts`) desacopla completamente el envío de Magic Links:

1. Crear `src/infra/mail/ses-mailer.ts` implementando `IMailer` con `@aws-sdk/client-sesv2` (`SendEmailCommand`).
2. Configurar identidades verificadas (DKIM, SPF y DMARC en modo `quarantine`/`reject`) en Amazon SES.
3. Seleccionar `SesMailer` en el _Composition Root_ cuando `EMAIL_MODE=ses` (sin tocar `AuthService` ni `AdminProjectService`).

---

## 5. Checklist de endurecimiento para producción comercial

- [ ] `APP_ENV=production` y `LOG_LEVEL=info`.
- [ ] `DEMO_MODE=false` (desactiva `/api/dev/seed` y `/api/auth/demo-users` devolviendo `403`).
- [ ] `EMAIL_MODE=resend` o `EMAIL_MODE=ses` (nunca `preview` en producción comercial).
- [ ] `APP_BASE_URL=https://evaluaciones.tu-dominio.com` configurada explícitamente.
- [ ] Secretos (`DATABASE_URL`, `RESEND_API_KEY`, credenciales SES) inyectados únicamente desde **AWS Secrets Manager** con rotación periódica.
- [ ] Backups automáticos de RDS/Aurora (retención ≥ 30 días) y retención de `audit_logs` ≥ 365 días.
- [ ] Alarmas CloudWatch sobre errores `5xx`, latencia p95 y eventos `429` / `403` en logs JSON estructurados.
