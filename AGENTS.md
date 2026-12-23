# AGENTS.md — Reglas obligatorias para agentes y colaboradores

> Este documento es **vinculante** para toda sesión de agente, PR o contribución humana en `core-eval-360`.
> Si una instrucción puntual contradice este documento, detente y solicita aclaración al Supervisor.

Documentos rectores relacionados:

- [`docs/CONTEXT.md`](docs/CONTEXT.md) — visión de producto, MVP, modelo de datos y reglas de portabilidad.
- [`docs/SECURITY.md`](docs/SECURITY.md) — estándar de seguridad (OWASP ASVS).
- [`backlog.md`](backlog.md) — backlog oficial (`To-Do` / `Doing` / `Done`).

---

## 1. White-Label estricto

- **0 referencias** a clientes, consultoras, marcas comerciales o competidores en código, documentación, tests, fixtures, seeds, nombres de variables, comentarios o mensajes de commit.
- Datos de ejemplo y seeds usan nombres genéricos y dominios reservados (`example.com`, `example.org`, `demo.test`).
- Todo elemento de marca (nombre visible, logo, colores) se resuelve **por Tenant** en tiempo de ejecución mediante tokens CSS `--brand-*`. Nunca se codifica una marca en componentes.

## 2. Arquitectura Hexagonal estricta

```
src/
├── shared/   # Tipos base, constantes, sobres de respuesta/error. TypeScript puro, sin dependencias.
├── domain/   # Entidades, servicios y puertos. SOLO TypeScript puro + src/shared/.
│   ├── errors.ts
│   ├── ports/     # Interfaces (ILogger, IClock, repositorios, IMailer, ...)
│   └── services/  # Casos de uso / lógica de negocio
├── infra/    # Adaptadores: D1/Drizzle, Excel, correo, logging, config.
├── api/      # Adaptador HTTP (Hono): rutas, middlewares, composition root.
└── web/      # SPA React 19 Mobile-First.
```

- `src/domain/` **solo** puede importar TypeScript puro y `src/shared/`.
- **Prohibido** importar en `src/domain/`: `hono`, `drizzle-orm`, `@cloudflare/*`, `cloudflare:*`, `zod`-dependientes de infraestructura, SDKs de correo/nube, `node:*` o cualquier adaptador.
- Toda persistencia, correo, reloj, generación de IDs y logging entra **vía interfaces** en `src/domain/ports/` y se inyecta desde el _Composition Root_ (`src/api/`).
- El _Architecture Fitness Test_ (`tests/architecture.test.ts`) es obligatorio y **no puede desactivarse ni relajarse** sin aprobación explícita del Supervisor.
- La arquitectura debe permanecer **100 % portable** a Docker + Node.js 22 + AWS + PostgreSQL (ver reglas de portabilidad en `docs/CONTEXT.md`).

## 3. Aislamiento Multi-Tenant (Zero-Trust)

- Todo repositorio de negocio exige `tenantId` **explícito** como parámetro obligatorio en cada método; no existen consultas "globales" de negocio.
- **Jamás** confiar en un `tenantId` enviado por el cliente en body, query, path o headers para operaciones autenticadas. El `tenantId` efectivo proviene **exclusivamente** de la sesión validada en servidor.
- Cada PR que toque datos de negocio debe incluir pruebas negativas de fuga entre Tenants.

## 4. Seguridad de dependencias

- **Prohibido** instalar el paquete `xlsx` desde npm (la versión `0.18.5` publicada tiene CVEs conocidos: Prototype Pollution y ReDoS). Usar `read-excel-file` y `write-excel-file`.
- Toda nueva dependencia debe justificarse en el PR (propósito, mantenimiento, licencia). Preferir dependencias compatibles con Workers **y** Node.js 22.
- El lockfile (`pnpm-lock.yaml`) es obligatorio y CI instala con `--frozen-lockfile`.
- No se aceptan vulnerabilidades `HIGH`/`CRITICAL` ni secretos detectados por Trivy.

## 5. Manejo de errores y logs

- El dominio lanza subclases de `AppError` (`ValidationError`, `UnauthorizedError`, `ForbiddenError`, `NotFoundError`, `ConflictError`).
- La API responde siempre con el sobre estándar de error (`src/shared/envelope.ts`):
  `{ "success": false, "error": { "code", "message", "details?" }, "requestId" }`.
- **Nunca** exponer _stack traces_, mensajes de excepciones internas, SQL ni rutas de archivos al cliente.
- **Nunca** registrar en logs: contraseñas, tokens, Magic Links, cookies, headers `Authorization`, ni PII (emails, nombres, respuestas de evaluación). Usar el `ILogger` estructurado, que aplica redacción automática.

## 6. Idioma

| Elemento                                                     | Idioma                                        |
| ------------------------------------------------------------ | --------------------------------------------- |
| Código, tipos, identificadores, endpoints, nombres de tablas | Inglés                                        |
| Mensajes de commit (Conventional Commits)                    | Inglés                                        |
| Documentación, PRs, backlog                                  | Español                                       |
| Textos de UI                                                 | Español, centralizados y preparados para i18n |

## 7. Flujo de trabajo obligatorio

1. Crear rama `feature/<ID>-<slug>` desde `main` (ej. `feature/DB-01-drizzle-schema`).
2. Mover la tarea en `backlog.md` de `To-Do` → `Doing`, indicando la rama.
3. Implementar respetando este documento, `docs/CONTEXT.md` y `docs/SECURITY.md`.
4. Pasar localmente, sin errores ni warnings ignorados:
   ```bash
   pnpm typecheck && pnpm lint && pnpm test && pnpm build
   ```
5. Generar `docs/prs/PR-<ID>.md` (resumen, archivos, decisiones, validaciones, pasos de prueba).
6. Commits limpios con Conventional Commits (`feat:`, `fix:`, `chore:`, `docs:`, `test:`, `ci:`, `refactor:`).
7. Subir la rama, abrir el Pull Request hacia `main` y **detenerse para revisión del Supervisor**. Solo el Supervisor mueve tareas a `Done`.
