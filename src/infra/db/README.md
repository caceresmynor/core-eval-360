# `src/infra/db/` — Adaptadores de persistencia

Reservado para **DB-01** / **DB-02**.

- Esquema Drizzle portable (SQLite/D1 ↔ PostgreSQL) y migraciones versionadas.
- Implementaciones de repositorios definidos en `src/domain/ports/`, todas con `tenantId` explícito.
- Reglas: UUID en texto generados en aplicación, timestamps Unix ms, enums `TEXT` + `CHECK`, JSON en `TEXT` validado con Zod (ver `docs/CONTEXT.md` §5).
- `drizzle-orm` solo puede importarse en esta carpeta (nunca en `src/domain/`).
