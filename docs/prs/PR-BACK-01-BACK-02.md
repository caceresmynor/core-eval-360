# PR-BACK-01-BACK-02 — Motor de Ingesta Masiva Excel (`POST /api/import`), Plantilla Estática y Exportación Segura

## Resumen ejecutivo

PR consolidado que cierra el **100 % del backend** completando **BACK-01** y **BACK-02** sobre la Arquitectura Hexagonal estricta de `core-eval-360`:

- **Dependencias Excel seguras y portables (0 CVEs HIGH/CRITICAL):**
  - Se instalaron `read-excel-file@9.3.32` y `write-excel-file@4.1.23` usando sus entrypoints `./universal-single-thread` (100 % Web Standard, compatibles con Cloudflare Workers `workerd` y Node.js 22).
  - **Cero uso del paquete vulnerable `xlsx`** (verificado por `tests/architecture.test.ts` y `eslint.config.js`).
  - Puertos puros `ISpreadsheetReader` e `ISpreadsheetWriter` en `src/domain/ports/spreadsheet.ts` y adaptadores en `src/infra/excel/excel-adapter.ts`.
- **Motor de Ingesta Masiva (`BACK-01` — `POST /api/import`):**
  - `ImportService` puro en `src/domain/services/import-service.ts`.
  - Soporta `multipart/form-data` (campo `file`, límite 10 MB) y `application/json` (`{ rows: [...] }` para chunking client-side en archivos grandes).
  - Valida encabezados exactos en Fila 1 (`400`), usa caché `Map` por lote (sin N+1), es estrictamente idempotente (`assignmentsSkipped`), aplica aislamiento Multi-Tenant Zero-Trust por fila (`CROSS_TENANT_FORBIDDEN` sin abortar filas válidas), devuelve `200 OK` o `207 Multi-Status` y audita `BULK_IMPORT_EXECUTED` sin PII.
- **Plantilla Descargable y Exportación Segura (`BACK-02`):**
  - Script reproducible `scripts/generate-template.ts` y plantilla estática White-Label `public/templates/core-eval-360-template.xlsx` + endpoint `GET /api/import/template`.
  - `ExportService` puro en `src/domain/services/export-service.ts` + endpoint `GET /api/admin/projects/:id/export` (`?format=xlsx` por defecto o `?format=json`).
  - Utilidad pura `sanitizeSpreadsheetCell` (`src/domain/utils/spreadsheet-security.ts`) que neutraliza **OWASP Formula Injection** (`=`, `+`, `-`, `@`, `\t`, `\r`, incluso con espacios iniciales) en todas las celdas de texto antes de exportar.

---

## Tabla de Endpoints

| Método | Endpoint                         | Autenticación / RBAC                 | Respuesta                                                                                                                        |
| ------ | -------------------------------- | ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------- |
| `POST` | `/api/import`                    | `requireAuth` + `ADMIN`              | `200 OK` (lote limpio), `207 Multi-Status` (errores granulares por fila), `400` (archivo/encabezados inválidos), `413` (> 10 MB) |
| `GET`  | `/api/import/template`           | `requireAuth` + `ADMIN`              | `200 OK` binario `.xlsx` (`Content-Disposition: attachment; filename="core-eval-360-template.xlsx"`)                             |
| `GET`  | `/api/admin/projects/:id/export` | `requireAuth` + `ADMIN` \| `MANAGER` | `200 OK` binario `.xlsx` (`?format=xlsx`) o JSON sanitizado (`?format=json`); `404` si el proyecto pertenece a otro Tenant       |

---

## Contratos de Datos

### Encabezados obligatorios de ingesta (Fila 1)

`EvaluatorEmail | EvaluatorName | EvaluateeEmail | EvaluateeName | ProjectName | TenantName | Role`
(`Role` opcional por fila; default `EMPLOYEE`; valores permitidos: `ADMIN`, `MANAGER`, `EMPLOYEE`).

### Payload de respuesta de `POST /api/import` (`200` / `207`)

```json
{
  "success": true,
  "totalRowsProcessed": 10,
  "assignmentsCreated": 10,
  "assignmentsSkipped": 0,
  "usersCreated": 5,
  "projectsCreated": 1,
  "errors": []
}
```

### Columnas de exportación (`GET /api/admin/projects/:id/export`)

`ProjectName`, `AssignmentId`, `AssignmentStatus`, `CompletedAt`, `Relationship`, `EvaluatorName`, `EvaluatorEmail`, `EvaluateeName`, `EvaluateeEmail`, `CompetencyName`, `QuestionPrompt`, `QuestionType`, `RatingValue`, `TextValue`.

---

## Medidas de seguridad OWASP aplicadas

1. **Formula / CSV Injection (OWASP):** `sanitizeSpreadsheetCell` antepone `'` a cualquier texto cuyo primer carácter (ignorando espacios iniciales) sea `=`, `+`, `-`, `@`, `\t` o `\r`, tanto en JSON como en el `.xlsx` generado.
2. **Zero-Trust Multi-Tenant:** un `ADMIN` solo puede importar dentro de su propio `tenantId` (`allowCrossTenantCreation: false` en la ruta HTTP; filas con otro `TenantName` se rechazan con `CROSS_TENANT_FORBIDDEN`), y un `ADMIN`/`MANAGER` recibe `404` al intentar exportar proyectos de otro Tenant.
3. **Límites de payload:** `POST /api/import` permite hasta **10 MB** vía `UPLOAD_LIMITS`, manteniendo el límite global de **100 KB** en el resto de endpoints JSON.
4. **Auditoría sin PII:** `BULK_IMPORT_EXECUTED` y `PROJECT_EXPORT_EXECUTED` registran solo métricas, IDs y `requestId` en `audit_logs`.

---

## Validaciones ejecutadas

| Validación                             | Resultado                                                                                                                                                                                                                              |
| -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm audit --audit-level high`        | Pass (0 vulnerabilidades HIGH/CRITICAL)                                                                                                                                                                                                |
| `pnpm format:check`                    | Pass                                                                                                                                                                                                                                   |
| `pnpm typecheck`                       | Pass (0 errores en `worker`, `app` y `node`)                                                                                                                                                                                           |
| `pnpm lint`                            | Pass (0 errores, 0 warnings)                                                                                                                                                                                                           |
| `pnpm test`                            | Pass (**11 suites, 57 tests** — incluye multipart `.xlsx`, JSON batch, idempotencia, `207 Multi-Status`, `400`/`413`, Formula Injection en JSON y `.xlsx`, RBAC `403`, Multi-Tenant `404`, `audit_logs` y `Architecture Fitness Test`) |
| `pnpm build`                           | Pass (`dist/core_eval_360/` + `dist/client/`)                                                                                                                                                                                          |
| `npx wrangler dev --local` (`workerd`) | Pass (`POST /api/import` con `.xlsx` real y `GET /api/admin/projects/:id/export` → `200`, 0 excepciones)                                                                                                                               |

---

## Pasos de verificación rápida

```bash
pnpm install --frozen-lockfile
pnpm db:migrate:local
pnpm build
npx wrangler dev --local
```

1. Sembrar datos demo e iniciar sesión como `admin@demo.example` (ver `PR-SEC-01-BACK-03.md`).
2. Descargar plantilla:
   ```bash
   curl -b cookies.txt -o plantilla.xlsx http://localhost:8787/api/import/template
   ```
3. Importar plantilla por multipart:
   ```bash
   curl -b cookies.txt -X POST http://localhost:8787/api/import -F "file=@plantilla.xlsx"
   ```
4. Exportar data cruda `.xlsx` de un proyecto:
   ```bash
   curl -b cookies.txt -o export.xlsx "http://localhost:8787/api/admin/projects/<PROJECT_ID>/export?format=xlsx"
   ```
