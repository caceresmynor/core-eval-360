# `src/infra/excel/` — Adaptadores Excel

Reservado para **BACK-01** / **BACK-02**.

- Lectura: `read-excel-file`. Escritura: `write-excel-file`.
- **Prohibido** el paquete `xlsx` de npm (CVEs conocidos en `0.18.5`).
- Encabezados oficiales: `EvaluatorEmail | EvaluatorName | EvaluateeEmail | EvaluateeName | ProjectName | TenantName | Role`.
- Toda exportación sanitiza celdas que comiencen con `=`, `+`, `-`, `@`, `\t` o `\r` (ver `docs/SECURITY.md` §6).
