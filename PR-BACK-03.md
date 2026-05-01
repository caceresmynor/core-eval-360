# Pull Request – BACK-03: Endpoint `POST /api/import` (Excel → Assignments)

**Rama:** `feature/BACK-03-excel-import`
**Autor:** Agente Backend Senior (Antigravity)
**Fecha:** 2026-05-01

---

## 📌 Resumen

Se implementó el endpoint `POST /api/import` que permite a un administrador subir un archivo `.xlsx` para crear masivamente **Tenants, Usuarios, Proyectos y Asignaciones** en la base de datos, sin escribir código. La lógica es **idempotente**: re-subir el mismo archivo no crea duplicados.

---

## ✅ Tareas Cubiertas

| Tarea | Descripción | Estado |
|-------|-------------|--------|
| BACK-03 | Endpoint `POST /api/import` para ingesta de Excel | ✔️ Implementada |

---

## 📂 Archivos Creados / Modificados

| Archivo | Propósito |
|---------|-----------|
| `backend/lib/importExcel.ts` | Módulo de lógica pura: parse del Excel, validaciones, upsert de entidades. Sin dependencias de Express. |
| `backend/lib/importRouter.ts` | Router de Express que monta `POST /import`. Wires multer + importExcel + contexto de Keystone. |
| `backend/keystone.ts` | Modificado para usar `extendExpressApp`. Registra el middleware de contexto y monta el router. |

---

## 🏗️ Diseño y Decisiones de Arquitectura

### Patrón de Contexto por Request
Keystone's `extendExpressApp` recibe `createContext(req, res)`. Se registra un middleware **antes** del router que llama a `createContext` y adjunta el resultado a `req.keystoneContext`. El router lo lee desde allí — patrón estándar y recomendado por la documentación de Keystone 6.

### Separación de Responsabilidades (Módulos)
```
keystone.ts          → Monta middleware + router (capa de configuración)
lib/importRouter.ts  → Validación HTTP, multer, respuestas JSON (capa de transporte)
lib/importExcel.ts   → Parse, validación de datos, upsert (capa de negocio)
```
Esto hace que `importExcel.ts` sea **testeable en aislamiento** sin levantar Express.

### Idempotencia (Re-import seguro)
- Los **Tenants**, **Usuarios** y **Proyectos** se buscan por nombre/email antes de crear. Si ya existen, se reutilizan.
- Las **Asignaciones** se verifican por `(evaluatorId, evaluateeId, projectId)`. Si ya existe esa combinación, se cuenta como `assignmentsSkipped`.

### Caché por Batch
Dentro de una misma subida, se usan `Map` locales para cachear IDs ya resueltos. Esto evita N queries redundantes cuando muchas filas comparten el mismo Tenant, Proyecto o Usuario.

### Manejo de Errores Granular
- Errores a nivel de **fila** no abortan el proceso: se acumulan en `errors[]` y se devuelve HTTP `207 Multi-Status`.
- Errores a nivel de **archivo** (no se subió nada, tipo incorrecto, Excel vacío, columnas faltantes) devuelven HTTP `400`.
- Errores internos inesperados devuelven HTTP `500`.

---

## 📋 Estructura Exacta del Excel

El archivo `.xlsx` debe tener **exactamente estos encabezados en la primera fila** (Row 1 = headers):

| Columna | Tipo | Requerido | Descripción |
|---------|------|-----------|-------------|
| `EvaluatorEmail` | string | ✅ | Email del evaluador (se usa como identificador único) |
| `EvaluatorName` | string | ✅ | Nombre completo del evaluador |
| `EvaluateeEmail` | string | ✅ | Email del evaluado |
| `EvaluateeName` | string | ✅ | Nombre completo del evaluado |
| `ProjectName` | string | ✅ | Nombre del proyecto de evaluación |
| `TenantName` | string | ✅ | Nombre del tenant (empresa/organización) |
| `Role` | string | ❌ | Rol del evaluador: `ADMIN`, `MANAGER`, o `EMPLOYEE`. Default: `EMPLOYEE` |

### Ejemplo de Excel (datos de prueba)

| EvaluatorEmail | EvaluatorName | EvaluateeEmail | EvaluateeName | ProjectName | TenantName | Role |
|----------------|---------------|----------------|---------------|-------------|------------|------|
| alice@acme.com | Alice Smith | bob@acme.com | Bob Jones | Q2 Review | Acme Corp | MANAGER |
| bob@acme.com | Bob Jones | charlie@acme.com | Charlie Brown | Q2 Review | Acme Corp | EMPLOYEE |
| charlie@acme.com | Charlie Brown | alice@acme.com | Alice Smith | Q2 Review | Acme Corp | EMPLOYEE |

---

## 🧪 Cómo Probarlo en Postman

### Prerequisitos
1. Keystone corriendo: `cd backend && npm run dev`
2. Base de datos PostgreSQL activa (vía `docker compose up db -d`)

### Pasos en Postman

**1. Nuevo Request**
- Método: `POST`
- URL: `http://localhost:3000/api/import`

**2. Body → form-data**
| Key | Type | Value |
|-----|------|-------|
| `file` | File | _(seleccionar tu archivo .xlsx)_ |

**3. Headers** _(Postman los agrega automáticamente con form-data)_
```
Content-Type: multipart/form-data
```

**4. Send → Respuesta esperada (HTTP 200)**
```json
{
  "success": true,
  "totalRowsProcessed": 3,
  "assignmentsCreated": 3,
  "assignmentsSkipped": 0,
  "usersCreated": 3,
  "projectsCreated": 1,
  "errors": []
}
```

**5. Re-enviar el mismo archivo → Respuesta esperada (HTTP 200, idempotente)**
```json
{
  "success": true,
  "totalRowsProcessed": 3,
  "assignmentsCreated": 0,
  "assignmentsSkipped": 3,
  "usersCreated": 0,
  "projectsCreated": 0,
  "errors": []
}
```

**6. Respuesta con errores parciales (HTTP 207)**
```json
{
  "success": true,
  "totalRowsProcessed": 5,
  "assignmentsCreated": 4,
  "assignmentsSkipped": 0,
  "usersCreated": 5,
  "projectsCreated": 1,
  "errors": [
    "Fila 4: El evaluador y el evaluado son la misma persona (alice@acme.com)."
  ]
}
```

---

## 📝 Notas para el Supervisor

- La contraseña de los usuarios creados automáticamente es un placeholder temporal. En la tarea `FRONT-02` se implementará el flujo de Magic Links.
- `allowAll` en `schema.ts` sigue siendo temporal; se reemplazará en `SEC-01`.
- El límite de tamaño del archivo es **10 MB**. Para lotes mayores, se recomienda un mecanismo de procesamiento asíncrono (Bull Queue) que se puede agregar como tarea futura.
